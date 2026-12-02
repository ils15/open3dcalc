import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hasUnresolvedConsentWithdrawal,
  useConsentStore,
} from "../consentStore";
import { issueReceipt, receiptDigest } from "@/shared/lib/consentReceipt";
import { useCustomerStore } from "../customerStore";
import { useQuoteStore } from "../quoteStore";
import { useCalculatorStore } from "../calculatorStore";
import { webPiiDatabase } from "@/shared/lib/webPiiDatabase";
import { setDemoPersistenceSuppressed } from "@/shared/lib/manifestStorage";
import {
  isWithdrawalPending,
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
} from "@/shared/lib/localDataLifecycle";

vi.mock("@/shared/lib/webPiiStartup", () => ({
  initWebPiiPersistence: vi.fn().mockResolvedValue(undefined),
}));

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

const PII_BYTES = {
  open3dcalc_customers_v1:
    '{"state":{"customers":[{"name":"A synthetic customer"}]},"version":1}',
  open3dcalc_quotes_v1:
    '{"state":{"quotes":[{"title":"Synthetic quote"}]},"version":1}',
  open3dcalc_history_v2:
    '{"state":{"entries":[{"name":"Synthetic history"}]},"version":2}',
} as const;

let setPiiDeletionLock = vi.spyOn(webPiiDatabase, "setPiiDeletionLock");
let webDeletionLocked = false;
let isPiiDeletionLocked = vi.spyOn(webPiiDatabase, "isPiiDeletionLocked");

beforeEach(() => {
  localStorage.clear();
  resetLocalDataLifecycleForTests();
  webDeletionLocked = false;
  setPiiDeletionLock.mockRestore();
  isPiiDeletionLocked.mockRestore();
  setPiiDeletionLock = vi
    .spyOn(webPiiDatabase, "setPiiDeletionLock")
    .mockImplementation(async (active) => {
      webDeletionLocked = active;
    });
  isPiiDeletionLocked = vi
    .spyOn(webPiiDatabase, "isPiiDeletionLocked")
    .mockImplementation(async () => webDeletionLocked);
  useConsentStore.setState(INITIAL);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setPiiDeletionLock.mockRestore();
  isPiiDeletionLocked.mockRestore();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  resetLocalDataLifecycleForTests();
});

