import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "@/shared/i18n/i18n";
import enUS from "@/shared/i18n/locales/en-US.json";
import ptBR from "@/shared/i18n/locales/pt-BR.json";
import { ErasureRendererLockedScreen } from "../ErasureRendererLockedScreen";
import { NEW_PII_RENDERER_CLEAR_RESULT_EVENT } from "@/platform/desktop/newPiiErasureRenderer";

beforeEach(async () => {
  await i18n.changeLanguage("pt-BR");
});

afterEach(async () => {
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  await i18n.changeLanguage("pt-BR");
});

describe("ErasureRendererLockedScreen", () => {
  it.each([
    ["pt-BR", ptBR],
    ["en-US", enUS],
  ] as const)(
    "only announces success after a final backend receipt (%s)",
    async (locale, resources) => {
      await i18n.changeLanguage(locale);
      const status = vi.fn().mockResolvedValue({
        active: false,
        available: true,
        blockerCodes: [],
        state: "completed",
        targets: [],
      });
      (window as unknown as { electronAPI?: unknown }).electronAPI = {
        erasure: { newPii: { status } },
      };
      render(<ErasureRendererLockedScreen />);

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(
        screen.getByRole("heading", {
          name: resources.privacy.erasure.rendererLockedTitle,
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(resources.privacy.erasure.newPiiDone),
      ).toBeNull();

      fireEvent(
        window,
        new CustomEvent(NEW_PII_RENDERER_CLEAR_RESULT_EVENT, {
          detail: {
            requestId: "synthetic-request",
            state: "completed",
            receipt: {
              request_id: "synthetic-request",
              completed_at: "2026-10-31T00:00:00.000Z",
              purged: ["synthetic-target"],
            },
          },
        }),
      );

      await waitFor(() =>
        expect(screen.getByRole("status")).toBeInTheDocument(),
      );
      expect(status).toHaveBeenCalledTimes(2);
      expect(
        screen.getByRole("heading", {
          name: resources.privacy.erasure.newPiiDone,
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(resources.privacy.erasure.newPiiDescription),
      ).toBeInTheDocument();
    },
  );

  it("does not claim completion while backend status is unavailable", async () => {
    const status = vi.fn().mockResolvedValue({
      active: true,
      available: false,
      blockerCodes: ["surface_unsupported"],
      state: "recovery_required",
      targets: [],
    });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      erasure: { newPii: { status } },
    };
    render(<ErasureRendererLockedScreen />);
    fireEvent(
      window,
      new CustomEvent(NEW_PII_RENDERER_CLEAR_RESULT_EVENT, {
        detail: {
          requestId: "synthetic-request",
          state: "completed",
          receipt: {
            request_id: "synthetic-request",
            completed_at: "2026-10-31T00:00:00.000Z",
            purged: ["synthetic-target"],
          },
        },
      }),
    );

    await waitFor(() => expect(status).toHaveBeenCalledTimes(2));
    await screen.findByText(ptBR.privacy.erasure.rendererLockedPending);
    expect(screen.queryByText(ptBR.privacy.erasure.newPiiDone)).toBeNull();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("can refresh pending status after restart without opening PII or claiming success from status alone", async () => {
    const status = vi
      .fn()
      .mockResolvedValueOnce({
        active: true,
        available: true,
        blockerCodes: [],
        state: "erase_pending_renderer_clear",
        targets: [],
      })
      .mockResolvedValueOnce({
        active: false,
        available: true,
        blockerCodes: [],
        state: "completed",
        targets: [],
      });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      erasure: { newPii: { status } },
    };
    render(<ErasureRendererLockedScreen />);

    expect(
      await screen.findByText(ptBR.privacy.erasure.rendererLockedPending),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: ptBR.privacy.erasure.recoveryRefresh,
      }),
    );

    await waitFor(() => expect(status).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ptBR.privacy.erasure.rendererLockedReceiptUnavailable,
    );
    expect(screen.queryByText(ptBR.privacy.erasure.newPiiDone)).toBeNull();
    expect(
      screen.getByRole("button", {
        name: ptBR.privacy.erasure.recoveryRefresh,
      }),
    ).toBeEnabled();
  });
});
