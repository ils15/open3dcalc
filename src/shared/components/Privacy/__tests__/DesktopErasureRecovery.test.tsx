import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "@/shared/i18n/i18n";
import enUS from "@/shared/i18n/locales/en-US.json";
import ptBR from "@/shared/i18n/locales/pt-BR.json";
import { DesktopErasureRecovery } from "../DesktopErasureRecovery";

const recoverable = {
  active: true,
  available: true,
  blockerCodes: [],
  state: "incomplete",
};

function installResume(resume: ReturnType<typeof vi.fn>): void {
  (window as unknown as { electronAPI?: unknown }).electronAPI = {
    erasure: {
      newPii: {
        authorize: vi.fn(),
        claim: vi.fn(),
        start: vi.fn(),
        resume,
      },
    },
  };
}

beforeEach(async () => {
  await i18n.changeLanguage("pt-BR");
});

afterEach(async () => {
  vi.restoreAllMocks();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  await i18n.changeLanguage("pt-BR");
});

describe("DesktopErasureRecovery", () => {
  it("resumes the same pending operation and reports waiting renderers without success", async () => {
    const resume = vi.fn().mockResolvedValue({
      state: "pending",
      request_id: "synthetic-request",
      waitingRenderers: 2,
    });
    installResume(resume);
    render(
      <DesktopErasureRecovery
        state={{ status: "loaded", value: recoverable }}
        onRefresh={vi.fn()}
        busy={false}
      />,
    );

    const resumeButton = screen.getByRole("button", {
      name: ptBR.privacy.erasure.recoveryResume,
    });
    fireEvent.click(resumeButton);

    expect(
      await screen.findByTestId("desktop-erasure-resume-pending"),
    ).toHaveTextContent(
      ptBR.privacy.erasure.recoveryResumeWaiting.replace("{{count}}", "2"),
    );
    expect(resume).toHaveBeenCalledOnce();
    expect(window.electronAPI?.erasure.newPii.authorize).not.toHaveBeenCalled();
    expect(window.electronAPI?.erasure.newPii.claim).not.toHaveBeenCalled();
    expect(window.electronAPI?.erasure.newPii.start).not.toHaveBeenCalled();
    expect(
      screen.queryByText(ptBR.privacy.erasure.recoveryResumeCompleted),
    ).toBeNull();
    await waitFor(() => expect(resumeButton).toBeEnabled());
  });

  it("announces a validated final receipt as completed without rendering receipt data", async () => {
    const resume = vi.fn().mockResolvedValue({
      state: "completed",
      receipt: {
        request_id: "synthetic-private-id",
        completed_at: "2026-10-31T00:00:00.000Z",
        purged: ["synthetic-target"],
      },
    });
    installResume(resume);
    render(
      <DesktopErasureRecovery
        state={{ status: "loaded", value: recoverable }}
        onRefresh={vi.fn()}
        busy={false}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: ptBR.privacy.erasure.recoveryResume,
      }),
    );

    expect(
      await screen.findByTestId("desktop-erasure-resume-completed"),
    ).toHaveTextContent(ptBR.privacy.erasure.recoveryResumeCompleted);
    expect(screen.queryByText("synthetic-private-id")).toBeNull();
    expect(screen.queryByText("synthetic-target")).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: ptBR.privacy.erasure.recoveryResume,
        }),
      ).toBeEnabled(),
    );
  });

  it("reports blocked recovery accessibly and never offers recovery for corrupt or completed status", async () => {
    const resume = vi
      .fn()
      .mockResolvedValue({ state: "blocked", reason: "journal_invalid" });
    installResume(resume);
    const { rerender } = render(
      <DesktopErasureRecovery
        state={{ status: "loaded", value: recoverable }}
        onRefresh={vi.fn()}
        busy={false}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: ptBR.privacy.erasure.recoveryResume,
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ptBR.privacy.erasure.recoveryResumeBlocked,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: ptBR.privacy.erasure.recoveryResume,
        }),
      ).toBeEnabled(),
    );
    expect(
      screen.queryByText(ptBR.privacy.erasure.recoveryResumeCompleted),
    ).toBeNull();

    for (const value of [
      {
        ...recoverable,
        available: false,
        blockerCodes: ["journal_invalid"],
        state: "invalid",
      },
      { ...recoverable, active: false, state: "completed" },
    ]) {
      rerender(
        <DesktopErasureRecovery
          state={{ status: "loaded", value }}
          onRefresh={vi.fn()}
          busy={false}
        />,
      );
      expect(
        screen.queryByRole("button", {
          name: ptBR.privacy.erasure.recoveryResume,
        }),
      ).toBeNull();
    }
    expect(resume).toHaveBeenCalledOnce();
  });

  it.each([
    ["pt-BR", ptBR],
    ["en-US", enUS],
  ] as const)(
    "has localized keyboard-accessible recovery controls in %s",
    async (locale, resources) => {
      await i18n.changeLanguage(locale);
      installResume(vi.fn());
      const onRefresh = vi.fn();
      render(
        <DesktopErasureRecovery
          state={{ status: "loaded", value: recoverable }}
          onRefresh={onRefresh}
          busy={false}
        />,
      );

      expect(
        screen.getByRole("region", {
          name: resources.privacy.erasure.recoveryTitle,
        }),
      ).toBeInTheDocument();
      const refresh = screen.getByRole("button", {
        name: resources.privacy.erasure.recoveryRefresh,
      });
      refresh.focus();
      expect(refresh).toHaveFocus();
      fireEvent.click(refresh);
      await waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
      expect(
        screen.getByRole("button", {
          name: resources.privacy.erasure.recoveryResume,
        }),
      ).toBeEnabled();
    },
  );
});
