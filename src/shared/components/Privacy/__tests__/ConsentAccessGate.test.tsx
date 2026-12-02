import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import enUS from "@/shared/i18n/locales/en-US.json";
import ptBR from "@/shared/i18n/locales/pt-BR.json";
import i18n from "@/shared/i18n/i18n";
import { ConsentAccessGate } from "../ConsentAccessGate";
import { useConsentStore } from "@/shared/stores/consentStore";
import {
  setWithdrawalPending,
  resetLocalDataLifecycleForTests,
} from "@/shared/lib/localDataLifecycle";
import { issueReceipt, receiptDigest } from "@/shared/lib/consentReceipt";

const INITIAL = {
  privacyBannerDismissed: false,
  consentGiven: false,
  consentDate: null,
  receipt: null,
  receiptDigest: null,
  withdrawnReceipts: [],
  migrationConsentGiven: false,
  migrationConsentDate: null,
  migrationReceipt: null,
  migrationReceiptDigest: null,
  withdrawnMigrationReceipts: [],
};

beforeEach(async () => {
  localStorage.clear();
  resetLocalDataLifecycleForTests();
  useConsentStore.setState(INITIAL);
  vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
  await i18n.changeLanguage("pt-BR");
});

afterEach(async () => {
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  resetLocalDataLifecycleForTests();
  vi.unstubAllGlobals();
  await i18n.changeLanguage("pt-BR");
});

