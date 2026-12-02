import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConsentStore } from "../consentStore";
import { webPiiDatabase } from "@/shared/lib/webPiiDatabase";
import { resetLocalDataLifecycleForTests } from "@/shared/lib/localDataLifecycle";

const startupMock = vi.hoisted(() => ({
  init: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/shared/lib/webPiiStartup", () => ({
  initWebPiiPersistence: startupMock.init,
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
const CONSENT_KEY = "open3dcalc_consent_v1";
const CUSTOMER = {
  id: "synthetic-browser-customer",
  name: "Synthetic Browser Customer",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  quoteCount: 0,
};

let lock = false;
let lockWrites: boolean[] = [];
const originalSetPiiDeletionLock =
  webPiiDatabase.setPiiDeletionLock.bind(webPiiDatabase);
let setPiiDeletionLock = vi.spyOn(webPiiDatabase, "setPiiDeletionLock");

beforeEach(async () => {
  localStorage.clear();
  startupMock.init.mockReset().mockResolvedValue(undefined);
  resetLocalDataLifecycleForTests();
  useConsentStore.setState(INITIAL);
  lock = false;
  lockWrites = [];
  setPiiDeletionLock.mockRestore();
  setPiiDeletionLock = vi
    .spyOn(webPiiDatabase, "setPiiDeletionLock")
    .mockImplementation(async (active) => {
      if (active) {
        const persisted = JSON.parse(
          localStorage.getItem(CONSENT_KEY) ?? "null",
        ) as { state?: { receipt?: { withdrawn_at?: string | null } | null } };
        if (persisted.state?.receipt) {
          expect(persisted.state.receipt.withdrawn_at).toBeNull();
        }
      }
      if (active === false) {
        expect(startupMock.init).toHaveBeenCalledOnce();
        const persisted = JSON.parse(
          localStorage.getItem(CONSENT_KEY) ?? "null",
        ) as { state?: { receipt?: { withdrawn_at?: string | null } | null } };
        expect(persisted.state?.receipt?.withdrawn_at).toBeNull();
      }
      lock = active;
      lockWrites.push(active);
      await originalSetPiiDeletionLock(active);
    });
  await webPiiDatabase.initializeLegacy(() => null);
  await webPiiDatabase.writePersisted("customers", {
    state: { customers: [CUSTOMER] },
    version: 1,
  });
});

afterEach(async () => {
  setPiiDeletionLock.mockRestore();
  await webPiiDatabase.setPiiDeletionLock(false).catch(() => undefined);
  await webPiiDatabase.removePersisted("customers").catch(() => undefined);
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  localStorage.clear();
  useConsentStore.setState(INITIAL);
  resetLocalDataLifecycleForTests();
});

describe("Web consent withdrawal in Chromium", () => {
  it("persists withdrawal and reconsent before changing the Web lock without deleting PII", async () => {
    const legacySource =
      '{"state":{"customers":[{"name":"Legacy fixture"}]},"version":1}';
    localStorage.setItem("open3dcalc_customers_v1", legacySource);
    await useConsentStore.getState().giveConsent();
    const original = await webPiiDatabase.readPersisted("customers");
    lockWrites = [];

    await useConsentStore.getState().withdrawConsent();

    const withdrawnEnvelope = JSON.parse(
      localStorage.getItem(CONSENT_KEY) ?? "null",
    ) as {
      state?: { withdrawnReceipts?: Array<{ withdrawn_at?: string | null }> };
    };
    expect(
      withdrawnEnvelope.state?.withdrawnReceipts?.[0]?.withdrawn_at,
    ).toBeTruthy();
    expect(lockWrites).toEqual([true]);
    expect(lock).toBe(true);
    expect(localStorage.getItem("open3dcalc_customers_v1")).toBe(legacySource);
    expect(
      (await webPiiDatabase.readPersistedSnapshot({ allowDeletionLock: true }))
        .customers,
    ).toEqual(original);

    lockWrites = [];
    await useConsentStore.getState().giveConsent();

    expect(lockWrites).toEqual([false]);
    expect(lock).toBe(false);
    expect(useConsentStore.getState().consentGiven).toBe(true);
    expect(useConsentStore.getState().receipt?.withdrawn_at).toBeNull();
    expect(localStorage.getItem("open3dcalc_customers_v1")).toBe(legacySource);
    expect(await webPiiDatabase.readPersisted("customers")).toEqual(original);
  });

  it("keeps the durable lock and access gate closed until read-only hydration succeeds", async () => {
    await useConsentStore.getState().giveConsent();
    await useConsentStore.getState().withdrawConsent();

    let finishHydration: (() => void) | undefined;
    startupMock.init.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishHydration = resolve;
        }),
    );

    const reconsent = useConsentStore.getState().giveConsent();
    await waitForHydrationStart();
    expect(lock).toBe(true);
    expect(useConsentStore.getState().consentGiven).toBe(false);
    const persistedWhileHydrating = JSON.parse(
      localStorage.getItem(CONSENT_KEY) ?? "null",
    ) as { state?: { receipt?: { withdrawn_at?: string | null } | null } };
    expect(persistedWhileHydrating.state?.receipt?.withdrawn_at).toBeNull();
    await expect(
      webPiiDatabase.writePersisted("customers", {
        state: { customers: [{ ...CUSTOMER, id: "blocked-during-bootstrap" }] },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });

    finishHydration?.();
    await reconsent;

    expect(lock).toBe(false);
    expect(useConsentStore.getState().consentGiven).toBe(true);
  });

  it("keeps reconsent locked after bootstrap hydration fails", async () => {
    await useConsentStore.getState().giveConsent();
    await useConsentStore.getState().withdrawConsent();
    startupMock.init.mockRejectedValueOnce(
      new Error("synthetic hydration failure"),
    );

    await expect(useConsentStore.getState().giveConsent()).rejects.toThrow(
      "synthetic hydration failure",
    );

    expect(lock).toBe(true);
    expect(useConsentStore.getState().consentGiven).toBe(false);
    expect(useConsentStore.getState().receipt?.withdrawn_at).toBeNull();
  });
});

async function waitForHydrationStart(): Promise<void> {
  await vi.waitFor(() => expect(startupMock.init).toHaveBeenCalledOnce());
}
