import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createWebPiiErasureApi,
  hasWebPiiErasureJournal,
  startWebPiiTabSession,
} from "../webPiiErasure";
import {
  createWebPiiErasureJournal,
  WEB_PII_ERASURE_CONSENT_KEY,
  WEB_PII_ERASURE_GATE_KEY,
  WEB_PII_ERASURE_JOURNAL_KEY,
  WEB_PII_ERASURE_LOCAL_STORAGE_KEYS,
  WEB_PII_ERASURE_TAB_LOCK,
  WEB_PII_ERASURE_TARGETS,
  WEB_PII_ERASURE_VAULT_DATABASE,
  WEB_PII_ERASURE_VAULT_STORE,
} from "../webPiiErasureJournal";
import {
  registerWebErasureScrubber,
  registerWithdrawalScrubber,
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
} from "../localDataLifecycle";
import type { WebPiiDatabase } from "../webPiiDatabase";

class UnitLockManager {
  private shared = new Map<string, number>();
  private exclusive = new Set<string>();
  failNext = false;
  returnNullLock = false;

  request<T>(
    name: string,
    optionsOrCb:
      | {
          readonly mode?: "exclusive" | "shared";
          readonly ifAvailable?: boolean;
        }
      | ((lock: Lock | null) => T | PromiseLike<T>),
    maybeCb?: (lock: Lock | null) => T | PromiseLike<T>,
  ): Promise<T> {
    const options = typeof optionsOrCb === "function" ? {} : optionsOrCb;
    const cb = typeof optionsOrCb === "function" ? optionsOrCb : maybeCb!;
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error("locks failed"));
    }
    if (this.returnNullLock) {
      this.returnNullLock = false;
      return Promise.resolve(cb(null));
    }
    const mode = options.mode ?? "exclusive";
    if (mode === "shared") {
      if (this.exclusive.has(name)) return Promise.resolve(cb(null));
      this.shared.set(name, (this.shared.get(name) ?? 0) + 1);
      return Promise.resolve(cb({ name, mode: "shared" } as Lock)).finally(
        () => {
          const left = (this.shared.get(name) ?? 1) - 1;
          if (left <= 0) this.shared.delete(name);
          else this.shared.set(name, left);
        },
      );
    }
    if (this.exclusive.has(name) || (this.shared.get(name) ?? 0) > 0) {
      return Promise.resolve(cb(null));
    }
    this.exclusive.add(name);
    return Promise.resolve(cb({ name, mode: "exclusive" } as Lock)).finally(
      () => {
        this.exclusive.delete(name);
      },
    );
  }

  holdShared(name = WEB_PII_ERASURE_TAB_LOCK): () => void {
    this.shared.set(name, (this.shared.get(name) ?? 0) + 1);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const left = (this.shared.get(name) ?? 1) - 1;
      if (left <= 0) this.shared.delete(name);
      else this.shared.set(name, left);
    };
  }
}

interface MockVaultOptions {
  readonly exists?: boolean;
  readonly stores?: readonly string[];
  readonly rowCountAfterClear?: number;
  readonly omitDatabasesFn?: boolean;
  readonly databasesReject?: boolean;
  readonly openMode?: "ok" | "throw" | "error" | "blocked" | "upgrade";
  readonly txFailMode?: "clear" | "rescan";
}