describe("consent withdrawal", () => {
  it("waits for the main-process withdrawal lock and preserves Desktop PII", async () => {
    for (const [key, value] of Object.entries(PII_BYTES)) {
      localStorage.setItem(key, value);
    }
    (window as unknown as { electronAPI?: unknown }).electronAPI = {};
    await useConsentStore.getState().giveConsent();
    const receiptId = useConsentStore.getState().receipt?.receipt_id;
    expect(receiptId).toBeTruthy();

    vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
    const withdrawnAt = new Date(Date.now() - 60_000).toISOString();
    let mainLocked = false;
    const withdraw = vi.fn(async (requestedReceiptId: string) => {
      expect(requestedReceiptId).toBe(receiptId);
      expect(useConsentStore.getState().consentGiven).toBe(false);
      mainLocked = true;
      return {
        state: "withdrawn" as const,
        locked: true as const,
        receiptId: requestedReceiptId,
        withdrawnAt,
      };
    });
    const status = vi.fn(async () => ({ locked: mainLocked }));
    const erasureAuthorize = vi.fn();
    const purge = vi.fn();
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status, withdraw },
      erasure: { newPii: { authorize: erasureAuthorize } },
      withdrawal: { purge },
    };

    await useConsentStore.getState().withdrawConsent();

    for (const [key, value] of Object.entries(PII_BYTES)) {
      expect(localStorage.getItem(key)).toBe(value);
    }
    expect(withdraw).toHaveBeenCalledOnce();
    expect(status).not.toHaveBeenCalled();
    expect(mainLocked).toBe(true);
    expect(purge).not.toHaveBeenCalled();
    expect(erasureAuthorize).not.toHaveBeenCalled();
    expect(setPiiDeletionLock).not.toHaveBeenCalled();
    expect(isWithdrawalPending()).toBe(true);
    expect(useConsentStore.getState().withdrawnReceipts).toHaveLength(1);
    expect(useConsentStore.getState().receipt).toBeNull();
    expect(useConsentStore.getState().withdrawnReceipts[0]?.withdrawn_at).toBe(
      withdrawnAt,
    );
  });

  it("requires the main process to confirm its durable lock before updating consent UI", async () => {
    (window as unknown as { electronAPI?: unknown }).electronAPI = {};
    await useConsentStore.getState().giveConsent();
    const activeReceipt = useConsentStore.getState().receipt;
    vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
    const withdrawnAt = new Date(Date.now() - 60_000).toISOString();
    const withdraw = vi.fn(async () => ({
      state: "withdrawn" as const,
      locked: false,
      receiptId: activeReceipt?.receipt_id ?? "mismatch",
      withdrawnAt,
    }));
    const status = vi.fn(async () => ({ locked: true }));
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status, withdraw },
    };

    await expect(
      useConsentStore.getState().withdrawConsent(),
    ).rejects.toThrow();

    expect(withdraw).toHaveBeenCalledOnce();
    expect(status).toHaveBeenCalledOnce();
    expect(useConsentStore.getState().receipt).toEqual(activeReceipt);
    expect(useConsentStore.getState().withdrawnReceipts).toEqual([]);
    expect(useConsentStore.getState().consentGiven).toBe(false);
    expect(isWithdrawalPending()).toBe(true);
  });

  it("fails closed and scrubs hydrated PII when Desktop withdrawal is ambiguous", async () => {
    (window as unknown as { electronAPI?: unknown }).electronAPI = {};
    await useConsentStore.getState().giveConsent();
    const activeReceipt = useConsentStore.getState().receipt;
    expect(activeReceipt).not.toBeNull();
    for (const [key, value] of Object.entries(PII_BYTES)) {
      localStorage.setItem(key, value);
    }

    const customer = {
      id: "synthetic-customer",
      name: "Synthetic customer",
      createdAt: 1,
      updatedAt: 1,
      quoteCount: 0,
    };
    const quote = {
      id: "synthetic-quote",
      number: 1,
      title: "Synthetic quote",
      customerSnapshot: { name: "Synthetic customer" },
      items: [],
      globalDiscountPercent: 0,
      subtotal: 0,
      discountAmount: 0,
      total: 0,
      status: "draft" as const,
      validUntil: "",
      paymentTerms: "",
      deliveryEstimate: "",
      createdAt: 1,
      updatedAt: 1,
    };
    setDemoPersistenceSuppressed(true);
    useCustomerStore.setState({
      customers: [customer],
      searchQuery: "synthetic",
    });
    useQuoteStore.setState({ quotes: [quote], searchQuery: "synthetic" });
    useCalculatorStore.setState({ productName: "Synthetic product" });
    setDemoPersistenceSuppressed(false);

    vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
    const status = vi.fn(async () => ({ locked: true }));
    const withdraw = vi
      .fn()
      .mockRejectedValue(new Error("receipt readback failed"));
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status, withdraw },
    };

    const withdrawal = useConsentStore.getState().withdrawConsent();

    expect(isWithdrawalPending()).toBe(true);
    expect(useConsentStore.getState().consentGiven).toBe(false);
    expect(useCustomerStore.getState().customers).toEqual([]);
    expect(useCustomerStore.getState().searchQuery).toBe("");
    expect(useQuoteStore.getState().quotes).toEqual([]);
    expect(useQuoteStore.getState().searchQuery).toBe("");
    expect(useCalculatorStore.getState().productName).toBe("");
    for (const [key, value] of Object.entries(PII_BYTES)) {
      expect(localStorage.getItem(key)).toBe(value);
    }

    await expect(withdrawal).rejects.toThrow("receipt readback failed");
    expect(status).toHaveBeenCalledOnce();
    expect(isWithdrawalPending()).toBe(true);
    expect(useConsentStore.getState().receipt).toEqual(activeReceipt);
  });

  it("persists and validates Desktop reconsent before releasing the main lock", async () => {
    (window as unknown as { electronAPI?: unknown }).electronAPI = {};
    await useConsentStore.getState().giveConsent();
    let mainLocked = false;
    const lockWrites: boolean[] = [];
    const withdrawnAt = new Date(Date.now() - 60_000).toISOString();
    const withdraw = vi.fn(async (receiptId: string) => {
      mainLocked = true;
      return {
        state: "withdrawn" as const,
        locked: true as const,
        receiptId,
        withdrawnAt,
      };
    });
    const reconsent = vi.fn(
      async (
        receipt: { receipt_id: string; granted_at: string },
        digest: string,
      ) => {
        expect(mainLocked).toBe(true);
        expect(useConsentStore.getState().receipt).toBeNull();
        expect(typeof digest).toBe("string");
        lockWrites.push(true); // receipt persisted and validated by main first
        mainLocked = false;
        return {
          state: "reconsented" as const,
          locked: false as const,
          receiptId: receipt.receipt_id,
          grantedAt: receipt.granted_at,
        };
      },
    );
    vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: {
        withdraw,
        reconsent,
        status: async () => ({ locked: mainLocked }),
      },
    };

    await useConsentStore.getState().withdrawConsent();
    const withdrawn = useConsentStore.getState().withdrawnReceipts[0];
    const dataBeforeReconsent = {
      customers: localStorage.getItem("open3dcalc_customers_v1"),
      quotes: localStorage.getItem("open3dcalc_quotes_v1"),
      history: localStorage.getItem("open3dcalc_history_v2"),
    };

    await useConsentStore.getState().giveConsent();

    expect(reconsent).toHaveBeenCalledOnce();
    expect(lockWrites).toEqual([true]);
    expect(mainLocked).toBe(false);
    expect(isWithdrawalPending()).toBe(false);
    expect(useConsentStore.getState().receipt?.withdrawn_at).toBeNull();
    expect(useConsentStore.getState().consentGiven).toBe(true);
    expect(useConsentStore.getState().withdrawnReceipts).toEqual([withdrawn]);
    expect(dataBeforeReconsent).toEqual({
      customers: localStorage.getItem("open3dcalc_customers_v1"),
      quotes: localStorage.getItem("open3dcalc_quotes_v1"),
      history: localStorage.getItem("open3dcalc_history_v2"),
    });
  });

  it("keeps the Desktop renderer locked when main cannot persist and unlock reconsent", async () => {
    (window as unknown as { electronAPI?: unknown }).electronAPI = {};
    await useConsentStore.getState().giveConsent();
    const withdrawnAt = new Date(Date.now() - 60_000).toISOString();
    const receipt = useConsentStore.getState().receipt!;
    useConsentStore.setState({
      consentGiven: false,
      receipt: null,
      receiptDigest: null,
      withdrawnReceipts: [{ ...receipt, withdrawn_at: withdrawnAt }],
    });
    setWithdrawalPending(true);
    vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
    const reconsent = vi.fn().mockRejectedValue(new Error("main write failed"));
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { reconsent },
    };

    await expect(useConsentStore.getState().giveConsent()).rejects.toThrow(
      /main write failed/,
    );

    expect(reconsent).toHaveBeenCalledOnce();
    expect(isWithdrawalPending()).toBe(true);
    expect(useConsentStore.getState().receipt).toBeNull();
    expect(useConsentStore.getState().consentGiven).toBe(false);
  });

  it("persists and validates explicit Web reconsent before releasing the Web-only lock", async () => {
    await useConsentStore.getState().giveConsent();
    await useConsentStore.getState().withdrawConsent();
    const withdrawn = useConsentStore.getState().withdrawnReceipts[0];
    const lockWrites: boolean[] = [];
    setPiiDeletionLock.mockImplementation(async (active) => {
      lockWrites.push(active);
      webDeletionLocked = active;
      if (!active) {
        const persisted = JSON.parse(
          localStorage.getItem("open3dcalc_consent_v1") ?? "null",
        ) as { state?: { receipt?: { withdrawn_at: string | null } | null } };
        expect(persisted.state?.receipt?.withdrawn_at).toBeNull();
      }
    });

    await useConsentStore.getState().giveConsent();

    expect(lockWrites.slice(-1)).toEqual([false]);
    expect(isWithdrawalPending()).toBe(false);
    expect(useConsentStore.getState().receipt?.withdrawn_at).toBeNull();
    expect(useConsentStore.getState().consentGiven).toBe(true);
    expect(useConsentStore.getState().withdrawnReceipts).toEqual([withdrawn]);
  });

  it("keeps reconsent locked after a crash and requires an explicit retry", async () => {
    await useConsentStore.getState().giveConsent();
    await useConsentStore.getState().withdrawConsent();
    setPiiDeletionLock
      .mockRejectedValueOnce(new Error("synthetic unlock failure"))
      .mockResolvedValueOnce();

    await expect(useConsentStore.getState().giveConsent()).rejects.toThrow(
      "synthetic unlock failure",
    );
    expect(isWithdrawalPending()).toBe(true);
    const pendingReceipt = useConsentStore.getState().receipt;
    expect(pendingReceipt?.withdrawn_at).toBeNull();
    expect(useConsentStore.getState().consentGiven).toBe(false);

    // Model a fresh renderer after reload. The receipt is durable, but the
    // IndexedDB lock is restored before a user can explicitly retry activation.
    const persisted = localStorage.getItem("open3dcalc_consent_v1");
    useConsentStore.setState(INITIAL);
    localStorage.setItem("open3dcalc_consent_v1", persisted ?? "");
    await useConsentStore.persist.rehydrate();
    setWithdrawalPending(true);
    expect(useConsentStore.getState().receipt?.receipt_id).toBe(
      pendingReceipt?.receipt_id,
    );
    expect(useConsentStore.getState().consentGiven).toBe(false);

    await useConsentStore.getState().giveConsent();

    expect(isWithdrawalPending()).toBe(false);
    expect(useConsentStore.getState().consentGiven).toBe(true);
  });

  it("upgrades a 1.9 policy_mismatch receipt with resolved historical withdrawal on Desktop without calling consent:reconsent", async () => {
    const withdrawnReceipt = {
      receipt_id: "receipt-1-9-withdrawn",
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
      receipt_id: "receipt-1-9-active",
      granted_at: "2026-09-03T00:00:00.000Z",
      withdrawn_at: null,
    };
    const active19Digest = await receiptDigest(active19Receipt);
    useConsentStore.setState({
      ...INITIAL,
      privacyBannerDismissed: true,
      consentGiven: true,
      consentDate: Date.parse(active19Receipt.granted_at),
      receipt: active19Receipt,
      receiptDigest: active19Digest,
      withdrawnReceipts: [withdrawnReceipt],
    });
    expect(hasUnresolvedConsentWithdrawal()).toBe(false);

    vi.stubGlobal("navigator", { userAgent: "Electron/43.0" });
    let storedConsent: string | null = null;
    const reconsent = vi
      .fn()
      .mockRejectedValue(new Error("withdrawal_not_pending"));
    const status = vi.fn().mockResolvedValue({ locked: false });
    const save = vi.fn(async (_key: string, value: string) => {
      storedConsent = value;
    });
    const load = vi.fn(async () => storedConsent);
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      consent: { status, reconsent },
      db: { save, load },
    };

    await useConsentStore.getState().giveConsent();

    expect(reconsent).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledOnce();
    const upgraded = useConsentStore.getState();
    expect(upgraded.consentGiven).toBe(true);
    expect(upgraded.receipt?.policy_version).toBe("2.0");
    expect(upgraded.receipt?.receipt_id).not.toBe(active19Receipt.receipt_id);
    expect(upgraded.withdrawnReceipts).toEqual([withdrawnReceipt]);
  });

  it("upgrades a 1.9 policy_mismatch receipt with resolved historical withdrawal on Web without relocking or scrubbing", async () => {
    const current = await issueReceipt(
      ["customers", "quotes", "history", "dashboard"],
      ["issue_quotes", "cross_device_sync"],
    );
    const withdrawnReceipt = {
      ...current.receipt,
      receipt_id: "web-1-9-withdrawn",
      policy_version: "1.9",
      policy_hash: "sha256:old19hash",
      granted_at: "2026-09-01T00:00:00.000Z",
      withdrawn_at: "2026-09-02T00:00:00.000Z",
    };
    const active19Receipt = {
      ...withdrawnReceipt,
      receipt_id: "web-1-9-active",
      granted_at: "2026-09-03T00:00:00.000Z",
      withdrawn_at: null,
    };
    const active19Digest = await receiptDigest(active19Receipt);
    useConsentStore.setState({
      ...INITIAL,
      privacyBannerDismissed: true,
      consentGiven: true,
      consentDate: Date.parse(active19Receipt.granted_at),
      receipt: active19Receipt,
      receiptDigest: active19Digest,
      withdrawnReceipts: [withdrawnReceipt],
    });
    expect(hasUnresolvedConsentWithdrawal()).toBe(false);

    await useConsentStore.getState().giveConsent();

    expect(setPiiDeletionLock).not.toHaveBeenCalled();
    expect(isWithdrawalPending()).toBe(false);
    const upgraded = useConsentStore.getState();
    expect(upgraded.consentGiven).toBe(true);
    expect(upgraded.receipt?.policy_version).toBe("2.0");
    expect(upgraded.receipt?.receipt_id).not.toBe(active19Receipt.receipt_id);
    expect(upgraded.withdrawnReceipts).toEqual([withdrawnReceipt]);
  });
});
