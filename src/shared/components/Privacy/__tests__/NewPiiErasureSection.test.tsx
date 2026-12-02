import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import enUS from "@/shared/i18n/locales/en-US.json";
import ptBR from "@/shared/i18n/locales/pt-BR.json";
import i18n from "@/shared/i18n/i18n";
import { NewPiiErasureSection } from "../NewPiiErasureSection";

const statusAvailable = {
  active: false,
  available: true,
  blockerCodes: [],
  targets: [],
};
const completed = {
  state: "completed" as const,
  receipt: {
    request_id: "synthetic-request",
    completed_at: "2026-10-31T00:00:00.000Z",
    purged: ["sqlite_storage_table:synthetic"],
  },
};

beforeEach(async () => {
  await i18n.changeLanguage("pt-BR");
});

function installApi(api: {
  authorize: ReturnType<typeof vi.fn>;
  claim: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  ackRendererCleared?: ReturnType<typeof vi.fn>;
  onRendererClearRequested?: ReturnType<typeof vi.fn>;
  status: ReturnType<typeof vi.fn>;
}): void {
  (window as unknown as { electronAPI?: unknown }).electronAPI = {
    erasure: { newPii: api },
  };
}

afterEach(async () => {
  vi.restoreAllMocks();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  await i18n.changeLanguage("pt-BR");
});

describe("NewPiiErasureSection", () => {
  it("does not show success until the final main-process rescan response", async () => {
    let statusCalls = 0;
    const status = vi.fn().mockImplementation(async () => {
      statusCalls += 1;
      if (statusCalls <= 2) return statusAvailable;
      if (statusCalls === 3) {
        return {
          ...statusAvailable,
          active: true,
          state: "erase_pending_renderer_clear",
        };
      }
      return { ...statusAvailable, state: "completed" };
    });
    let resolveFinal: ((value: typeof completed) => void) | undefined;
    const start = vi
      .fn()
      .mockRejectedValueOnce(new Error("renderer_clear_required"))
      .mockImplementationOnce(
        () =>
          new Promise<typeof completed>((resolve) => {
            resolveFinal = resolve;
          }),
      );
    installApi({
      authorize: vi.fn().mockResolvedValue({ token: "synthetic-token" }),
      claim: vi
        .fn()
        .mockResolvedValue({ targets: [{ surface: "exact", id: "target" }] }),
      start,
      status,
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<NewPiiErasureSection />);

    const button = await screen.findByRole("button", {
      name: ptBR.privacy.erasure.newPiiButton,
    });
    fireEvent.click(button);

    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("new-pii-erasure-pending")).toBeInTheDocument();
    expect(screen.queryByText(ptBR.privacy.erasure.newPiiDone)).toBeNull();

    await act(async () => {
      resolveFinal?.(completed);
    });

    expect(
      await screen.findByText(ptBR.privacy.erasure.newPiiDone),
    ).toBeInTheDocument();
    expect(start).toHaveBeenNthCalledWith(2, "synthetic-token");
  });

  it("does not authorize when the user cancels the explicit confirmation", async () => {
    const authorize = vi.fn();
    installApi({
      authorize,
      claim: vi.fn(),
      start: vi.fn(),
      status: vi.fn().mockResolvedValue(statusAvailable),
    });
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<NewPiiErasureSection />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: ptBR.privacy.erasure.newPiiButton,
      }),
    );

    expect(authorize).not.toHaveBeenCalled();
  });

  it("keeps erasure disabled while main reports a policy or surface blocker", async () => {
    const authorize = vi.fn();
    installApi({
      authorize,
      claim: vi.fn(),
      start: vi.fn(),
      status: vi.fn().mockResolvedValue({
        ...statusAvailable,
        available: false,
        blockerCodes: ["surface_unsupported"],
      }),
    });
    render(<NewPiiErasureSection />);

    const button = await screen.findByRole("button", {
      name: ptBR.privacy.erasure.newPiiButton,
    });
    expect(button).toBeDisabled();
    expect(screen.getByTestId("new-pii-unavailable")).toBeInTheDocument();
    fireEvent.click(button);
    expect(authorize).not.toHaveBeenCalled();
  });

  it("does not claim success if the final backend status reports a policy blocker", async () => {
    let statusCalls = 0;
    const status = vi.fn().mockImplementation(async () => {
      statusCalls += 1;
      if (statusCalls < 3) return statusAvailable;
      return {
        ...statusAvailable,
        available: false,
        blockerCodes: ["policy_mismatch"],
        state: "completed",
      };
    });
    installApi({
      authorize: vi.fn().mockResolvedValue({ token: "synthetic-token" }),
      claim: vi
        .fn()
        .mockResolvedValue({ targets: [{ surface: "exact", id: "target" }] }),
      start: vi.fn().mockResolvedValue(completed),
      status,
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<NewPiiErasureSection />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: ptBR.privacy.erasure.newPiiButton,
      }),
    );

    expect(
      await screen.findByTestId("new-pii-unavailable"),
    ).toBeInTheDocument();
    expect(screen.queryByText(ptBR.privacy.erasure.newPiiDone)).toBeNull();
  });

  it.each([
    ["pt-BR", ptBR],
    ["en-US", enUS],
  ] as const)(
    "exposes localized accessible controls and confirmation in %s",
    async (locale, resources) => {
      await i18n.changeLanguage(locale);
      installApi({
        authorize: vi.fn().mockResolvedValue({ token: "synthetic-token" }),
        claim: vi
          .fn()
          .mockResolvedValue({ targets: [{ surface: "exact", id: "target" }] }),
        start: vi.fn().mockResolvedValue(completed),
        status: vi.fn().mockResolvedValue(statusAvailable),
      });
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
      render(<NewPiiErasureSection />);

      const title = resources.privacy.erasure.newPiiTitle;
      const buttonName = resources.privacy.erasure.newPiiButton;
      expect(
        await screen.findByRole("region", { name: title }),
      ).toBeInTheDocument();
      fireEvent.click(await screen.findByRole("button", { name: buttonName }));
      await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
      expect(confirm).toHaveBeenCalledWith(
        resources.privacy.erasure.newPiiConfirm,
      );
      expect(
        await screen.findByText(resources.privacy.erasure.newPiiDone),
      ).toBeInTheDocument();
    },
  );
});
