import { webPiiDatabase, type WebPiiDatabase } from "./webPiiDatabase";
import {
  isWebPiiErasurePending,
  isWebPiiErasureRendererScrubbed,
  setWebPiiErasurePending,
  isWithdrawalPending,
  setWithdrawalPending,
  subscribeLocalDataLifecycle,
} from "./localDataLifecycle";
import {
  createWebPiiErasureJournal,
  isWebPiiErasureLocked,
  readWebPiiErasureJournal,
  transitionWebPiiErasureJournal,
  WEB_PII_ERASURE_CONSENT_KEY,
  WEB_PII_ERASURE_GATE_KEY,
  WEB_PII_ERASURE_JOURNAL_LOCK,
  WEB_PII_ERASURE_JOURNAL_KEY,
  WEB_PII_ERASURE_LOCAL_STORAGE_KEYS,
  WEB_PII_ERASURE_TAB_LOCK,
  WEB_PII_ERASURE_TARGETS,
  WEB_PII_ERASURE_VAULT_DATABASE,
  WEB_PII_ERASURE_VAULT_STORE,
  type WebPiiErasureJournal,
} from "./webPiiErasureJournal";

export interface WebPiiErasureStatus {
  readonly active: boolean;
  readonly available: boolean;
  readonly state: WebPiiErasureJournal["state"] | null;
  readonly blockerCodes: readonly string[];
  readonly targets: readonly string[];
}

export interface WebPiiErasureResult {
  readonly state: "completed" | "pending";
  readonly requestId: string;
  readonly verifiedTargets: readonly string[];
}

interface WebPiiTabSession {
  readonly ready: boolean;
  readonly locks: LockManager;
  readonly database: WebPiiDatabase;
  releaseForErasure(): Promise<void>;
  stop(): Promise<void>;
}

let activeTabSession: WebPiiTabSession | null = null;