describe("ConsentAccessGate", () => {
  it("keeps PII hidden and offers a withdrawal retry after an ambiguous Desktop response", async () => {
    const issued = await issueReceipt(
      ["customers", "quotes", "history", "dashboard"],
      ["issue_quotes", "cross_device_sync"],
    );
    useConsentStore.setState({
      ...INITIAL,
      consentGiven: false,
      receipt: issued.receipt,
      receiptDigest: issued.digest,
    });
    setWithdrawalPending(true);
    const status = vi.fn(async () => ({ locked: true }));
    const withdraw = vi
      .fn()
      .mockRejectedValue(new Error("synthetic readback failure"));
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status, withdraw },
      erasure: {
        newPii: {
          status: async () => ({
            active: false,
            available: false,
            blockerCodes: ["synthetic_policy_blocker"],
            targets: [],
          }),
        },
      },
    };

    render(
      <ConsentAccessGate>
        <form aria-label="synthetic personal data form">
          <input defaultValue="Synthetic PII" />
        </form>
      </ConsentAccessGate>,
    );

    expect(
      await screen.findByRole("heading", {
        name: ptBR.privacy.consent_receipt.lockedTitle,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form")).toBeNull();
    expect(
      screen.getByText(ptBR.privacy.consent_receipt.withdrawFailed),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: ptBR.privacy.consent_receipt.withdrawRetry,
      }),
    );
    await waitFor(() => expect(withdraw).toHaveBeenCalledOnce());
    expect(status).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("shows backend erasure recovery state and never offers reconsent around an active erase lock", async () => {
    const issued = await issueReceipt(
      ["customers", "quotes", "history", "dashboard"],
      ["issue_quotes", "cross_device_sync"],
    );
    useConsentStore.setState({
      ...INITIAL,
      withdrawnReceipts: [
        {
          ...issued.receipt,
          withdrawn_at: new Date(Date.now() - 60_000).toISOString(),
        },
      ],
    });
    setWithdrawalPending(true);
    const reconsent = vi.fn();
    const resume = vi.fn().mockResolvedValue({
      state: "pending" as const,
      request_id: "synthetic-erasure",
      waitingRenderers: 2,
    });
    const erasureStatus = vi.fn(async () => ({
      active: true,
      available: true,
      blockerCodes: [],
      state: "erase_pending_renderer_clear",
      targets: [],
    }));
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status: async () => ({ locked: true }), reconsent },
      erasure: { newPii: { status: erasureStatus, resume } },
    };

    render(
      <ConsentAccessGate>
        <form aria-label="synthetic personal data form">
          <input defaultValue="Fixture PII" />
        </form>
      </ConsentAccessGate>,
    );

    expect(
      await screen.findByText(/erase_pending_renderer_clear/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", {
        name: ptBR.privacy.erasure.recoveryTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: ptBR.privacy.erasure.recoveryRefresh,
      }),
    ).toBeEnabled();
    fireEvent.click(
      screen.getByRole("button", {
        name: ptBR.privacy.erasure.recoveryResume,
      }),
    );
    expect(
      await screen.findByTestId("desktop-erasure-resume-pending"),
    ).toHaveTextContent("2");
    expect(screen.queryByRole("form")).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: ptBR.privacy.consent_receipt.reconsent,
      }),
    ).toBeNull();
    expect(reconsent).not.toHaveBeenCalled();
    expect(resume).toHaveBeenCalledOnce();
    expect(erasureStatus).toHaveBeenCalledOnce();
  });

  it("does not offer reconsent when the main process cannot report erasure status", async () => {
    const issued = await issueReceipt(
      ["customers", "quotes", "history", "dashboard"],
      ["issue_quotes", "cross_device_sync"],
    );
    useConsentStore.setState({
      ...INITIAL,
      withdrawnReceipts: [
        {
          ...issued.receipt,
          withdrawn_at: new Date(Date.now() - 60_000).toISOString(),
        },
      ],
    });
    setWithdrawalPending(true);
    const reconsent = vi.fn();
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status: async () => ({ locked: true }), reconsent },
      erasure: { newPii: { status: vi.fn().mockRejectedValue(new Error()) } },
    };

    render(
      <ConsentAccessGate>
        <form aria-label="synthetic personal data form">
          <input defaultValue="Fixture PII" />
        </form>
      </ConsentAccessGate>,
    );

    expect(
      await screen.findByText(ptBR.privacy.erasure.recoveryUnavailable),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form")).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: ptBR.privacy.consent_receipt.reconsent,
      }),
    ).toBeNull();
    expect(reconsent).not.toHaveBeenCalled();
  });

  it.each([
    ["pt-BR", ptBR],
    ["en-US", enUS],
  ] as const)(
    "keeps local records unmounted until explicit main-verified reconsent (%s)",
    async (locale, resources) => {
      await i18n.changeLanguage(locale);
      const issued = await issueReceipt(
        ["customers", "quotes", "history", "dashboard"],
        ["issue_quotes", "cross_device_sync"],
      );
      const withdrawnAt = new Date(Date.now() - 60_000).toISOString();
      useConsentStore.setState({
        ...INITIAL,
        withdrawnReceipts: [{ ...issued.receipt, withdrawn_at: withdrawnAt }],
      });
      setWithdrawalPending(true);

      let mainLocked = true;
      const status = vi.fn(async () => ({ locked: mainLocked }));
      const reconsent = vi.fn(
        async (
          receipt: { receipt_id: string; granted_at: string },
          digest: string,
        ) => {
          expect(mainLocked).toBe(true);
          expect(useConsentStore.getState().receipt).toBeNull();
          expect(digest).toMatch(/^sha256:/);
          mainLocked = false; // synthetic persist-first main transition
          return {
            state: "reconsented" as const,
            locked: false as const,
            receiptId: receipt.receipt_id,
            grantedAt: receipt.granted_at,
          };
        },
      );
      (window as unknown as { electronAPI?: unknown }).electronAPI = {
        consent: { status, reconsent },
        erasure: {
          newPii: {
            status: async () => ({
              active: false,
              available: false,
              blockerCodes: ["synthetic_policy_blocker"],
              targets: [],
            }),
          },
        },
      };

      render(
        <ConsentAccessGate>
          <form aria-label="synthetic personal data form">
            <label>
              Synthetic customer
              <input defaultValue="Fixture PII" />
            </label>
          </form>
        </ConsentAccessGate>,
      );

      expect(
        await screen.findByRole("heading", {
          name: resources.privacy.consent_receipt.lockedTitle,
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("form", { name: "synthetic personal data form" }),
      ).toBeNull();

      fireEvent.click(
        screen.getByRole("button", {
          name: resources.privacy.consent_receipt.reconsent,
        }),
      );

      await waitFor(() =>
        expect(
          screen.getByRole("form", { name: "synthetic personal data form" }),
        ).toBeInTheDocument(),
      );
      expect(reconsent).toHaveBeenCalledOnce();
      expect(mainLocked).toBe(false);
      expect(useConsentStore.getState().consentGiven).toBe(true);
      expect(
        screen.getByRole("textbox", { name: "Synthetic customer" }),
      ).toHaveValue("Fixture PII");
    },
  );

  it("does not lock out a 1.9 user with policy_mismatch and a resolved historical withdrawal", async () => {
    const withdrawnReceipt = {
      receipt_id: "gate-1-9-withdrawn",
      receipt_version: "1.0",
      policy_version: "1.9",
      policy_hash: "sha256:old19hash",
      granted_at: "2026-09-01T00:00:00.000Z",
      scope: ["customers", "quotes", "history", "dashboard"],
      legal_basis: "consent" as const,
      purposes: ["issue_quotes", "cross_device_sync"],
      withdrawn_at: "2026-09-02T00:00:00.000Z",
    };
    const active19Receipt = {
      ...withdrawnReceipt,
      receipt_id: "gate-1-9-active",
      granted_at: "2026-09-03T00:00:00.000Z",
      withdrawn_at: null,
    };
    useConsentStore.setState({
      ...INITIAL,
      privacyBannerDismissed: true,
      consentGiven: true,
      consentDate: Date.parse(active19Receipt.granted_at),
      receipt: active19Receipt,
      receiptDigest: await receiptDigest(active19Receipt),
      withdrawnReceipts: [withdrawnReceipt],
    });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status: async () => ({ locked: false }), reconsent: vi.fn() },
      erasure: {
        newPii: {
          status: async () => ({
            active: false,
            available: false,
            blockerCodes: [],
            targets: [],
          }),
        },
      },
    };

    render(
      <ConsentAccessGate>
        <form aria-label="synthetic personal data form">
          <input defaultValue="Preserved PII" />
        </form>
      </ConsentAccessGate>,
    );

    expect(
      await screen.findByRole("form", { name: "synthetic personal data form" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        name: ptBR.privacy.consent_receipt.lockedTitle,
      }),
    ).toBeNull();
  });
});
