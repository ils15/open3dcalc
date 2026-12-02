import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebPiiDatabase } from "../webPiiDatabase";
import {
  createWebPiiErasureJournal,
  WEB_PII_ERASURE_CONSENT_KEY,
  WEB_PII_ERASURE_GATE_KEY,
  WEB_PII_ERASURE_JOURNAL_KEY,
  WEB_PII_ERASURE_LOCAL_STORAGE_KEYS,
  WEB_PII_ERASURE_TAB_LOCK,
  WEB_PII_ERASURE_VAULT_DATABASE,
  WEB_PII_ERASURE_VAULT_STORE,
} from "../webPiiErasureJournal";
import {
  createWebPiiErasureApi,
  startWebPiiTabSession,
} from "../webPiiErasure";
import {
  resetLocalDataLifecycleForTests,
  WEB_PII_ERASURE_STORAGE_SIGNAL,
} from "../localDataLifecycle";
import { useConsentStore } from "@/shared/stores/consentStore";
import {
  DEFAULT_WORKSHOP_PROFILE,
  useWorkshopProfileStore,
  WORKSHOP_PROFILE_KEY,
} from "@/shared/stores/workshopProfileStore";

interface HeldLock {
  readonly release: () => void;
}

class TestLockManager {
  private readonly sharedLocks = new Map<string, number>();
  private readonly exclusiveLocks = new Set<string>();

  request<T>(
    name: string,
    options: {
      readonly mode?: "exclusive" | "shared";
      readonly ifAvailable?: boolean;
    },
    callback: (lock: Lock | null) => T | PromiseLike<T>,
  ): Promise<T> {
    const mode = options.mode ?? "exclusive";
    if (mode === "shared") {
      if (this.exclusiveLocks.has(name)) return Promise.resolve(callback(null));
      this.sharedLocks.set(name, (this.sharedLocks.get(name) ?? 0) + 1);
      return Promise.resolve(
        callback({ name, mode: "shared" } as Lock),
      ).finally(() => {
        const remaining = (this.sharedLocks.get(name) ?? 1) - 1;
        if (remaining === 0) this.sharedLocks.delete(name);
        else this.sharedLocks.set(name, remaining);
      });
    }
    if (
      this.exclusiveLocks.has(name) ||
      (this.sharedLocks.get(name) ?? 0) > 0
    ) {
      return Promise.resolve(callback(null));
    }
    this.exclusiveLocks.add(name);
    return Promise.resolve(
      callback({ name, mode: "exclusive" } as Lock),
    ).finally(() => {
      this.exclusiveLocks.delete(name);
    });
  }

  holdShared(): HeldLock {
    this.sharedLocks.set(
      WEB_PII_ERASURE_TAB_LOCK,
      (this.sharedLocks.get(WEB_PII_ERASURE_TAB_LOCK) ?? 0) + 1,
    );
    let held = true;
    return {
      release: () => {
        if (!held) return;
        held = false;
        const remaining =
          (this.sharedLocks.get(WEB_PII_ERASURE_TAB_LOCK) ?? 1) - 1;
        if (remaining === 0) this.sharedLocks.delete(WEB_PII_ERASURE_TAB_LOCK);
        else this.sharedLocks.set(WEB_PII_ERASURE_TAB_LOCK, remaining);
      },
    };
  }
}

const localKeys = [
  ...WEB_PII_ERASURE_LOCAL_STORAGE_KEYS,
  WORKSHOP_PROFILE_KEY,
  WEB_PII_ERASURE_CONSENT_KEY,
  WEB_PII_ERASURE_GATE_KEY,
  WEB_PII_ERASURE_JOURNAL_KEY,
  WEB_PII_ERASURE_STORAGE_SIGNAL,
  "open3dcalc_settings_v2",
] as const;

const fixtureDatabases: Array<{
  readonly name: string;
  readonly database: ReturnType<typeof createWebPiiDatabase>;
}> = [];
let stopTabSession: (() => Promise<void>) | null = null;
let releaseUnacknowledgedTab: (() => void) | null = null;
let previousPreferences: string | null = null;