function browserLockManager(): LockManager | null {
  try {
    return typeof navigator === "undefined" ? null : navigator.locks;
  } catch {
    return null;
  }
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/**
 * Keep a shared Web Lock while this app tab can hold PII in memory. During an
 * erasure notification, scrub first, drain outstanding IndexedDB work, then
 * release the lock. The erasure's exclusive lock can only be acquired after
 * every participating app tab has done so; a sleeping tab keeps the operation
 * pending rather than being presumed clear.
 */
export async function startWebPiiTabSession(
  database: WebPiiDatabase = webPiiDatabase,
  locks: LockManager | null = browserLockManager(),
): Promise<() => Promise<void>> {
  if (activeTabSession)
    return () => activeTabSession?.stop() ?? Promise.resolve();
  if (!locks) return async () => undefined;

  let stopped = false;
  let ready = false;
  let releaseHeld: (() => void) | null = null;
  let currentRequest: Promise<void> | null = null;
  let lifecycleWake = deferred();
  const firstReady = deferred();
  let failure: unknown = null;

  const publishReady = (): void => {
    if (ready) return;
    ready = true;
    firstReady.resolve();
  };

  const onLifecycleChange = (): void => {
    lifecycleWake.resolve();
    lifecycleWake = deferred();
    if (!isWithdrawalPending()) return;
    void (async () => {
      if (isWebPiiErasurePending() && !isWebPiiErasureRendererScrubbed()) {
        return;
      }
      await database.waitForIdle();
      releaseHeld?.();
    })();
  };
  const unsubscribe = subscribeLocalDataLifecycle(onLifecycleChange);
  const waitUntilReleased = (): Promise<void> =>
    new Promise<void>((resolve) => {
      releaseHeld = resolve;
      if (stopped) resolve();
    });

  const run = async (): Promise<void> => {
    while (!stopped) {
      if (isWithdrawalPending()) {
        await lifecycleWake.promise;
        continue;
      }
      const request = locks.request(
        WEB_PII_ERASURE_TAB_LOCK,
        { mode: "shared" },
        async (lock) => {
          if (!lock) throw new Error("Web PII tab lock is unavailable");
          const durableLock = await database
            .isPiiDeletionLocked()
            .catch(() => true);
          if (stopped) return;
          if (durableLock) {
            const erasureLock = await database
              .isPiiErasurePending()
              .catch(() => isWebPiiErasureLocked());
            if (erasureLock || isWebPiiErasureLocked()) {
              setWebPiiErasurePending(true);
            } else setWithdrawalPending(true);
            publishReady();
            if (!isWebPiiErasurePending()) {
              // A non-erasure withdrawal remains locked, but does not need an
              // erasure-only scrub acknowledgement.
              await waitUntilReleased();
            }
            return;
          }
          if (isWithdrawalPending()) return;
          publishReady();
          await waitUntilReleased();
          releaseHeld = null;
        },
      );
      currentRequest = request.then(
        () => undefined,
        (error: unknown) => {
          failure = error;
          publishReady();
        },
      );
      await currentRequest;
      currentRequest = null;
      releaseHeld = null;
      if (failure) return;
    }
  };

  const runner = run();
  await firstReady.promise;
  if (failure) {
    stopped = true;
    unsubscribe();
    await runner;
    return async () => undefined;
  }

  const session: WebPiiTabSession = {
    ready: true,
    locks,
    database,
    async releaseForErasure(): Promise<void> {
      if (isWebPiiErasurePending() && !isWebPiiErasureRendererScrubbed()) {
        throw new Error("Web PII renderer scrub was not confirmed");
      }
      await database.waitForIdle();
      releaseHeld?.();
      await currentRequest;
    },
    async stop(): Promise<void> {
      stopped = true;
      releaseHeld?.();
      lifecycleWake.resolve();
      unsubscribe();
      await currentRequest;
      await runner;
      if (activeTabSession === session) activeTabSession = null;
    },
  };
  activeTabSession = session;
  return () => session.stop();
}

function sessionReady(): boolean {
  return activeTabSession?.ready === true;
}

function safeStorage(): Storage {
  if (typeof window === "undefined" || !window.localStorage) {
    throw new Error("web_local_storage_unavailable");
  }
  return window.localStorage;
}

function persistJournal(storage: Storage, journal: WebPiiErasureJournal): void {
  const encoded = JSON.stringify(journal);
  storage.setItem(WEB_PII_ERASURE_JOURNAL_KEY, encoded);
  if (storage.getItem(WEB_PII_ERASURE_JOURNAL_KEY) !== encoded) {
    throw new Error("web_erasure_journal_unverified");
  }
}

function persistErasureGate(storage: Storage, requestId: string): void {
  storage.setItem(WEB_PII_ERASURE_GATE_KEY, requestId);
  if (storage.getItem(WEB_PII_ERASURE_GATE_KEY) !== requestId) {
    throw new Error("web_erasure_gate_unverified");
  }
}

function removeErasureGate(storage: Storage): void {
  storage.removeItem(WEB_PII_ERASURE_GATE_KEY);
  if (storage.getItem(WEB_PII_ERASURE_GATE_KEY) !== null) {
    throw new Error("web_erasure_gate_remains");
  }
}

async function inspectRetiredVault(factory: IDBFactory): Promise<void> {
  if (typeof factory.databases !== "function") {
    throw new Error("vault_inventory_unavailable");
  }
  let databases: IDBDatabaseInfo[];
  try {
    databases = await factory.databases();
  } catch {
    throw new Error("vault_inventory_unavailable");
  }
  if (
    !databases.some(
      (database) => database.name === WEB_PII_ERASURE_VAULT_DATABASE,
    )
  ) {
    return;
  }
  const db = await openExistingVault(factory);
  if (!db) return;
  try {
    const stores = Array.from(db.objectStoreNames);
    if (stores.length !== 1 || stores[0] !== WEB_PII_ERASURE_VAULT_STORE) {
      throw new Error("unmapped_retired_vault_store");
    }
  } finally {
    db.close();
  }
}

async function openExistingVault(
  factory: IDBFactory,
): Promise<IDBDatabase | null> {
  let databases: IDBDatabaseInfo[];
  try {
    databases = await factory.databases();
  } catch {
    throw new Error("vault_inventory_unavailable");
  }
  if (
    !databases.some(
      (database) => database.name === WEB_PII_ERASURE_VAULT_DATABASE,
    )
  ) {
    return null;
  }
  return new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(WEB_PII_ERASURE_VAULT_DATABASE);
    } catch {
      reject(new Error("retired_vault_open_failed"));
      return;
    }
    request.onupgradeneeded = () => {
      try {
        request.transaction?.abort();
      } catch {
        // The open will fail; a new or unexpected vault is not erased.
      }
      reject(new Error("retired_vault_changed"));
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("retired_vault_open_failed"));
    request.onblocked = () => reject(new Error("retired_vault_open_blocked"));
  });
}

