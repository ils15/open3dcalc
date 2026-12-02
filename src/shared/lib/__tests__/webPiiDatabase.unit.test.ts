import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createWebPiiDatabase,
  type WebPiiFailurePhase,
} from "../webPiiDatabase";
import {
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
} from "../localDataLifecycle";
import { DEMO_HISTORY_SEEDS } from "../demoDataset";
import { MAX_PERSISTED_QUOTE_NEXT_NUMBER } from "../quoteNumberLimits";
import type { HistoryEntry } from "@/shared/types";

interface InMemoryStoreConfig {
  readonly keyPath: string;
  rows: Map<string, Record<string, unknown>>;
}

interface InMemoryDbState {
  version: number;
  stores: Map<string, InMemoryStoreConfig>;
}

interface MemoryIdbControls {
  readonly factory: IDBFactory;
  readonly dbs: Map<string, InMemoryDbState>;
  failOpenMode?: "throw" | "error" | "blocked";
  failTransaction?: boolean;
  addExtraStore: (dbName: string, storeName: string) => void;
  putRaw: (
    dbName: string,
    storeName: string,
    row: Record<string, unknown>,
  ) => void;
  deleteRaw: (dbName: string, storeName: string, key: string) => void;
}

function makeDomStringList(names: () => string[]): DOMStringList {
  const list = {
    get length() {
      return names().length;
    },
    item(index: number) {
      return names()[index] ?? null;
    },
    contains(name: string) {
      return names().includes(name);
    },
    [Symbol.iterator]() {
      return names()[Symbol.iterator]();
    },
  };
  return new Proxy(list, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && /^\d+$/.test(prop)) {
        return names()[Number(prop)];
      }
      return Reflect.get(target, prop, receiver);
    },
  }) as unknown as DOMStringList;
}