function makeDatabase(): ReturnType<typeof createWebPiiDatabase> {
  const name = `open3dcalc-erasure-fixture-${crypto.randomUUID()}`;
  const database = createWebPiiDatabase({ databaseName: name });
  fixtureDatabases.push({ name, database });
  return database;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

async function createRetiredVault(): Promise<void> {
  const request = indexedDB.open(WEB_PII_ERASURE_VAULT_DATABASE, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(WEB_PII_ERASURE_VAULT_STORE);
  };
  const database = await requestResult(request);
  const transaction = database.transaction(
    WEB_PII_ERASURE_VAULT_STORE,
    "readwrite",
  );
  transaction
    .objectStore(WEB_PII_ERASURE_VAULT_STORE)
    .put("synthetic-encrypted-fixture", "synthetic-record-key");
  await transactionDone(transaction);
  database.close();
}

async function readVaultCount(): Promise<number> {
  const database = await requestResult(
    indexedDB.open(WEB_PII_ERASURE_VAULT_DATABASE),
  );
  const transaction = database.transaction(
    WEB_PII_ERASURE_VAULT_STORE,
    "readonly",
  );
  const count = await requestResult(
    transaction.objectStore(WEB_PII_ERASURE_VAULT_STORE).count(),
  );
  await transactionDone(transaction);
  database.close();
  return count;
}

async function deleteDatabase(name: string): Promise<void> {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

async function prepareErasureFixture(
  lockManager = new TestLockManager(),
): Promise<{
  readonly database: ReturnType<typeof createWebPiiDatabase>;
  readonly api: ReturnType<typeof createWebPiiErasureApi>;
  readonly lockManager: TestLockManager;
}> {
  for (const key of [
    ...WEB_PII_ERASURE_LOCAL_STORAGE_KEYS,
    WEB_PII_ERASURE_CONSENT_KEY,
    WEB_PII_ERASURE_JOURNAL_KEY,
    WEB_PII_ERASURE_STORAGE_SIGNAL,
  ]) {
    localStorage.removeItem(key);
  }
  await deleteDatabase(WEB_PII_ERASURE_VAULT_DATABASE);
  const database = makeDatabase();
  await database.initializeLegacy(() => null);
  await database.writePersisted("customers", {
    state: {
      customers: [
        {
          id: "synthetic-customer",
          name: "Synthetic Customer",
          createdAt: 1,
          updatedAt: 1,
          quoteCount: 0,
        },
      ],
      searchQuery: "Synthetic Search",
    },
    version: 1,
  });
  await database.writePersisted("quotes", {
    state: {
      quotes: [],
      nextNumber: 7,
      searchQuery: "Synthetic Quote Search",
      statusFilter: "sent",
    },
    version: 1,
  });
  await database.writePersisted("history", {
    state: {
      entries: [],
      search: "Synthetic History Search",
      sortBy: "name",
      sortOrder: "asc",
      filterType: "fdm",
      dateFrom: 10,
      dateTo: 20,
    },
    version: 2,
  });

  for (const key of WEB_PII_ERASURE_LOCAL_STORAGE_KEYS) {
    localStorage.setItem(key, `synthetic:${key}`);
  }
  useWorkshopProfileStore.getState().updateProfile({
    ownerName: "Synthetic Owner",
    document: "000.000.000-00",
  });
  localStorage.setItem(
    WEB_PII_ERASURE_CONSENT_KEY,
    "synthetic-consent-receipt",
  );
  previousPreferences = localStorage.getItem("open3dcalc_settings_v2");
  localStorage.setItem("open3dcalc_settings_v2", "synthetic-preference");
  await createRetiredVault();

  stopTabSession = await startWebPiiTabSession(
    database,
    lockManager as unknown as LockManager,
  );
  const api = createWebPiiErasureApi({
    database,
    storage: localStorage,
    indexedDBFactory: indexedDB,
    locks: lockManager as unknown as LockManager,
    makeRequestId: () => "opaque-req-0001",
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  });
  return { database, api, lockManager };
}

afterEach(async () => {
  releaseUnacknowledgedTab?.();
  releaseUnacknowledgedTab = null;
  await stopTabSession?.();
  stopTabSession = null;
  resetLocalDataLifecycleForTests();
  for (const key of localKeys) {
    if (key !== "open3dcalc_settings_v2") localStorage.removeItem(key);
  }
  if (previousPreferences === null) {
    localStorage.removeItem("open3dcalc_settings_v2");
  } else {
    localStorage.setItem("open3dcalc_settings_v2", previousPreferences);
  }
  previousPreferences = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  const activeDatabases = fixtureDatabases.splice(0);
  activeDatabases.forEach(({ database }) => database.close());
  await Promise.all(activeDatabases.map(({ name }) => deleteDatabase(name)));
  await deleteDatabase(WEB_PII_ERASURE_VAULT_DATABASE);
});

describe("Web PII erasure", () => {
  it("clears only inventoried PII targets, preserves preferences, and removes consent last", async () => {
    const fixture = await prepareErasureFixture();
    const removeOrder: string[] = [];
    const storage: Storage = {
      get length() {
        return localStorage.length;
      },
      clear: () => {
        throw new Error("unexpected_generic_storage_clear");
      },
      key: (index) => localStorage.key(index),
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      removeItem: (key) => {
        removeOrder.push(key);
        localStorage.removeItem(key);
      },
    };
    const api = createWebPiiErasureApi({
      database: fixture.database,
      storage,
      indexedDBFactory: indexedDB,
      locks: fixture.lockManager as unknown as LockManager,
      makeRequestId: () => "opaque-req-0002",
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    });

    await expect(api.start(false)).rejects.toThrow(
      "explicit_confirmation_required",
    );
    const result = await api.start(true);

    expect(result.state).toBe("completed");
    expect(result.requestId).toBe("opaque-req-0002");
    expect(result.verifiedTargets).toContain(
      "idb:open3dcalc-web-pii-v1/snapshots",
    );
    expect(
      WEB_PII_ERASURE_LOCAL_STORAGE_KEYS.every(
        (key) => localStorage.getItem(key) === null,
      ),
    ).toBe(true);
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBeNull();
    expect(localStorage.getItem(WORKSHOP_PROFILE_KEY)).toBeNull();
    expect(useWorkshopProfileStore.getState().profile).toEqual(
      DEFAULT_WORKSHOP_PROFILE,
    );
    expect(localStorage.getItem("open3dcalc_settings_v2")).toBe(
      "synthetic-preference",
    );
    const piiRemovalOrder = removeOrder.filter(
      (key) =>
        WEB_PII_ERASURE_LOCAL_STORAGE_KEYS.includes(
          key as (typeof WEB_PII_ERASURE_LOCAL_STORAGE_KEYS)[number],
        ) || key === WEB_PII_ERASURE_CONSENT_KEY,
    );
    expect(piiRemovalOrder.at(-1)).toBe(WEB_PII_ERASURE_CONSENT_KEY);
    expect(removeOrder.at(-1)).toBe(WEB_PII_ERASURE_GATE_KEY);
    expect(await readVaultCount()).toBe(0);
    await expect(
      fixture.database.readPersisted("customers"),
    ).resolves.toMatchObject({
      state: { customers: [], searchQuery: "" },
    });
    await expect(
      fixture.database.readPersisted("quotes"),
    ).resolves.toMatchObject({
      state: {
        quotes: [],
        nextNumber: 1,
        searchQuery: "",
        statusFilter: "sent",
      },
    });
    await expect(
      fixture.database.readPersisted("history"),
    ).resolves.toMatchObject({
      state: {
        entries: [],
        search: "",
        sortBy: "name",
        sortOrder: "asc",
        filterType: "fdm",
        dateFrom: 10,
        dateTo: 20,
      },
    });
    const serialized = JSON.stringify({ status: await api.status(), result });
    expect(serialized).not.toMatch(
      /synthetic-customer|synthetic-encrypted-fixture/i,
    );
  });

  it("remains pending until every tab holding the shared lock acknowledges scrub", async () => {
    const manager = new TestLockManager();
    const fixture = await prepareErasureFixture(manager);
    const otherTab = manager.holdShared();
    releaseUnacknowledgedTab = otherTab.release;
    const nativeStorage = window.localStorage;
    let failedStorageSignal = 0;
    let failedBroadcast = 0;
    vi.spyOn(window, "localStorage", "get").mockReturnValue({
      get length() {
        return nativeStorage.length;
      },
      clear: () => {
        throw new Error("unexpected_generic_storage_clear");
      },
      key: (index) => nativeStorage.key(index),
      getItem: (key) => nativeStorage.getItem(key),
      setItem: (key, value) => {
        if (key === WEB_PII_ERASURE_STORAGE_SIGNAL) {
          failedStorageSignal += 1;
          throw new DOMException(
            "Synthetic storage notification failure",
            "SecurityError",
          );
        }
        nativeStorage.setItem(key, value);
      },
      removeItem: (key) => nativeStorage.removeItem(key),
    } as Storage);
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        constructor() {
          failedBroadcast += 1;
          throw new Error("Synthetic broadcast notification failure");
        }
      },
    );

    const pending = await fixture.api.start(true);

    expect(pending.state).toBe("pending");
    expect(failedStorageSignal).toBeGreaterThan(0);
    expect(failedBroadcast).toBeGreaterThan(0);
    expect(await fixture.api.status()).toMatchObject({
      active: true,
      state: "pending",
    });
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBe(
      "synthetic-consent-receipt",
    );
    await expect(fixture.database.isPiiDeletionLocked()).resolves.toBe(true);
    await expect(
      fixture.database.setPiiDeletionLock(false),
    ).rejects.toMatchObject({
      code: "erasure_pending",
    });

    otherTab.release();
    releaseUnacknowledgedTab = null;
    await expect(fixture.api.retry()).resolves.toMatchObject({
      state: "completed",
    });
  });

  it("does not let reconsent unlock a pending erasure", async () => {
    const requestId = "opaque-req-pending-01";
    localStorage.setItem(
      WEB_PII_ERASURE_JOURNAL_KEY,
      JSON.stringify(
        createWebPiiErasureJournal(
          requestId,
          new Date("2026-01-01T00:00:00.000Z"),
        ),
      ),
    );
    useConsentStore.setState({ consentGiven: false });

    await expect(useConsentStore.getState().giveConsent()).rejects.toThrow(
      "Web PII erasure is pending",
    );
    expect(localStorage.getItem(WEB_PII_ERASURE_JOURNAL_KEY)).not.toBeNull();
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBeNull();
  });

  it("reports unavailable when localStorage or IndexedDB inventory is blocked", async () => {
    const fixture = await prepareErasureFixture();
    const blockedStorage = {
      getItem: () => {
        throw new DOMException("Synthetic storage blocked", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("Synthetic storage blocked", "SecurityError");
      },
      removeItem: () => {
        throw new DOMException("Synthetic storage blocked", "SecurityError");
      },
    } as unknown as Storage;
    const storageApi = createWebPiiErasureApi({
      database: fixture.database,
      storage: blockedStorage,
      indexedDBFactory: indexedDB,
      locks: fixture.lockManager as unknown as LockManager,
    });
    await expect(storageApi.status()).resolves.toMatchObject({
      active: true,
      available: false,
      blockerCodes: ["journal_storage_unavailable"],
    });
    await expect(storageApi.start(true)).rejects.toThrow(
      "journal_storage_unavailable",
    );

    const blockedDatabase = createWebPiiDatabase({
      indexedDBFactory: {
        open: () => {
          throw new DOMException(
            "Synthetic IndexedDB blocked",
            "SecurityError",
          );
        },
      } as unknown as IDBFactory,
    });
    const databaseApi = createWebPiiErasureApi({
      database: blockedDatabase,
      storage: localStorage,
      indexedDBFactory: indexedDB,
      locks: fixture.lockManager as unknown as LockManager,
    });
    const status = await databaseApi.status();
    expect(status.available).toBe(false);
    expect(status.blockerCodes.join(",")).toContain("open_failed");
  });

  it("resumes the same PII-free journal after an interrupted vault open", async () => {
    const fixture = await prepareErasureFixture();
    const requestId = "opaque-req-0003";
    let vaultOpenCalls = 0;
    const blockedFactory = {
      databases: () => indexedDB.databases(),
      open: (name: string, version?: number) => {
        if (name === WEB_PII_ERASURE_VAULT_DATABASE) {
          vaultOpenCalls += 1;
          if (vaultOpenCalls > 1) {
            throw new DOMException(
              "Synthetic blocked vault",
              "InvalidStateError",
            );
          }
        }
        return version === undefined
          ? indexedDB.open(name)
          : indexedDB.open(name, version);
      },
    } as IDBFactory;
    const interruptedApi = createWebPiiErasureApi({
      database: fixture.database,
      storage: localStorage,
      indexedDBFactory: blockedFactory,
      locks: fixture.lockManager as unknown as LockManager,
      makeRequestId: () => requestId,
    });

    await expect(interruptedApi.start(true)).rejects.toThrow(
      "retired_vault_open_failed",
    );
    const journal = JSON.parse(
      localStorage.getItem(WEB_PII_ERASURE_JOURNAL_KEY) ?? "null",
    ) as {
      request_id: string;
      state: string;
    };
    expect(journal).toMatchObject({ request_id: requestId, state: "clearing" });
    expect(JSON.stringify(journal)).not.toMatch(
      /Synthetic|synthetic-customer|synthetic-encrypted-fixture|synthetic-consent/i,
    );
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBe(
      "synthetic-consent-receipt",
    );

    const retry = createWebPiiErasureApi({
      database: fixture.database,
      storage: localStorage,
      indexedDBFactory: indexedDB,
      locks: fixture.lockManager as unknown as LockManager,
    });
    await expect(retry.retry()).resolves.toMatchObject({
      state: "completed",
      requestId,
    });
  });

  it("does not complete when the final IndexedDB rescan fails", async () => {
    const fixture = await prepareErasureFixture();
    const failingDatabase = {
      ...fixture.database,
      verifyPiiErased: async () => false,
    } as ReturnType<typeof createWebPiiDatabase>;
    const firstAttempt = createWebPiiErasureApi({
      database: failingDatabase,
      storage: localStorage,
      indexedDBFactory: indexedDB,
      locks: fixture.lockManager as unknown as LockManager,
      makeRequestId: () => "opaque-req-rescan-01",
    });

    await expect(firstAttempt.start(true)).rejects.toThrow(
      "current_idb_rescan_failed",
    );
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBe(
      "synthetic-consent-receipt",
    );
    await expect(firstAttempt.status()).resolves.toMatchObject({
      active: true,
      state: "clearing",
    });

    await expect(fixture.api.retry()).resolves.toMatchObject({
      state: "completed",
      requestId: "opaque-req-rescan-01",
    });
  });

  it("keeps erasure pending if the durable lock cannot be released after receipt removal", async () => {
    const fixture = await prepareErasureFixture();
    const failingDatabase = {
      ...fixture.database,
      setPiiErasureLock: async (active: boolean, requestId: string) => {
        if (!active) throw new Error("synthetic_final_lock_release_failure");
        await fixture.database.setPiiErasureLock(active, requestId);
      },
    } as ReturnType<typeof createWebPiiDatabase>;
    const firstAttempt = createWebPiiErasureApi({
      database: failingDatabase,
      storage: localStorage,
      indexedDBFactory: indexedDB,
      locks: fixture.lockManager as unknown as LockManager,
      makeRequestId: () => "opaque-req-unlock-01",
    });

    await expect(firstAttempt.start(true)).rejects.toThrow(
      "synthetic_final_lock_release_failure",
    );
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBeNull();
    await expect(fixture.database.isPiiErasurePending()).resolves.toBe(true);
    await expect(firstAttempt.status()).resolves.toMatchObject({
      active: true,
      state: "finalizing",
    });

    await expect(fixture.api.retry()).resolves.toMatchObject({
      state: "completed",
      requestId: "opaque-req-unlock-01",
    });
  });
});