async function eraseRetiredVault(factory: IDBFactory): Promise<boolean> {
  const db = await openExistingVault(factory);
  if (!db) return true;
  try {
    const stores = Array.from(db.objectStoreNames);
    if (stores.length !== 1 || stores[0] !== WEB_PII_ERASURE_VAULT_STORE) {
      throw new Error("unmapped_retired_vault_store");
    }
    const transaction = db.transaction(
      WEB_PII_ERASURE_VAULT_STORE,
      "readwrite",
    );
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new Error("retired_vault_delete_failed"));
      transaction.onerror = () =>
        reject(new Error("retired_vault_delete_failed"));
    });
    transaction.objectStore(WEB_PII_ERASURE_VAULT_STORE).clear();
    await finished;
  } finally {
    db.close();
  }
  const check = await openExistingVault(factory);
  if (!check) return true;
  try {
    const transaction = check.transaction(
      WEB_PII_ERASURE_VAULT_STORE,
      "readonly",
    );
    const count = await new Promise<number>((resolve, reject) => {
      const request = transaction
        .objectStore(WEB_PII_ERASURE_VAULT_STORE)
        .count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("retired_vault_rescan_failed"));
    });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(new Error("retired_vault_rescan_failed"));
      transaction.onabort = () =>
        reject(new Error("retired_vault_rescan_failed"));
    });
    return count === 0;
  } finally {
    check.close();
  }
}

const ADDITIONAL_DELETE_ALL_STORAGE_KEYS = [
  "open3dcalc_workshop_profile_v1",
] as const;

function checkLocalStorageTargets(storage: Storage): boolean {
  return (
    WEB_PII_ERASURE_LOCAL_STORAGE_KEYS.every(
      (key) => storage.getItem(key) === null,
    ) &&
    ADDITIONAL_DELETE_ALL_STORAGE_KEYS.every(
      (key) => storage.getItem(key) === null,
    )
  );
}

function removeLocalStorageTargets(storage: Storage): void {
  for (const key of [
    ...WEB_PII_ERASURE_LOCAL_STORAGE_KEYS,
    ...ADDITIONAL_DELETE_ALL_STORAGE_KEYS,
  ]) {
    storage.removeItem(key);
    if (storage.getItem(key) !== null) {
      throw new Error("localstorage_target_remains");
    }
  }
}

async function acquireErasureLock<T>(
  locks: LockManager,
  operation: () => Promise<T>,
): Promise<T | null> {
  return locks.request(
    WEB_PII_ERASURE_TAB_LOCK,
    { mode: "exclusive", ifAvailable: true },
    async (lock) => (lock ? operation() : null),
  );
}