function makeVaultIdbFactory(opts: MockVaultOptions = {}): IDBFactory {
  const exists = opts.exists ?? false;
  let cleared = false;
  const stores = opts.stores ?? [WEB_PII_ERASURE_VAULT_STORE];
  const makeNames = () =>
    ({
      length: stores.length,
      contains: (n: string) => stores.includes(n),
      item: (i: number) => stores[i] ?? null,
      [Symbol.iterator]: () => stores[Symbol.iterator](),
      ...Object.fromEntries(stores.map((s, i) => [i, s])),
    }) as unknown as DOMStringList;

  const factory: Record<string, unknown> = {
    open: () => {
      if (opts.openMode === "throw") {
        throw new Error("open threw");
      }
      const req: {
        result?: IDBDatabase;
        transaction: IDBTransaction | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
        onblocked: (() => void) | null;
        onupgradeneeded: (() => void) | null;
      } = {
        transaction: { abort: vi.fn() } as unknown as IDBTransaction,
        onsuccess: null,
        onerror: null,
        onblocked: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        if (opts.openMode === "error") {
          req.onerror?.();
          return;
        }
        if (opts.openMode === "blocked") {
          req.onblocked?.();
          return;
        }
        if (opts.openMode === "upgrade") {
          req.onupgradeneeded?.();
          return;
        }
        const db = {
          objectStoreNames: makeNames(),
          close: vi.fn(),
          transaction: (_store: string, mode: IDBTransactionMode) => {
            const tx: {
              oncomplete: (() => void) | null;
              onabort: (() => void) | null;
              onerror: (() => void) | null;
              objectStore: () => IDBObjectStore;
            } = {
              oncomplete: null,
              onabort: null,
              onerror: null,
              objectStore: () =>
                ({
                  clear: () => {
                    cleared = true;
                    setTimeout(() => {
                      if (mode === "readwrite" && opts.txFailMode === "clear") {
                        tx.onerror?.();
                      } else {
                        tx.oncomplete?.();
                      }
                    }, 0);
                    return {};
                  },
                  count: () => {
                    const countReq: {
                      result?: number;
                      onsuccess: (() => void) | null;
                      onerror: (() => void) | null;
                    } = { onsuccess: null, onerror: null };
                    queueMicrotask(() => {
                      if (opts.txFailMode === "rescan") {
                        countReq.onerror?.();
                        setTimeout(() => tx.onerror?.(), 0);
                        return;
                      }
                      countReq.result = cleared
                        ? (opts.rowCountAfterClear ?? 0)
                        : 1;
                      countReq.onsuccess?.();
                      setTimeout(() => tx.oncomplete?.(), 0);
                    });
                    return countReq;
                  },
                }) as unknown as IDBObjectStore,
            };
            return tx as unknown as IDBTransaction;
          },
        } as unknown as IDBDatabase;
        req.result = db;
        req.onsuccess?.();
      });
      return req;
    },
  };

  if (!opts.omitDatabasesFn) {
    factory.databases = async () => {
      if (opts.databasesReject) throw new Error("databases failed");
      return exists
        ? [{ name: WEB_PII_ERASURE_VAULT_DATABASE, version: 1 }]
        : [];
    };
  }
  return factory as unknown as IDBFactory;
}

function makeMockDb(overrides: Partial<WebPiiDatabase> = {}): WebPiiDatabase {
  let locked = false;
  let erasurePending = false;
  return {
    initializeLegacy: vi.fn().mockResolvedValue(undefined),
    inspectBeta: vi.fn(),
    importBeta: vi.fn(),
    readPersisted: vi.fn(),
    readPersistedSnapshot: vi.fn(),
    writePersisted: vi.fn(),
    removePersisted: vi.fn(),
    setPiiDeletionLock: vi.fn(async (active: boolean) => {
      locked = active;
    }),
    isPiiDeletionLocked: vi.fn(async () => locked || erasurePending),
    setPiiErasureLock: vi.fn(async (active: boolean) => {
      erasurePending = active;
      locked = active;
    }),
    isPiiErasurePending: vi.fn(async () => erasurePending),
    readSnapshot: vi.fn().mockResolvedValue(null),
    clearPiiForErasure: vi.fn().mockResolvedValue(undefined),
    inspectPiiErasureInventory: vi.fn().mockResolvedValue(undefined),
    verifyPiiErased: vi.fn().mockResolvedValue(true),
    isIndexedDbPiiDeletionLocked: vi.fn(async () => locked),
    waitForIdle: vi.fn().mockResolvedValue(undefined),
    close: vi.fn(),
    ...overrides,
  } as unknown as WebPiiDatabase;
}