function createInMemoryIdb(): MemoryIdbControls {
  const dbs = new Map<string, InMemoryDbState>();
  const controls: MemoryIdbControls = {
    dbs,
    factory: null as unknown as IDBFactory,
    addExtraStore(dbName, storeName) {
      const state = dbs.get(dbName);
      if (state && !state.stores.has(storeName)) {
        state.stores.set(storeName, { keyPath: "id", rows: new Map() });
      }
    },
    putRaw(dbName, storeName, row) {
      const state = dbs.get(dbName);
      const store = state?.stores.get(storeName);
      if (!store) throw new Error(`Missing store ${storeName}`);
      const key = String(row[store.keyPath]);
      store.rows.set(key, structuredClone(row));
    },
    deleteRaw(dbName, storeName, key) {
      dbs.get(dbName)?.stores.get(storeName)?.rows.delete(key);
    },
  };

  function makeRequest<T>(
    execute: () => T,
    onDone?: () => void,
  ): IDBRequest<T> {
    const req: {
      result?: T;
      error: DOMException | null;
      onsuccess: ((ev: Event) => void) | null;
      onerror: ((ev: Event) => void) | null;
    } = {
      error: null,
      onsuccess: null,
      onerror: null,
    };
    queueMicrotask(() => {
      try {
        req.result = execute();
        req.onsuccess?.(new Event("success"));
      } catch (err) {
        req.error =
          err instanceof DOMException
            ? err
            : new DOMException(String(err), "UnknownError");
        req.onerror?.(new Event("error"));
      } finally {
        onDone?.();
      }
    });
    return req as unknown as IDBRequest<T>;
  }

  function makeDbWrapper(name: string, state: InMemoryDbState): IDBDatabase {
    const wrapper = {
      name,
      get version() {
        return state.version;
      },
      objectStoreNames: makeDomStringList(() =>
        Array.from(state.stores.keys()),
      ),
      onversionchange: null as ((ev: Event) => void) | null,
      close: () => undefined,
      createObjectStore(
        storeName: string,
        opts?: IDBObjectStoreParameters,
      ): IDBObjectStore {
        const keyPath = typeof opts?.keyPath === "string" ? opts.keyPath : "id";
        if (!state.stores.has(storeName)) {
          state.stores.set(storeName, { keyPath, rows: new Map() });
        }
        return {} as IDBObjectStore;
      },
      transaction(
        storeNames: string | string[],
        mode: IDBTransactionMode = "readonly",
      ): IDBTransaction {
        if (controls.failTransaction) {
          throw new DOMException(
            "Transaction unavailable",
            "InvalidStateError",
          );
        }
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        for (const s of names) {
          if (!state.stores.has(s)) {
            throw new DOMException(`NotFoundError: ${s}`, "NotFoundError");
          }
        }
        // Stage store contents for transactional rollback on abort.
        const staged = new Map<string, Map<string, Record<string, unknown>>>();
        for (const s of names) {
          const orig = state.stores.get(s)!.rows;
          const copy = new Map<string, Record<string, unknown>>();
          for (const [k, v] of orig) copy.set(k, structuredClone(v));
          staged.set(s, copy);
        }

        let aborted = false;
        let settled = false;
        let pendingOps = 0;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const tx: {
          error: DOMException | null;
          oncomplete: ((ev: Event) => void) | null;
          onabort: ((ev: Event) => void) | null;
          onerror: ((ev: Event) => void) | null;
          objectStore: (storeName: string) => IDBObjectStore;
          abort: () => void;
        } = {
          error: null,
          oncomplete: null,
          onabort: null,
          onerror: null,
          abort() {
            if (settled || aborted) return;
            aborted = true;
            if (timer) clearTimeout(timer);
            queueMicrotask(() => {
              if (settled) return;
              settled = true;
              tx.onabort?.(new Event("abort"));
            });
          },
          objectStore(storeName: string): IDBObjectStore {
            const storeConfig = state.stores.get(storeName);
            const rows = staged.get(storeName);
            if (!storeConfig || !rows) {
              throw new DOMException(
                `NotFoundError: ${storeName}`,
                "NotFoundError",
              );
            }
            const scheduleCommit = () => {
              if (timer) clearTimeout(timer);
              timer = setTimeout(() => {
                if (settled || aborted || pendingOps > 0) return;
                settled = true;
                if (mode === "readwrite") {
                  for (const [sName, sRows] of staged) {
                    const target = state.stores.get(sName);
                    if (target) target.rows = sRows;
                  }
                }
                tx.oncomplete?.(new Event("complete"));
              }, 0);
            };
            const wrapOp = <T>(fn: () => T): IDBRequest<T> => {
              pendingOps += 1;
              return makeRequest(fn, () => {
                pendingOps -= 1;
                scheduleCommit();
              });
            };
            return {
              getAll: () =>
                wrapOp(() =>
                  Array.from(rows.values()).map((v) => structuredClone(v)),
                ),
              getAllKeys: () => wrapOp(() => Array.from(rows.keys())),
              get: (key: IDBValidKey) =>
                wrapOp(() => {
                  const found = rows.get(String(key));
                  return found ? structuredClone(found) : undefined;
                }),
              count: () => wrapOp(() => rows.size),
              put: (val: Record<string, unknown>) =>
                wrapOp(() => {
                  if (aborted) throw new DOMException("Aborted", "AbortError");
                  const k = String(val[storeConfig.keyPath]);
                  rows.set(k, structuredClone(val));
                  return k;
                }),
              delete: (key: IDBValidKey) =>
                wrapOp(() => {
                  if (aborted) throw new DOMException("Aborted", "AbortError");
                  rows.delete(String(key));
                  return undefined;
                }),
              clear: () =>
                wrapOp(() => {
                  if (aborted) throw new DOMException("Aborted", "AbortError");
                  rows.clear();
                  return undefined;
                }),
            } as unknown as IDBObjectStore;
          },
        };

        setTimeout(() => {
          if (!settled && !aborted && pendingOps === 0) {
            settled = true;
            if (mode === "readwrite") {
              for (const [sName, sRows] of staged) {
                const target = state.stores.get(sName);
                if (target) target.rows = sRows;
              }
            }
            tx.oncomplete?.(new Event("complete"));
          }
        }, 0);

        return tx as unknown as IDBTransaction;
      },
    };
    return wrapper as unknown as IDBDatabase;
  }

  const factory: IDBFactory = {
    open(name: string, version?: number): IDBOpenDBRequest {
      if (controls.failOpenMode === "throw") {
        throw new DOMException("Open failed", "UnknownError");
      }
      const req: {
        result?: IDBDatabase;
        error: DOMException | null;
        transaction: IDBTransaction | null;
        onupgradeneeded: ((ev: IDBVersionChangeEvent) => void) | null;
        onsuccess: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
        onblocked: ((ev: Event) => void) | null;
      } = {
        error: null,
        transaction: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      queueMicrotask(() => {
        if (controls.failOpenMode === "error") {
          req.error = new DOMException("Open error", "UnknownError");
          req.onerror?.(new Event("error"));
          return;
        }
        if (controls.failOpenMode === "blocked") {
          req.onblocked?.(new Event("blocked"));
          return;
        }
        const targetVersion = version ?? 1;
        let state = dbs.get(name);
        const needsUpgrade = !state || targetVersion > state.version;
        if (!state) {
          state = { version: targetVersion, stores: new Map() };
          dbs.set(name, state);
        } else if (needsUpgrade) {
          state.version = targetVersion;
        }
        const wrapper = makeDbWrapper(name, state);
        req.result = wrapper;
        if (needsUpgrade) {
          let upgradeAborted = false;
          req.transaction = {
            abort: () => {
              upgradeAborted = true;
            },
          } as unknown as IDBTransaction;
          req.onupgradeneeded?.(
            new Event("upgradeneeded") as IDBVersionChangeEvent,
          );
          req.transaction = null;
          if (upgradeAborted) {
            dbs.delete(name);
            req.error = new DOMException("Aborted", "AbortError");
            req.onerror?.(new Event("error"));
            return;
          }
        }
        req.onsuccess?.(new Event("success"));
      });
      return req as unknown as IDBOpenDBRequest;
    },
    databases: async () =>
      Array.from(dbs.entries()).map(([name, s]) => ({
        name,
        version: s.version,
      })),
  } as unknown as IDBFactory;

  (controls as { factory: IDBFactory }).factory = factory;
  return controls;
}

const KEYS = {
  customers: "open3dcalc_customers_v1",
  quotes: "open3dcalc_quotes_v1",
  history: "open3dcalc_history_v2",
  betaCustomers: "open3dcalc_beta_test_customers_v1",
  betaQuotes: "open3dcalc_beta_test_quotes_v1",
  betaHistory: "open3dcalc_beta_test_history_v1",
} as const;

const sampleCustomer = {
  id: "cust-1",
  name: "Grace Hopper",
  company: "Compiler Co",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  quoteCount: 1,
};

const sampleHistorySnapshot = {
  ...DEMO_HISTORY_SEEDS[0].snapshot,
  id: "hist-1",
};

const sampleHistory: HistoryEntry = {
  id: "hist-1",
  timestamp: 1_700_000_000_001,
  type: "fdm",
  name: sampleHistorySnapshot.productName,
  summary: sampleHistorySnapshot.summary,
  totalCost: sampleHistorySnapshot.results.totalCost,
  sellPrice: sampleHistorySnapshot.results.sellPrice,
  profit: sampleHistorySnapshot.results.profit,
  result: sampleHistorySnapshot.results,
  snapshot: sampleHistorySnapshot,
};

const sampleQuote = {
  id: "quote-1",
  number: 3,
  title: "Motor Mounts",
  customerId: sampleCustomer.id,
  customerSnapshot: { name: sampleCustomer.name, company: "Compiler Co" },
  items: [
    {
      historyEntryId: sampleHistory.id,
      name: "Mount A",
      quantity: 2,
      unitPrice: 10,
      totalPrice: 20,
      discountPercent: 0,
    },
  ],
  globalDiscountPercent: 0,
  subtotal: 20,
  discountAmount: 0,
  total: 20,
  status: "draft",
  validUntil: "",
  paymentTerms: "",
  deliveryEstimate: "",
  createdAt: 1_700_000_000_002,
  updatedAt: 1_700_000_000_002,
};

function makeEnvelope(
  field: string,
  rows: unknown[],
  version = 1,
  extra: Record<string, unknown> = {},
): string {
  return JSON.stringify({
    state: { [field]: rows, ...extra },
    version,
  });
}

function makeReader(
  values: Record<string, string | null>,
): (key: string) => string | null {
  return (key) => values[key] ?? null;
}

describe("webPiiDatabase (unit)", () => {
  afterEach(() => {
    resetLocalDataLifecycleForTests();
    vi.restoreAllMocks();
  });

  it("initializes empty legacy storage, reads persisted snapshot, and stays idempotent", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "test-db-empty",
      indexedDBFactory: idb.factory,
    });

    await db.initializeLegacy(makeReader({}));
    // Second init is a fast idempotent no-op
    await db.initializeLegacy(makeReader({}));

    const snapshot = await db.readPersistedSnapshot();
    expect(snapshot.customers.state.customers).toEqual([]);
    expect(snapshot.quotes.state.quotes).toEqual([]);
    expect(snapshot.quotes.state.nextNumber).toBe(1);
    expect(snapshot.history.state.entries).toEqual([]);

    await expect(db.readSnapshot(KEYS.customers)).resolves.toBeNull();
    db.close();
  });

  it("migrates populated legacy envelopes and array-shaped sources while preserving preferences", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "test-db-legacy",
      indexedDBFactory: idb.factory,
    });

    const customersRaw = makeEnvelope("customers", [sampleCustomer], 1, {
      searchQuery: "Grace",
    });
    const quotesRaw = makeEnvelope("quotes", [sampleQuote], 1, {
      nextNumber: 5,
      statusFilter: "draft",
      searchQuery: "Mount",
    });
    const historyRaw = makeEnvelope("entries", [sampleHistory], 2, {
      search: "Bracket",
      sortBy: "date",
      sortOrder: "desc",
      filterType: "all",
      dateFrom: null,
      dateTo: null,
    });

    await db.initializeLegacy(
      makeReader({
        [KEYS.customers]: customersRaw,
        [KEYS.quotes]: quotesRaw,
        [KEYS.history]: historyRaw,
      }),
    );

    const customers = await db.readPersisted("customers");
    expect(customers.state.customers).toEqual([sampleCustomer]);
    expect(customers.state.searchQuery).toBe("Grace");

    const quotes = await db.readPersisted("quotes");
    expect(quotes.state.quotes).toEqual([sampleQuote]);
    expect(quotes.state.nextNumber).toBe(5);

    const history = await db.readPersisted("history");
    expect(history.state.entries).toHaveLength(1);

    await expect(db.readSnapshot(KEYS.customers)).resolves.toBe(customersRaw);

    // Array-shaped legacy payload also works on fresh DB
    const dbArr = createWebPiiDatabase({
      databaseName: "test-db-array",
      indexedDBFactory: idb.factory,
    });
    await dbArr.initializeLegacy(
      makeReader({ [KEYS.customers]: JSON.stringify([sampleCustomer]) }),
    );
    await expect(dbArr.readPersisted("customers")).resolves.toMatchObject({
      state: { customers: [sampleCustomer] },
    });
  });

  it("rejects corrupt legacy sources, reader errors, and quote number overflows", async () => {
    const idb = createInMemoryIdb();

    const dbReadFail = createWebPiiDatabase({
      databaseName: "db-read-fail",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbReadFail.initializeLegacy(() => {
        throw new Error("storage blocked");
      }),
    ).rejects.toMatchObject({ code: "legacy_read_failed" });

    const dbBadJson = createWebPiiDatabase({
      databaseName: "db-bad-json",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbBadJson.initializeLegacy(makeReader({ [KEYS.customers]: "{bad" })),
    ).rejects.toMatchObject({ code: "legacy_corrupt" });

    const dbBadVersion = createWebPiiDatabase({
      databaseName: "db-bad-ver",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbBadVersion.initializeLegacy(
        makeReader({ [KEYS.customers]: makeEnvelope("customers", [], 99) }),
      ),
    ).rejects.toMatchObject({ code: "legacy_corrupt" });

    const dbBadShape = createWebPiiDatabase({
      databaseName: "db-bad-shape",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbBadShape.initializeLegacy(
        makeReader({ [KEYS.customers]: JSON.stringify({ state: {} }) }),
      ),
    ).rejects.toMatchObject({ code: "legacy_corrupt" });

    const dbOverflow = createWebPiiDatabase({
      databaseName: "db-overflow",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbOverflow.initializeLegacy(
        makeReader({
          [KEYS.quotes]: makeEnvelope("quotes", [], 1, {
            nextNumber: MAX_PERSISTED_QUOTE_NEXT_NUMBER + 1,
          }),
        }),
      ),
    ).rejects.toMatchObject({ code: "quote_number_overflow" });

    const dbBadRow = createWebPiiDatabase({
      databaseName: "db-bad-row",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbBadRow.initializeLegacy(
        makeReader({
          [KEYS.customers]: makeEnvelope("customers", [{ id: "", name: "A" }]),
        }),
      ),
    ).rejects.toMatchObject({ code: "destination_corrupt" });
  });

  it("handles IndexedDB open/transaction failures and beforeWrite aborts", async () => {
    const dbMissing = createWebPiiDatabase({
      indexedDBFactory: undefined as unknown as IDBFactory,
    });
    await expect(dbMissing.readPersisted("customers")).rejects.toMatchObject({
      code: "indexeddb_unavailable",
    });

    const idb = createInMemoryIdb();
    idb.failOpenMode = "throw";
    const dbOpenThrow = createWebPiiDatabase({
      databaseName: "db-open-throw",
      indexedDBFactory: idb.factory,
    });
    await expect(dbOpenThrow.readPersisted("customers")).rejects.toMatchObject({
      code: "open_failed",
    });

    idb.failOpenMode = "error";
    const dbOpenErr = createWebPiiDatabase({
      databaseName: "db-open-err",
      indexedDBFactory: idb.factory,
    });
    await expect(dbOpenErr.readPersisted("customers")).rejects.toMatchObject({
      code: "open_failed",
    });

    idb.failOpenMode = "blocked";
    const dbOpenBlocked = createWebPiiDatabase({
      databaseName: "db-open-blocked",
      indexedDBFactory: idb.factory,
    });
    await expect(
      dbOpenBlocked.readPersisted("customers"),
    ).rejects.toMatchObject({ code: "open_blocked" });

    idb.failOpenMode = undefined;
    idb.failTransaction = true;
    const dbTxFail = createWebPiiDatabase({
      databaseName: "db-tx-fail",
      indexedDBFactory: idb.factory,
    });
    await expect(dbTxFail.readPersisted("customers")).rejects.toMatchObject({
      code: "transaction_unavailable",
    });
    await expect(dbTxFail.isPiiDeletionLocked()).rejects.toMatchObject({
      code: "transaction_unavailable",
    });
    await expect(dbTxFail.isIndexedDbPiiDeletionLocked()).rejects.toMatchObject(
      { code: "transaction_unavailable" },
    );

    idb.failTransaction = false;
    let failPhase: WebPiiFailurePhase | null = "snapshot";
    const dbQuota = createWebPiiDatabase({
      databaseName: "db-quota",
      indexedDBFactory: idb.factory,
      beforeWrite: (phase) => {
        if (phase === failPhase) {
          throw new DOMException("Full", "QuotaExceededError");
        }
      },
    });
    await expect(
      dbQuota.initializeLegacy(makeReader({})),
    ).rejects.toMatchObject({ code: "quota_exceeded" });
    failPhase = null;
    await dbQuota.initializeLegacy(makeReader({}));
  });

  it("supports writePersisted, removePersisted, and validation guards", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "db-write-remove",
      indexedDBFactory: idb.factory,
    });
    await db.initializeLegacy(makeReader({}));

    await db.writePersisted("customers", {
      state: { customers: [sampleCustomer], searchQuery: "Hopper" },
      version: 1,
    });
    await db.writePersisted("quotes", {
      state: { quotes: [sampleQuote], nextNumber: 4, statusFilter: "draft" },
      version: 1,
    });
    await db.writePersisted("history", {
      state: { entries: [sampleHistory], search: "Mount" },
      version: 2,
    });

    await expect(db.readPersisted("customers")).resolves.toMatchObject({
      state: { customers: [sampleCustomer], searchQuery: "Hopper" },
    });
    await expect(db.readPersisted("quotes")).resolves.toMatchObject({
      state: { quotes: [sampleQuote], nextNumber: 4 },
    });

    await expect(
      db.writePersisted("customers", {
        state: { customers: "bad" },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "invalid_state" });

    await expect(
      db.writePersisted("quotes", {
        state: { quotes: [], nextNumber: 0 },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "quote_number_overflow" });

    await db.removePersisted("quotes");
    const afterRemove = await db.readPersisted("quotes");
    expect(afterRemove.state.quotes).toEqual([]);
    expect(afterRemove.state.nextNumber).toBe(4);
    expect(afterRemove.state.statusFilter).toBe("draft");
  });

  it("handles deletion locks, allowDeletionLock bootstrap, and corrupted locks", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "db-locks",
      indexedDBFactory: idb.factory,
    });
    await db.initializeLegacy(makeReader({}));

    await expect(db.isPiiDeletionLocked()).resolves.toBe(false);
    await expect(db.isIndexedDbPiiDeletionLocked()).resolves.toBe(false);

    // allowDeletionLock=true fails when no lock is active
    await expect(
      db.readPersistedSnapshot({ allowDeletionLock: true }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });

    await db.setPiiDeletionLock(true);
    await expect(db.isPiiDeletionLocked()).resolves.toBe(true);
    await expect(db.isIndexedDbPiiDeletionLocked()).resolves.toBe(true);
    await expect(db.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    await expect(
      db.readPersistedSnapshot({ allowDeletionLock: true }),
    ).resolves.toHaveProperty("customers");

    await db.setPiiDeletionLock(false);
    await expect(db.isPiiDeletionLocked()).resolves.toBe(false);

    // Withdrawal pending in-memory also blocks reads/writes
    setWithdrawalPending(true);
    await expect(db.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    await expect(
      db.writePersisted("customers", { state: { customers: [] }, version: 1 }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });
    await expect(db.removePersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    resetLocalDataLifecycleForTests();

    // Corrupt lock row triggers deletion_lock_unreadable
    idb.putRaw("db-locks", "metadata", {
      key: "pii-deletion-lock",
      active: "yes",
    });
    await expect(db.isPiiDeletionLocked()).rejects.toMatchObject({
      code: "deletion_lock_unreadable",
    });
    await expect(db.isIndexedDbPiiDeletionLocked()).rejects.toMatchObject({
      code: "deletion_lock_unreadable",
    });
  });

  it("inspects and imports beta data, handles duplicates, rejections, source changes, and overflows", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "db-beta",
      indexedDBFactory: idb.factory,
    });
    await db.initializeLegacy(makeReader({}));

    const betaValues = {
      [KEYS.betaCustomers]: makeEnvelope("customers", [sampleCustomer]),
      [KEYS.betaQuotes]: makeEnvelope("quotes", [sampleQuote], 1, {
        nextNumber: 5,
      }),
      [KEYS.betaHistory]: makeEnvelope("entries", [sampleHistory]),
    };

    const preview = await db.inspectBeta(makeReader(betaValues));
    expect(preview.total).toBe(3);
    expect(preview.hasAny).toBe(true);

    const outcome = await db.importBeta(makeReader(betaValues));
    expect(outcome.outcome).toBe("committed");
    expect(outcome.imported).toBe(3);
    expect(outcome.nothingWritten).toBe(false);

    // Re-importing exact same beta snapshot is a noop
    const secondOutcome = await db.importBeta(makeReader(betaValues));
    expect(secondOutcome.outcome).toBe("noop");
    expect(secondOutcome.nothingWritten).toBe(true);

    // Changing beta snapshot after previous import aborts with source_changed
    const changedValues = {
      ...betaValues,
      [KEYS.betaCustomers]: makeEnvelope("customers", [
        sampleCustomer,
        { ...sampleCustomer, id: "cust-2", name: "Ada" },
      ]),
    };
    const changedOutcome = await db.importBeta(makeReader(changedValues));
    expect(changedOutcome.outcome).toBe("aborted");
    expect(changedOutcome.reason).toBe("source_changed");

    // Corrupt/invalid beta entries abort with invalid_source & categories
    const dbReject = createWebPiiDatabase({
      databaseName: "db-beta-reject",
      indexedDBFactory: idb.factory,
    });
    await dbReject.initializeLegacy(makeReader({}));
    const badBeta = {
      [KEYS.betaCustomers]: "{corrupt",
      [KEYS.betaQuotes]: makeEnvelope("quotes", [
        { ...sampleQuote, id: "q-a", number: 2 },
        { ...sampleQuote, id: "q-b", number: 2 },
        { ...sampleQuote, id: "q-b", number: 3 },
        { invalid: true },
      ]),
    };
    const badPreview = await dbReject.inspectBeta(makeReader(badBeta));
    expect(badPreview.categories.corrupt_envelope).toBe(1);
    expect(badPreview.categories.duplicate_quote_number).toBe(1);
    expect(badPreview.categories.duplicate_source_id).toBe(1);
    expect(badPreview.categories.invalid_record).toBe(1);

    const badOutcome = await dbReject.importBeta(makeReader(badBeta));
    expect(badOutcome.outcome).toBe("aborted");
    expect(badOutcome.reason).toBe("invalid_source");

    // Deletion lock blocks inspectBeta & importBeta
    await dbReject.setPiiDeletionLock(true);
    await expect(
      dbReject.inspectBeta(makeReader(betaValues)),
    ).resolves.toMatchObject({ blockedReason: "deletion_lock_active" });
    await expect(
      dbReject.importBeta(makeReader(betaValues)),
    ).resolves.toMatchObject({
      outcome: "aborted",
      reason: "deletion_lock_active",
    });
  });

  it("handles erasure locks, inventory inspection, clearing, and verification", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "db-erasure",
      indexedDBFactory: idb.factory,
    });
    await db.initializeLegacy(
      makeReader({
        [KEYS.customers]: makeEnvelope("customers", [sampleCustomer], 1, {
          searchQuery: "Grace",
        }),
        [KEYS.quotes]: makeEnvelope("quotes", [sampleQuote], 1, {
          searchQuery: "Mount",
          statusFilter: "approved",
          nextNumber: 7,
        }),
        [KEYS.history]: makeEnvelope("entries", [sampleHistory], 2, {
          search: "Mount",
          sortBy: "price",
          sortOrder: "asc",
          filterType: "fdm",
          dateFrom: 100,
          dateTo: 200,
        }),
      }),
    );

    const reqId = "req-12345678";
    await expect(db.setPiiErasureLock(true, "bad")).rejects.toMatchObject({
      code: "erasure_request_invalid",
    });

    await db.setPiiErasureLock(true, reqId);
    await expect(db.isPiiErasurePending()).resolves.toBe(true);
    await expect(db.setPiiDeletionLock(false)).rejects.toMatchObject({
      code: "erasure_pending",
    });
    await expect(
      db.setPiiErasureLock(true, "other-req-1234"),
    ).rejects.toMatchObject({ code: "erasure_operation_conflict" });
    await expect(
      db.readPersistedSnapshot({ allowDeletionLock: true }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });

    // Cannot clear erasure lock before verifyPiiErased passes
    await expect(db.setPiiErasureLock(false, reqId)).rejects.toMatchObject({
      code: "erasure_rescan_failed",
    });
    await expect(db.verifyPiiErased()).resolves.toBe(false);

    await db.inspectPiiErasureInventory();
    await db.clearPiiForErasure();
    await expect(db.verifyPiiErased()).resolves.toBe(true);

    await expect(
      db.setPiiErasureLock(false, "other-req-1234"),
    ).rejects.toMatchObject({ code: "erasure_operation_conflict" });
    await db.setPiiErasureLock(false, reqId);
    await expect(db.isPiiErasurePending()).resolves.toBe(false);

    const after = await db.readPersistedSnapshot();
    expect(after.customers.state).toEqual({ customers: [], searchQuery: "" });
    expect(after.quotes.state).toEqual({
      quotes: [],
      searchQuery: "",
      statusFilter: "approved",
      nextNumber: 1,
    });
    expect(after.history.state).toEqual({
      entries: [],
      search: "",
      sortBy: "price",
      sortOrder: "asc",
      filterType: "fdm",
      dateFrom: 100,
      dateTo: 200,
    });

    // Unmapped metadata/snapshot/store detection
    idb.putRaw("db-erasure", "metadata", { key: "unexpected-key", v: 1 });
    await expect(db.inspectPiiErasureInventory()).rejects.toMatchObject({
      code: "unmapped_erasure_target",
    });
    idb.deleteRaw("db-erasure", "metadata", "unexpected-key");

    idb.addExtraStore("db-erasure", "rogue_store");
    await expect(db.inspectPiiErasureInventory()).rejects.toMatchObject({
      code: "unmapped_current_idb_store",
    });
  });

  it("tracks waitForIdle across concurrent operations", async () => {
    const idb = createInMemoryIdb();
    const db = createWebPiiDatabase({
      databaseName: "db-idle",
      indexedDBFactory: idb.factory,
    });
    await db.waitForIdle();
    const pendingInit = db.initializeLegacy(makeReader({}));
    const idlePromise = db.waitForIdle();
    await Promise.all([pendingInit, idlePromise]);
  });
});