export function createWebPiiErasureApi(
  options: {
    readonly database?: WebPiiDatabase;
    readonly storage?: Storage;
    readonly indexedDBFactory?: IDBFactory;
    readonly locks?: LockManager | null;
    readonly now?: () => Date;
    readonly makeRequestId?: () => string;
  } = {},
): {
  status(): Promise<WebPiiErasureStatus>;
  start(userConfirmed: boolean): Promise<WebPiiErasureResult>;
  retry(): Promise<WebPiiErasureResult>;
} {
  const database = options.database ?? webPiiDatabase;
  const now = options.now ?? (() => new Date());
  const storage = options.storage;
  const factory = options.indexedDBFactory ?? globalThis.indexedDB;
  const locks =
    options.locks === undefined ? browserLockManager() : options.locks;

  function getStorage(): Storage {
    return storage ?? safeStorage();
  }

  async function blockers(): Promise<string[]> {
    const reasons: string[] = [];
    if (!locks) reasons.push("web_locks_unavailable");
    if (!sessionReady()) reasons.push("tab_session_unavailable");
    try {
      const journalStorage = getStorage();
      journalStorage.getItem(WEB_PII_ERASURE_JOURNAL_KEY);
    } catch {
      reasons.push("journal_storage_unavailable");
    }
    if (!factory) reasons.push("indexeddb_unavailable");
    if (factory) {
      try {
        await database.inspectPiiErasureInventory();
      } catch (error) {
        reasons.push(
          error instanceof Error ? error.message : "current_idb_unavailable",
        );
      }
      try {
        await inspectRetiredVault(factory);
      } catch (error) {
        reasons.push(
          error instanceof Error ? error.message : "retired_vault_unavailable",
        );
      }
    }
    try {
      const erasurePending = await database.isPiiErasurePending();
      if (erasurePending && !readWebPiiErasureJournal(getStorage())) {
        reasons.push("erasure_journal_missing");
      }
    } catch {
      reasons.push("erasure_lock_unreadable");
    }
    return [...new Set(reasons)];
  }

  async function status(): Promise<WebPiiErasureStatus> {
    let journal: WebPiiErasureJournal | null = null;
    let active: boolean;
    try {
      const localStorage = getStorage();
      journal = readWebPiiErasureJournal(localStorage);
      active = isWebPiiErasureLocked(localStorage);
    } catch {
      active = true;
    }
    try {
      active = (await database.isPiiErasurePending()) || active;
    } catch {
      active = true;
    }
    const blockerCodes = await blockers();
    return {
      active,
      available: blockerCodes.length === 0,
      state:
        active && journal?.state === "completed"
          ? "finalizing"
          : (journal?.state ?? null),
      blockerCodes,
      targets: WEB_PII_ERASURE_TARGETS,
    };
  }

  async function run(
    journal: WebPiiErasureJournal,
  ): Promise<WebPiiErasureResult> {
    const journalStorage = getStorage();
    const currentLocks = locks;
    if (!currentLocks || !sessionReady()) {
      throw new Error("web_erasure_lock_unavailable");
    }
    setWebPiiErasurePending(true);
    persistErasureGate(journalStorage, journal.request_id);
    await database.setPiiErasureLock(true, journal.request_id);
    if (!isWebPiiErasureRendererScrubbed()) {
      return {
        state: "pending",
        requestId: journal.request_id,
        verifiedTargets: [],
      };
    }
    await activeTabSession?.releaseForErasure();
    const outcome = await acquireErasureLock(currentLocks, async () => {
      if (!isWebPiiErasureRendererScrubbed()) {
        throw new Error("web_erasure_renderer_clear_unverified");
      }
      let current = readWebPiiErasureJournal(journalStorage);
      if (!current || current.request_id !== journal.request_id) {
        throw new Error("web_erasure_journal_changed");
      }
      if (current.state !== "completed") {
        current = transitionWebPiiErasureJournal(current, "clearing", now());
        persistJournal(journalStorage, current);
      }

      await database.clearPiiForErasure();
      removeLocalStorageTargets(journalStorage);
      if (!(await eraseRetiredVault(factory!))) {
        throw new Error("retired_vault_rescan_failed");
      }
      if (!(await database.verifyPiiErased())) {
        throw new Error("current_idb_rescan_failed");
      }
      if (!checkLocalStorageTargets(journalStorage)) {
        throw new Error("localstorage_rescan_failed");
      }

      current = transitionWebPiiErasureJournal(current, "finalizing", now());
      persistJournal(journalStorage, current);
      journalStorage.removeItem(WEB_PII_ERASURE_CONSENT_KEY);
      if (journalStorage.getItem(WEB_PII_ERASURE_CONSENT_KEY) !== null) {
        throw new Error("consent_receipt_remains");
      }
      current = transitionWebPiiErasureJournal(current, "completed", now());
      persistJournal(journalStorage, current);
      // Keep the durable IndexedDB lock engaged until the PII-free local gate
      // is removed. A crash between these steps is recovered from the durable
      // operation id, while reconsent still cannot release the IndexedDB lock.
      removeErasureGate(journalStorage);
      // The durable IndexedDB gate is released only after the receipt has been
      // removed. Its PII-free journal and operation id make a crash before this
      // point resumable without allowing reconsent to unlock it.
      await database.setPiiErasureLock(false, current.request_id);
      if (await database.isPiiDeletionLocked()) {
        throw new Error("indexeddb_lock_unresolved");
      }
      if (isWebPiiErasureLocked(journalStorage)) {
        throw new Error("web_erasure_lock_unresolved");
      }
      return {
        state: "completed" as const,
        requestId: current.request_id,
        verifiedTargets: WEB_PII_ERASURE_TARGETS,
      };
    });
    if (outcome === null) {
      return {
        state: "pending",
        requestId: journal.request_id,
        verifiedTargets: [],
      };
    }
    setWebPiiErasurePending(false);
    return outcome;
  }

  async function start(userConfirmed: boolean): Promise<WebPiiErasureResult> {
    const blockerCodes = await blockers();
    if (blockerCodes.length > 0) {
      throw new Error(blockerCodes.join(","));
    }
    if (!locks) throw new Error("web_locks_unavailable");
    const { journal } = await locks.request(
      WEB_PII_ERASURE_JOURNAL_LOCK,
      { mode: "exclusive" },
      async () => {
        const journalStorage = getStorage();
        const existing = readWebPiiErasureJournal(journalStorage);
        const durableErasurePending = await database.isPiiErasurePending();
        if (
          existing &&
          (isWebPiiErasureLocked(journalStorage) || durableErasurePending)
        ) {
          return { journal: existing };
        }
        if (durableErasurePending) {
          throw new Error("erasure_journal_missing");
        }
        if (userConfirmed !== true) {
          throw new Error("explicit_confirmation_required");
        }
        const created = createWebPiiErasureJournal(
          options.makeRequestId?.() ?? globalThis.crypto.randomUUID(),
          now(),
        );
        persistJournal(journalStorage, created);
        return { journal: created };
      },
    );
    return run(journal);
  }

  async function retry(): Promise<WebPiiErasureResult> {
    const journalStorage = getStorage();
    const journal = readWebPiiErasureJournal(journalStorage);
    if (!journal) throw new Error("web_erasure_journal_missing");
    const durableLock = await database.isPiiErasurePending();
    if (!isWebPiiErasureLocked(journalStorage) && !durableLock) {
      return {
        state: "completed",
        requestId: journal.request_id,
        verifiedTargets: WEB_PII_ERASURE_TARGETS,
      };
    }
    return run(journal);
  }

  return { status, start, retry };
}

export const webPiiErasureApi = createWebPiiErasureApi();

export function hasWebPiiErasureJournal(): boolean {
  try {
    return readWebPiiErasureJournal() !== null;
  } catch {
    return true;
  }
}