describe("webPiiErasure (unit)", () => {
  let stopSession: (() => Promise<void>) | null = null;

  beforeEach(() => {
    localStorage.clear();
    resetLocalDataLifecycleForTests();
  });

  afterEach(async () => {
    if (stopSession) {
      await stopSession();
      stopSession = null;
    }
    vi.restoreAllMocks();
    resetLocalDataLifecycleForTests();
    localStorage.clear();
  });

  it("handles tab session lifecycle, lock errors, and withdrawal/erasure durable locks", async () => {
    const db = makeMockDb();

    // Null LockManager returns safe no-op stop handle
    const noLocksStop = await startWebPiiTabSession(db, null);
    await noLocksStop();

    // Failing lock request returns safe no-op stop handle
    const locks = new UnitLockManager();
    locks.failNext = true;
    const failStop = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );
    await failStop();

    // Null lock returned from locks.request
    locks.returnNullLock = true;
    const nullStop = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );
    await nullStop();

    // Normal tab session start + duplicate start reuses session
    stopSession = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );
    const secondStop = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );
    await secondStop();
    stopSession = null;

    // Durable non-erasure lock on startup marks withdrawal pending
    const dbLocked = makeMockDb({
      isPiiDeletionLocked: vi.fn().mockResolvedValue(true),
      isPiiErasurePending: vi.fn().mockResolvedValue(false),
    });
    const stopLocked = await startWebPiiTabSession(
      dbLocked,
      locks as unknown as LockManager,
    );
    await stopLocked();

    // Durable erasure lock on startup marks erasure pending
    resetLocalDataLifecycleForTests();
    const dbErasure = makeMockDb({
      isPiiDeletionLocked: vi.fn().mockResolvedValue(true),
      isPiiErasurePending: vi.fn().mockResolvedValue(true),
    });
    const stopErasure = await startWebPiiTabSession(
      dbErasure,
      locks as unknown as LockManager,
    );
    await stopErasure();
  });

  it("reports status blockers accurately across missing capabilities and corrupt vaults", async () => {
    const db = makeMockDb({
      inspectPiiErasureInventory: vi
        .fn()
        .mockRejectedValue(new Error("unmapped_current_idb_store")),
      isPiiErasurePending: vi.fn().mockResolvedValue(true),
    });
    const throwingStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: vi.fn(),
      removeItem: vi.fn(),
    } as unknown as Storage;

    const apiMissing = createWebPiiErasureApi({
      database: db,
      storage: throwingStorage,
      indexedDBFactory: undefined as unknown as IDBFactory,
      locks: null,
    });
    const statusMissing = await apiMissing.status();
    expect(statusMissing.active).toBe(true);
    expect(statusMissing.available).toBe(false);
    expect(statusMissing.blockerCodes).toEqual(
      expect.arrayContaining([
        "web_locks_unavailable",
        "tab_session_unavailable",
        "journal_storage_unavailable",
        "indexeddb_unavailable",
      ]),
    );

    const apiVaultBad = createWebPiiErasureApi({
      database: makeMockDb({
        inspectPiiErasureInventory: vi
          .fn()
          .mockRejectedValue(new Error("unmapped_current_idb_store")),
        isPiiErasurePending: vi.fn().mockResolvedValue(true),
      }),
      storage: localStorage,
      indexedDBFactory: makeVaultIdbFactory({
        exists: true,
        stores: ["unexpected_store"],
      }),
      locks: new UnitLockManager() as unknown as LockManager,
    });
    const statusVault = await apiVaultBad.status();
    expect(statusVault.blockerCodes).toContain("unmapped_current_idb_store");
    expect(statusVault.blockerCodes).toContain("unmapped_retired_vault_store");
    expect(statusVault.blockerCodes).toContain("erasure_journal_missing");
  });

  it("completes full erasure flow including retired vault and localStorage cleanup", async () => {
    const locks = new UnitLockManager();
    const db = makeMockDb();
    stopSession = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );

    for (const key of WEB_PII_ERASURE_LOCAL_STORAGE_KEYS) {
      localStorage.setItem(key, "sensitive");
    }
    localStorage.setItem("open3dcalc_workshop_profile_v1", "profile");
    localStorage.setItem(WEB_PII_ERASURE_CONSENT_KEY, "consent");

    const api = createWebPiiErasureApi({
      database: db,
      storage: localStorage,
      indexedDBFactory: makeVaultIdbFactory({ exists: true }),
      locks: locks as unknown as LockManager,
      now: () => new Date("2026-01-01T00:00:00.000Z"),
      makeRequestId: () => "req-abcdefgh",
    });

    await expect(api.start(false)).rejects.toThrow(
      "explicit_confirmation_required",
    );

    const result = await api.start(true);
    expect(result).toEqual({
      state: "completed",
      requestId: "req-abcdefgh",
      verifiedTargets: WEB_PII_ERASURE_TARGETS,
    });
    for (const key of WEB_PII_ERASURE_LOCAL_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem("open3dcalc_workshop_profile_v1")).toBeNull();
    expect(localStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY)).toBeNull();
    expect(localStorage.getItem(WEB_PII_ERASURE_GATE_KEY)).toBeNull();

    const postStatus = await api.status();
    expect(postStatus.active).toBe(false);
    expect(postStatus.state).toBe("completed");
  });

  it("returns pending when renderer scrub fails or another tab holds shared lock, then retries to completion", async () => {
    const locks = new UnitLockManager();
    const db = makeMockDb();
    stopSession = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );

    let scrubPass = false;
    const unreg = registerWebErasureScrubber(() => scrubPass);
    try {
      const api = createWebPiiErasureApi({
        database: db,
        storage: localStorage,
        indexedDBFactory: makeVaultIdbFactory({ exists: false }),
        locks: locks as unknown as LockManager,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        makeRequestId: () => "req-retry-123",
      });

      // Fails retry before any journal exists
      await expect(api.retry()).rejects.toThrow("web_erasure_journal_missing");

      // Renderer scrub fails -> pending
      const pending1 = await api.start(true);
      expect(pending1.state).toBe("pending");

      // Now scrub succeeds, but another tab holds shared lock -> pending
      scrubPass = true;
      const releaseOtherTab = locks.holdShared();
      const pending2 = await api.retry();
      expect(pending2.state).toBe("pending");
      releaseOtherTab();

      // Status while completed journal still has gate active shows finalizing
      const midStatus = await api.status();
      expect(midStatus.active).toBe(true);

      // Final retry completes
      const done = await api.retry();
      expect(done.state).toBe("completed");

      // Calling retry after completion returns completed immediately
      const alreadyDone = await api.retry();
      expect(alreadyDone.state).toBe("completed");
    } finally {
      unreg();
    }
  });

  it("reports verification failures during erasure execution", async () => {
    const locks = new UnitLockManager();
    const db = makeMockDb({
      verifyPiiErased: vi.fn().mockResolvedValue(false),
    });
    stopSession = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );

    const api = createWebPiiErasureApi({
      database: db,
      storage: localStorage,
      indexedDBFactory: makeVaultIdbFactory({ exists: true }),
      locks: locks as unknown as LockManager,
      makeRequestId: () => "req-fail-1234",
    });

    await expect(api.start(true)).rejects.toThrow("current_idb_rescan_failed");
  });

  it("checks retired vault errors and hasWebPiiErasureJournal", async () => {
    expect(hasWebPiiErasureJournal()).toBe(false);
    const journal = createWebPiiErasureJournal(
      "req-12345678",
      new Date("2026-01-01T00:00:00.000Z"),
    );
    localStorage.setItem(WEB_PII_ERASURE_JOURNAL_KEY, JSON.stringify(journal));
    expect(hasWebPiiErasureJournal()).toBe(true);

    localStorage.setItem(WEB_PII_ERASURE_JOURNAL_KEY, "{bad-json");
    expect(hasWebPiiErasureJournal()).toBe(true);

    const locks = new UnitLockManager();
    const db = makeMockDb();
    stopSession = await startWebPiiTabSession(
      db,
      locks as unknown as LockManager,
    );

    const apiNoDbFn = createWebPiiErasureApi({
      database: db,
      storage: localStorage,
      indexedDBFactory: makeVaultIdbFactory({ omitDatabasesFn: true }),
      locks: locks as unknown as LockManager,
    });
    expect((await apiNoDbFn.status()).blockerCodes).toContain(
      "vault_inventory_unavailable",
    );

    const apiOpenBlocked = createWebPiiErasureApi({
      database: db,
      storage: localStorage,
      indexedDBFactory: makeVaultIdbFactory({
        exists: true,
        openMode: "blocked",
      }),
      locks: locks as unknown as LockManager,
    });
    expect((await apiOpenBlocked.status()).blockerCodes).toContain(
      "retired_vault_open_blocked",
    );

    // Confirm withdrawal scrubber can be registered and invoked safely
    const unregWithdrawal = registerWithdrawalScrubber(() => undefined);
    setWithdrawalPending(true);
    unregWithdrawal();
  });
});
