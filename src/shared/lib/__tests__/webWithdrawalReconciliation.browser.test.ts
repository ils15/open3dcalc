import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWebPiiDatabase } from "../webPiiDatabase";
import {
  isWithdrawalPending,
  registerWithdrawalScrubber,
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
  startWebWithdrawalReconciliation,
  WEB_PII_WITHDRAWAL_STORAGE_SIGNAL,
} from "../localDataLifecycle";
import { initWebPiiPersistence } from "../webPiiStartup";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { withoutWebPiiPersistence } from "../webPiiPersistence";

const customer = {
  id: "synthetic-reconciliation-customer",
  name: "Synthetic Reconciliation Customer",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  quoteCount: 0,
};

const databasePairs: Array<{
  readonly name: string;
  readonly databases: ReturnType<typeof createWebPiiDatabase>[];
}> = [];
const cleanupCallbacks: Array<() => void> = [];

function makeDatabasePair(): {
  readonly first: ReturnType<typeof createWebPiiDatabase>;
  readonly peer: ReturnType<typeof createWebPiiDatabase>;
} {
  const name = `open3dcalc-reconciliation-${crypto.randomUUID()}`;
  const first = createWebPiiDatabase({ databaseName: name });
  const peer = createWebPiiDatabase({ databaseName: name });
  databasePairs.push({ name, databases: [first, peer] });
  return { first, peer };
}

async function deleteDatabase(name: string): Promise<void> {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

beforeEach(() => {
  localStorage.clear();
  resetLocalDataLifecycleForTests();
  useCustomerStore.setState({ customers: [], searchQuery: "" });
});

afterEach(async () => {
  cleanupCallbacks.splice(0).forEach((cleanup) => cleanup());
  resetLocalDataLifecycleForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useCustomerStore.setState({ customers: [], searchQuery: "" });
  const active = databasePairs.splice(0);
  active.forEach(({ databases }) =>
    databases.forEach((database) => database.close()),
  );
  await Promise.all(active.map(({ name }) => deleteDatabase(name)));
  localStorage.clear();
});

describe("Web withdrawal reconciliation in Chromium", () => {
  it("scrubs a peer by durable polling when BroadcastChannel and storage notifications fail", async () => {
    const { first, peer } = makeDatabasePair();
    await first.initializeLegacy(() => null);
    await first.writePersisted("customers", {
      state: { customers: [customer] },
      version: 1,
    });

    let broadcastAttempts = 0;
    let storageAttempts = 0;
    class FailingBroadcastChannel {
      addEventListener(): void {}
      postMessage(): never {
        broadcastAttempts += 1;
        throw new Error("synthetic BroadcastChannel failure");
      }
      close(): void {}
    }
    vi.stubGlobal("BroadcastChannel", FailingBroadcastChannel);
    const nativeSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ): void {
      if (key === WEB_PII_WITHDRAWAL_STORAGE_SIGNAL) {
        storageAttempts += 1;
        throw new DOMException(
          "synthetic storage signal failure",
          "SecurityError",
        );
      }
      nativeSetItem.call(this, key, value);
    });

    let peerWasScrubbed = false;
    cleanupCallbacks.push(
      registerWithdrawalScrubber(() => {
        peerWasScrubbed = true;
        useCustomerStore.setState({ customers: [], searchQuery: "" });
      }),
    );

    expect(() => setWithdrawalPending(true)).not.toThrow();
    expect(isWithdrawalPending()).toBe(true);
    expect(peerWasScrubbed).toBe(true);
    expect(broadcastAttempts).toBe(1);
    expect(storageAttempts).toBe(1);

    // Model another already-open tab: its in-memory mirror starts unlocked,
    // and it receives no usable notification from the initiating tab.
    setWithdrawalPending(false);
    peerWasScrubbed = false;
    withoutWebPiiPersistence(() => {
      useCustomerStore.setState({ customers: [customer], searchQuery: "" });
    });
    let durableChecks = 0;
    cleanupCallbacks.push(
      startWebWithdrawalReconciliation(async () => {
        durableChecks += 1;
        return peer.isPiiDeletionLocked();
      }),
    );
    await vi.waitFor(() => expect(durableChecks).toBeGreaterThan(0));

    await first.setPiiDeletionLock(true);

    await vi.waitFor(
      () => {
        expect(isWithdrawalPending()).toBe(true);
        expect(peerWasScrubbed).toBe(true);
        expect(useCustomerStore.getState().customers).toEqual([]);
      },
      { timeout: 5_000 },
    );
    await expect(
      peer.writePersisted("customers", {
        state: { customers: [{ ...customer, id: "blocked-peer-write" }] },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });
  });

  it("rechecks on focus and catches an existing lock during reload bootstrap", async () => {
    const { first } = makeDatabasePair();
    await first.initializeLegacy(() => null);
    let durableChecks = 0;
    cleanupCallbacks.push(
      startWebWithdrawalReconciliation(async () => {
        durableChecks += 1;
        return first.isPiiDeletionLocked();
      }),
    );
    await vi.waitFor(() => expect(durableChecks).toBeGreaterThan(0));

    const checksBeforeVisibility = durableChecks;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() =>
      expect(durableChecks).toBeGreaterThan(checksBeforeVisibility),
    );

    await first.setPiiDeletionLock(true);
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(isWithdrawalPending()).toBe(true));

    resetLocalDataLifecycleForTests();
    withoutWebPiiPersistence(() => {
      useCustomerStore.setState({ customers: [customer], searchQuery: "" });
    });
    await initWebPiiPersistence(first);

    expect(isWithdrawalPending()).toBe(true);
    expect(useCustomerStore.getState().customers).toEqual([]);
    await expect(first.isPiiDeletionLocked()).resolves.toBe(true);
  });

  it("rejects durable PII reads while the withdrawal lock is active", async () => {
    const { first } = makeDatabasePair();
    await first.initializeLegacy(() => null);
    await first.setPiiDeletionLock(true);

    await expect(first.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    await expect(
      first.readSnapshot("open3dcalc_customers_v1"),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });
  });
});
