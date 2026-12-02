import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createWebPiiDatabase,
  type WebPiiFailurePhase,
  webPiiDatabase,
} from "../webPiiDatabase";
import { DEMO_HISTORY_SEEDS } from "../demoDataset";
import type { HistoryEntry } from "@/shared/types";
import { createWebPiiPersistStorage } from "../webPiiPersistence";
import {
  clearWebPiiHydrationSnapshot,
  prepareWebPiiHydrationSnapshot,
} from "../webPiiPersistence";
import {
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
  WEB_PII_WITHDRAWAL_CHANNEL,
  WEB_PII_WITHDRAWAL_STORAGE_SIGNAL,
} from "../localDataLifecycle";
import { initWebPiiPersistence } from "../webPiiStartup";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { withoutWebPiiPersistence } from "../webPiiPersistence";

const legacyKeys = {
  customers: "open3dcalc_customers_v1",
  quotes: "open3dcalc_quotes_v1",
  history: "open3dcalc_history_v2",
  betaCustomers: "open3dcalc_beta_test_customers_v1",
  betaQuotes: "open3dcalc_beta_test_quotes_v1",
  betaHistory: "open3dcalc_beta_test_history_v1",
} as const;

const customer = {
  id: "customer-fixture-1",
  name: "Synthetic Customer",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  quoteCount: 0,
};

const historySnapshot = {
  ...DEMO_HISTORY_SEEDS[0].snapshot,
  id: "history-fixture-1",
};

const history: HistoryEntry = {
  id: "history-fixture-1",
  timestamp: 1_700_000_000_001,
  type: "fdm",
  name: historySnapshot.productName,
  summary: historySnapshot.summary,
  totalCost: historySnapshot.results.totalCost,
  sellPrice: historySnapshot.results.sellPrice,
  profit: historySnapshot.results.profit,
  result: historySnapshot.results,
  snapshot: historySnapshot,
};

function historyWithId(id: string): HistoryEntry {
  return {
    ...history,
    id,
    snapshot: history.snapshot ? { ...history.snapshot, id } : null,
  };
}

const quote = {
  id: "quote-fixture-1",
  number: 1,
  title: "Synthetic Quote",
  customerId: customer.id,
  customerSnapshot: { name: customer.name },
  items: [
    {
      historyEntryId: history.id,
      name: "Synthetic Item",
      quantity: 1,
      unitPrice: 15,
      totalPrice: 15,
      discountPercent: 0,
    },
  ],
  globalDiscountPercent: 0,
  subtotal: 15,
  discountAmount: 0,
  total: 15,
  status: "draft",
  validUntil: "",
  paymentTerms: "",
  deliveryEstimate: "",
  createdAt: 1_700_000_000_002,
  updatedAt: 1_700_000_000_002,
};

function envelope(field: string, values: unknown[], version = 1): string {
  return JSON.stringify({ state: { [field]: values }, version });
}

function reader(
  values: Record<string, string | null>,
): (key: string) => string | null {
  return (key) => values[key] ?? null;
}

const databases: Array<{
  readonly name: string;
  readonly database: TestDatabase;
}> = [];

type TestDatabase = ReturnType<typeof createWebPiiDatabase> & {
  armFailure: () => void;
  name: string;
};

function makeDatabase(
  failAt?: WebPiiFailurePhase,
  failQuota = false,
  armAfterMigration = false,
): TestDatabase {
  const name = `open3dcalc-fixture-${crypto.randomUUID()}`;
  let armed = !armAfterMigration;
  const database = createWebPiiDatabase({
    databaseName: name,
    beforeWrite: failAt
      ? (phase) => {
          if (armed && phase === failAt) {
            throw failQuota
              ? new DOMException("Fixture failure", "QuotaExceededError")
              : new Error("Fixture failure");
          }
        }
      : undefined,
  });
  const testDatabase = Object.assign(database, {
    armFailure: () => {
      armed = true;
    },
    name,
  });
  databases.push({ name, database: testDatabase });
  return testDatabase;
}

async function makeDatabaseWithUniqueCustomerName(): Promise<TestDatabase> {
  const name = `open3dcalc-fixture-${crypto.randomUUID()}`;
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      const customers = db.createObjectStore("customers", { keyPath: "id" });
      customers.createIndex("unique-name", "name", { unique: true });
      db.createObjectStore("quotes", { keyPath: "id" });
      db.createObjectStore("history", { keyPath: "id" });
      db.createObjectStore("metadata", { keyPath: "key" });
      db.createObjectStore("snapshots", { keyPath: "key" });
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
  const database = createWebPiiDatabase({ databaseName: name });
  const testDatabase = Object.assign(database, {
    armFailure: () => undefined,
    name,
  });
  databases.push({ name, database: testDatabase });
  return testDatabase;
}

afterEach(async () => {
  resetLocalDataLifecycleForTests();
  clearWebPiiHydrationSnapshot();
  useCustomerStore.setState({ customers: [], searchQuery: "" });
  useQuoteStore.setState({
    quotes: [],
    nextNumber: 1,
    searchQuery: "",
    statusFilter: "all",
  });
  useHistoryStore.setState({
    entries: [],
    search: "",
    sortBy: "date",
    sortOrder: "desc",
    filterType: "all",
    dateFrom: null,
    dateTo: null,
  });
  vi.restoreAllMocks();
  const active = databases.splice(0);
  active.forEach(({ database }) => database.close());
  await Promise.all(
    active.map(
      ({ name }) =>
        new Promise<void>((resolve) => {
          const request = indexedDB.deleteDatabase(name);
          request.onsuccess = () => resolve();
          request.onerror = () => resolve();
          request.onblocked = () => resolve();
        }),
    ),
  );
});

async function putFixtureRow(
  databaseName: string,
  storeName: "customers" | "quotes" | "history" | "metadata" | "snapshots",
  record: Record<string, unknown>,
): Promise<void> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(record);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

async function deleteFixtureRow(
  databaseName: string,
  storeName: "metadata" | "snapshots",
  key: string,
): Promise<void> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

async function readFixtureRows(
  databaseName: string,
  storeName: "customers" | "quotes" | "history" | "metadata" | "snapshots",
): Promise<Array<Record<string, unknown>>> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const rows = await new Promise<Array<Record<string, unknown>>>(
    (resolve, reject) => {
      const transaction = database.transaction(storeName, "readonly");
      const request = transaction.objectStore(storeName).getAll();
      request.onsuccess = () =>
        resolve(request.result as Array<Record<string, unknown>>);
      request.onerror = () => reject(request.error);
    },
  );
  database.close();
  return rows;
}

describe("Web PII IndexedDB migration", () => {
  it("rejects a quote snapshot with a customer name invalid by domain rules", async () => {
    const database = makeDatabase();

    await expect(
      database.initializeLegacy(
        reader({
          [legacyKeys.quotes]: envelope("quotes", [
            { ...quote, customerSnapshot: { name: "A" } },
          ]),
        }),
      ),
    ).rejects.toMatchObject({ code: "destination_corrupt" });
  });

  it("accepts an optional quote exportedAt only as a safe nonnegative integer", async () => {
    const database = makeDatabase();
    const quoteWithExportTimestamp = { ...quote, exportedAt: 0 };

    await database.initializeLegacy(
      reader({
        [legacyKeys.quotes]: envelope("quotes", [quoteWithExportTimestamp]),
      }),
    );

    await expect(database.readPersisted("quotes")).resolves.toMatchObject({
      state: { quotes: [quoteWithExportTimestamp] },
    });
  });

  it.each([null, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an invalid quote exportedAt value (%s)",
    async (exportedAt) => {
      const database = makeDatabase();

      await expect(
        database.initializeLegacy(
          reader({
            [legacyKeys.quotes]: envelope("quotes", [{ ...quote, exportedAt }]),
          }),
        ),
      ).rejects.toMatchObject({ code: "destination_corrupt" });
    },
  );

  it.each(["totalCost", "sellPrice"] as const)(
    "rejects a negative nested calculation result %s in the Web validator",
    async (field) => {
      const database = makeDatabase();
      const invalidHistory: HistoryEntry = {
        ...history,
        result: { ...history.result, [field]: -0.01 },
      };

      await expect(
        database.initializeLegacy(
          reader({
            [legacyKeys.history]: envelope("entries", [invalidHistory], 2),
          }),
        ),
      ).rejects.toMatchObject({ code: "destination_corrupt" });
    },
  );

  it.each(["totalCost", "sellPrice"] as const)(
    "rejects a negative required top-level history amount %s in the Web validator",
    async (field) => {
      const database = makeDatabase();
      const invalidHistory: HistoryEntry = {
        ...history,
        [field]: -0.01,
      };

      await expect(
        database.initializeLegacy(
          reader({
            [legacyKeys.history]: envelope("entries", [invalidHistory], 2),
          }),
        ),
      ).rejects.toMatchObject({ code: "destination_corrupt" });
    },
  );

  it("migrates all legacy stores atomically and snapshots exact localStorage bytes", async () => {
    const database = makeDatabase();
    const originals = {
      [legacyKeys.customers]: envelope("customers", [customer]),
      [legacyKeys.quotes]: JSON.stringify({
        state: { quotes: [quote], nextNumber: 9 },
        version: 1,
      }),
      [legacyKeys.history]: envelope("entries", [history], 2),
    };

    await database.initializeLegacy(reader(originals));

    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [customer] },
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [quote], nextNumber: 9 },
    });
    expect(await database.readPersisted("history")).toMatchObject({
      state: { entries: [history] },
    });
    expect(await database.readSnapshot(legacyKeys.history)).toBe(
      originals[legacyKeys.history],
    );
    expect(await database.readSnapshot(legacyKeys.customers)).toBe(
      originals[legacyKeys.customers],
    );
    expect(await database.readSnapshot(legacyKeys.quotes)).toBe(
      originals[legacyKeys.quotes],
    );
    expect(Object.values(originals)).toHaveLength(3);
  });

  it("does not access localStorage when the complete IndexedDB migration is valid", async () => {
    const database = makeDatabase();
    const original = envelope("customers", [customer]);
    await database.initializeLegacy(
      reader({ [legacyKeys.customers]: original }),
    );
    const localStorageGetter = vi
      .spyOn(window, "localStorage", "get")
      .mockImplementation(() => {
        throw new DOMException("Storage is unavailable", "SecurityError");
      });

    await initWebPiiPersistence(database);

    expect(localStorageGetter).not.toHaveBeenCalled();
    expect(useCustomerStore.getState().customers).toEqual([customer]);
    await expect(database.readPersistedSnapshot()).resolves.toMatchObject({
      customers: { state: { customers: [customer] } },
    });
    await expect(database.readSnapshot(legacyKeys.customers)).resolves.toBe(
      original,
    );
  });

  it.each(["missing", "incomplete"] as const)(
    "fails closed without reading localStorage when the migration marker is %s and preserves snapshots",
    async (markerState) => {
      const database = makeDatabase();
      const original = envelope("customers", [customer]);
      await database.initializeLegacy(
        reader({ [legacyKeys.customers]: original }),
      );
      const originalMarker = (
        await readFixtureRows(database.name, "metadata")
      ).find((row) => row.key === "legacy-localstorage-migration");
      const originalSnapshots = await readFixtureRows(
        database.name,
        "snapshots",
      );
      expect(originalMarker).toBeDefined();

      if (markerState === "missing") {
        await deleteFixtureRow(
          database.name,
          "metadata",
          "legacy-localstorage-migration",
        );
      } else {
        await putFixtureRow(database.name, "metadata", {
          ...originalMarker,
          complete: false,
        });
      }

      const localStorageGetter = vi
        .spyOn(window, "localStorage", "get")
        .mockImplementation(() => {
          throw new DOMException("Storage is unavailable", "SecurityError");
        });

      await expect(initWebPiiPersistence(database)).rejects.toMatchObject({
        code: "destination_corrupt",
      });

      expect(localStorageGetter).not.toHaveBeenCalled();
      expect(await readFixtureRows(database.name, "snapshots")).toEqual(
        originalSnapshots,
      );

      await putFixtureRow(database.name, "metadata", originalMarker!);
      await expect(database.readPersistedSnapshot()).resolves.toMatchObject({
        customers: { state: { customers: [customer] } },
      });
      await expect(database.readSnapshot(legacyKeys.customers)).resolves.toBe(
        original,
      );
    },
  );

  it("requires a complete, compatible legacy snapshot marker", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await putFixtureRow(database.name, "metadata", {
      key: "legacy-localstorage-migration",
      version: 1,
      complete: false,
    });

    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "destination_corrupt",
    });
  });

  it("rejects an unsupported legacy snapshot marker version", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await putFixtureRow(database.name, "metadata", {
      key: "legacy-localstorage-migration",
      version: 999,
      complete: true,
      sourceKeys: [legacyKeys.customers, legacyKeys.quotes, legacyKeys.history],
    });

    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "destination_corrupt",
    });
  });

  it("fails closed when a declared legacy snapshot row is missing", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await deleteFixtureRow(database.name, "snapshots", legacyKeys.customers);

    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "destination_corrupt",
    });
    await expect(
      database.readSnapshot(legacyKeys.customers),
    ).rejects.toMatchObject({ code: "destination_corrupt" });
  });

  it("records an explicit null snapshot for each legacy key that was absent", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));

    await expect(
      database.readSnapshot(legacyKeys.customers),
    ).resolves.toBeNull();
    await expect(database.readSnapshot(legacyKeys.quotes)).resolves.toBeNull();
    await expect(database.readSnapshot(legacyKeys.history)).resolves.toBeNull();
    const snapshots = await readFixtureRows(database.name, "snapshots");
    expect(snapshots).toHaveLength(3);
    expect(
      snapshots.every(
        (snapshot) =>
          snapshot.raw === null &&
          typeof snapshot.integrity === "string" &&
          /^sha256:[0-9a-f]{64}$/.test(snapshot.integrity),
      ),
    ).toBe(true);
  });

  it("fails closed when a legacy snapshot row is corrupted", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await putFixtureRow(database.name, "snapshots", {
      key: legacyKeys.customers,
      version: 99,
      raw: null,
    });

    await expect(
      database.readSnapshot(legacyKeys.customers),
    ).rejects.toMatchObject({ code: "destination_corrupt" });
  });

  it("rejects a legacy snapshot whose stored string no longer matches its integrity metadata", async () => {
    const database = makeDatabase();
    const original = envelope("customers", [customer]);
    await database.initializeLegacy(
      reader({ [legacyKeys.customers]: original }),
    );
    const saved = (await readFixtureRows(database.name, "snapshots")).find(
      (row) => row.key === legacyKeys.customers,
    );
    expect(saved).toBeDefined();
    await putFixtureRow(database.name, "snapshots", {
      ...saved,
      raw: `${original} altered`,
    });

    await expect(
      database.readSnapshot(legacyKeys.customers),
    ).rejects.toMatchObject({
      code: "destination_corrupt",
    });
    await expect(database.readPersistedSnapshot()).rejects.toMatchObject({
      code: "destination_corrupt",
    });
  });

  it("rejects changing a present snapshot to explicit null before initialization disclosure", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(
      reader({ [legacyKeys.customers]: envelope("customers", [customer]) }),
    );
    const saved = (await readFixtureRows(database.name, "snapshots")).find(
      (row) => row.key === legacyKeys.customers,
    );
    expect(saved).toBeDefined();
    await putFixtureRow(database.name, "snapshots", { ...saved, raw: null });

    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "destination_corrupt",
    });
  });

  it("fails closed when a snapshot is missing its integrity metadata", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const saved = (await readFixtureRows(database.name, "snapshots")).find(
      (row) => row.key === legacyKeys.customers,
    );
    expect(saved).toBeDefined();
    const withoutIntegrity = { ...saved! };
    delete withoutIntegrity.integrity;
    await putFixtureRow(database.name, "snapshots", withoutIntegrity);

    await expect(
      database.readSnapshot(legacyKeys.customers),
    ).rejects.toMatchObject({
      code: "destination_corrupt",
    });
  });

  it("keeps a valid absent Beta snapshot distinct from a corrupt stored snapshot", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));

    await expect(
      database.readSnapshot(legacyKeys.betaCustomers),
    ).resolves.toBeNull();
    expect(
      (await readFixtureRows(database.name, "snapshots")).some(
        (row) => row.key === legacyKeys.betaCustomers,
      ),
    ).toBe(false);
  });

  it("rejects a legacy source whose quote counter cannot be advanced safely", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const betaValues = {
      [legacyKeys.betaCustomers]: envelope("customers", [customer]),
      [legacyKeys.betaQuotes]: JSON.stringify({
        state: {
          quotes: [{ ...quote, number: Number.MAX_SAFE_INTEGER - 1 }],
          nextNumber: Number.MAX_SAFE_INTEGER,
        },
        version: 1,
      }),
      [legacyKeys.betaHistory]: envelope("entries", [history]),
    };

    const outcome = await database.importBeta(reader(betaValues));

    expect(outcome).toMatchObject({
      outcome: "aborted",
      reason: "quote_number_overflow",
      nothingWritten: true,
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [], nextNumber: 1 },
    });
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [] },
    });
  });

  it("rejects an unpersistable quote counter in the legacy migration", async () => {
    const database = makeDatabase();
    const legacyQuotes = JSON.stringify({
      state: { quotes: [], nextNumber: Number.MAX_SAFE_INTEGER },
      version: 1,
    });

    await expect(
      database.initializeLegacy(reader({ [legacyKeys.quotes]: legacyQuotes })),
    ).rejects.toMatchObject({ code: "quote_number_overflow" });
    await expect(database.readPersisted("quotes")).rejects.toBeDefined();
  });

  it("rejects an unpersistable counter without replacing the hydrated quote state", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));

    await expect(
      database.writePersisted("quotes", {
        state: { quotes: [], nextNumber: Number.MAX_SAFE_INTEGER },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "quote_number_overflow" });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [], nextNumber: 1 },
    });
  });

  it("does not overwrite the original snapshot or re-import later legacy changes", async () => {
    const database = makeDatabase();
    const original = envelope("customers", [customer]);
    await database.initializeLegacy(
      reader({ [legacyKeys.customers]: original }),
    );
    await database.initializeLegacy(
      reader({
        [legacyKeys.customers]: envelope("customers", [
          { ...customer, name: "Changed later" },
        ]),
      }),
    );

    expect(await database.readSnapshot(legacyKeys.customers)).toBe(original);
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [customer] },
    });
  });

  it.each(["customers", "quotes", "history", "snapshot", "marker"] as const)(
    "aborts the complete migration when the %s write phase fails",
    async (phase) => {
      const database = makeDatabase(phase);
      const originals = {
        [legacyKeys.customers]: envelope("customers", [customer]),
        [legacyKeys.quotes]: JSON.stringify({
          state: { quotes: [quote], nextNumber: 2 },
          version: 1,
        }),
        [legacyKeys.history]: envelope("entries", [history], 2),
      };

      await expect(
        database.initializeLegacy(reader(originals)),
      ).rejects.toMatchObject({ code: "transaction_aborted" });
      await expect(database.readPersisted("customers")).rejects.toBeDefined();
      await expect(database.readPersisted("quotes")).rejects.toBeDefined();
      await expect(database.readPersisted("history")).rejects.toBeDefined();
      await expect(
        database.readSnapshot(legacyKeys.customers),
      ).rejects.toBeDefined();
      await expect(
        database.readSnapshot(legacyKeys.quotes),
      ).rejects.toBeDefined();
      await expect(
        database.readSnapshot(legacyKeys.history),
      ).rejects.toBeDefined();
    },
  );

  it("imports Beta rows only as one all-or-nothing transaction and is idempotent", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "beta-customer-1" },
      ]),
      [legacyKeys.betaQuotes]: JSON.stringify({
        state: {
          quotes: [
            {
              ...quote,
              id: "beta-quote-1",
              customerId: "beta-customer-1",
              items: [{ ...quote.items[0], historyEntryId: "beta-history-1" }],
              number: 2,
            },
          ],
          nextNumber: 3,
        },
        version: 1,
      }),
      [legacyKeys.betaHistory]: envelope(
        "entries",
        [historyWithId("beta-history-1")],
        1,
      ),
    };

    const first = await database.importBeta(reader(source));
    const second = await database.importBeta(reader(source));

    expect(first).toMatchObject({
      outcome: "committed",
      imported: 3,
      perType: { customers: 1, quotes: 1, history: 1 },
    });
    expect(second).toMatchObject({ outcome: "noop", imported: 0 });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { nextNumber: 3 },
    });
    expect(await database.readSnapshot(legacyKeys.betaQuotes)).toBe(
      source[legacyKeys.betaQuotes],
    );
    expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBe(
      source[legacyKeys.betaCustomers],
    );
    expect(await database.readSnapshot(legacyKeys.betaHistory)).toBe(
      source[legacyKeys.betaHistory],
    );
  });

  it("does not let a source quote duplicate by ID advance the merged counter", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(
      reader({
        [legacyKeys.customers]: envelope("customers", [customer]),
        [legacyKeys.quotes]: JSON.stringify({
          state: { quotes: [quote], nextNumber: 2 },
          version: 1,
        }),
        [legacyKeys.history]: envelope("entries", [history], 2),
      }),
    );
    const sourceQuote = { ...quote, id: "quote-fixture-2", number: 2 };
    const sourceQuotes = JSON.stringify({
      state: {
        quotes: [{ ...quote, number: 50 }, sourceQuote],
        nextNumber: 2,
      },
      version: 1,
    });

    const outcome = await database.importBeta(
      reader({ [legacyKeys.betaQuotes]: sourceQuotes }),
    );

    expect(outcome).toMatchObject({ outcome: "committed", imported: 1 });
    await expect(database.readPersisted("quotes")).resolves.toMatchObject({
      state: { quotes: [quote, sourceQuote], nextNumber: 3 },
    });
    await expect(database.readSnapshot(legacyKeys.betaQuotes)).resolves.toBe(
      sourceQuotes,
    );
  });

  it.each([
    ["result", { ...history, result: {} }],
    ["snapshot", { ...history, snapshot: {} }],
    ["snapshot type", { ...history, type: "resin" }],
    [
      "nested snapshot timestamp",
      {
        ...history,
        snapshot: {
          ...history.snapshot!,
          timestamp: Number.MAX_SAFE_INTEGER + 1,
        },
      },
    ],
  ] as const)(
    "rejects malformed history %s during preview and writes none of the batch",
    async (_field, malformedHistory) => {
      const database = makeDatabase();
      await database.initializeLegacy(reader({}));
      const source = {
        [legacyKeys.betaCustomers]: envelope("customers", [customer]),
        [legacyKeys.betaHistory]: envelope("entries", [malformedHistory], 1),
      };

      const preview = await database.inspectBeta(reader(source));
      expect(preview).toMatchObject({
        total: 1,
        rejected: 1,
        hasAny: true,
        categories: { invalid_record: 1 },
      });
      expect(
        preview.sources.find(
          (sourceReport) => sourceReport.type === "customers",
        ),
      ).toMatchObject({ records: 1, rejected: 0 });
      expect(
        preview.sources.find((sourceReport) => sourceReport.type === "history"),
      ).toMatchObject({ records: 0, rejected: 1 });
      expect(JSON.stringify(preview)).not.toContain("Synthetic");
      expect(JSON.stringify(preview)).not.toContain("history-fixture-1");
      expect(JSON.stringify(preview)).not.toContain(history.name);
      const storeNames = [
        "customers",
        "quotes",
        "history",
        "metadata",
        "snapshots",
      ] as const;
      const beforeImport = await Promise.all(
        storeNames.map((storeName) =>
          readFixtureRows(database.name, storeName),
        ),
      );

      const outcome = await database.importBeta(reader(source));

      expect(outcome).toMatchObject({
        outcome: "aborted",
        reason: "invalid_source",
        imported: 0,
        rejected: 1,
        rejectedPerType: { history: 1 },
        categories: { invalid_record: 1 },
        nothingWritten: true,
      });
      const afterImport = await Promise.all(
        storeNames.map((storeName) =>
          readFixtureRows(database.name, storeName),
        ),
      );
      expect(afterImport).toEqual(beforeImport);
      expect(JSON.stringify(outcome)).not.toContain("Synthetic");
      expect(JSON.stringify(outcome)).not.toContain("history-fixture-1");
      expect(JSON.stringify(outcome)).not.toContain(history.name);
    },
  );

  it.each([
    {
      label: "one-character customer name",
      sourceKey: legacyKeys.betaCustomers,
      field: "customers",
      records: [{ ...customer, id: "beta-short-name", name: "A" }],
    },
    {
      label: "whitespace-only quote item name",
      sourceKey: legacyKeys.betaQuotes,
      field: "quotes",
      records: [
        {
          ...quote,
          id: "beta-empty-item-name",
          items: [{ ...quote.items[0], name: " \t\n " }],
        },
      ],
    },
  ])(
    "rejects $label without writing any part of the import",
    async ({ sourceKey, field, records }) => {
      const database = makeDatabase();
      await database.initializeLegacy(reader({}));
      const source: Record<string, string | null> = {
        [sourceKey]: envelope(field, records),
      };
      if (sourceKey === legacyKeys.betaQuotes) {
        source[legacyKeys.betaCustomers] = envelope("customers", [customer]);
        source[legacyKeys.betaHistory] = envelope("entries", [history], 1);
      }
      const storeNames = [
        "customers",
        "quotes",
        "history",
        "metadata",
        "snapshots",
      ] as const;
      const before = await Promise.all(
        storeNames.map((storeName) =>
          readFixtureRows(database.name, storeName),
        ),
      );

      const preview = await database.inspectBeta(reader(source));
      const outcome = await database.importBeta(reader(source));

      expect(preview).toMatchObject({
        rejected: 1,
        categories: { invalid_record: 1 },
      });
      expect(outcome).toMatchObject({
        outcome: "aborted",
        reason: "invalid_source",
        imported: 0,
        rejected: 1,
        nothingWritten: true,
      });
      expect(JSON.stringify(preview)).not.toContain("beta-short-name");
      expect(JSON.stringify(preview)).not.toContain("beta-empty-item-name");
      expect(JSON.stringify(outcome)).not.toContain("beta-short-name");
      expect(JSON.stringify(outcome)).not.toContain("beta-empty-item-name");
      const after = await Promise.all(
        storeNames.map((storeName) =>
          readFixtureRows(database.name, storeName),
        ),
      );
      expect(after).toEqual(before);
    },
  );

  it("does not report committed when an asynchronous queued write constraint aborts the batch", async () => {
    const database = await makeDatabaseWithUniqueCustomerName();
    await database.initializeLegacy(reader({}));
    const before = {
      customers: await readFixtureRows(database.name, "customers"),
      quotes: await readFixtureRows(database.name, "quotes"),
      history: await readFixtureRows(database.name, "history"),
      snapshots: await readFixtureRows(database.name, "snapshots"),
      metadata: await readFixtureRows(database.name, "metadata"),
    };
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "constraint-customer-a", name: "Same Fixture" },
        { ...customer, id: "constraint-customer-b", name: "Same Fixture" },
      ]),
      [legacyKeys.betaHistory]: envelope("entries", [
        historyWithId("constraint-history"),
      ]),
    };

    const outcome = await database.importBeta(reader(source));

    expect(outcome).toMatchObject({
      outcome: "aborted",
      reason: "transaction_aborted",
      imported: 0,
      nothingWritten: true,
    });
    await expect(database.readPersisted("customers")).resolves.toMatchObject({
      state: { customers: [] },
    });
    await expect(database.readPersisted("history")).resolves.toMatchObject({
      state: { entries: [] },
    });
    expect(await readFixtureRows(database.name, "customers")).toEqual(
      before.customers,
    );
    expect(await readFixtureRows(database.name, "quotes")).toEqual(
      before.quotes,
    );
    expect(await readFixtureRows(database.name, "history")).toEqual(
      before.history,
    );
    expect(await readFixtureRows(database.name, "snapshots")).toEqual(
      before.snapshots,
    );
    expect(await readFixtureRows(database.name, "metadata")).toEqual(
      before.metadata,
    );
  });

  it("reads customers, quotes, and history from one transaction snapshot", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "snapshot-customer" },
      ]),
      [legacyKeys.betaQuotes]: JSON.stringify({
        state: {
          quotes: [
            {
              ...quote,
              id: "snapshot-quote",
              customerId: "snapshot-customer",
              items: [
                { ...quote.items[0], historyEntryId: "snapshot-history" },
              ],
              number: 2,
            },
          ],
          nextNumber: 3,
        },
        version: 1,
      }),
      [legacyKeys.betaHistory]: envelope("entries", [
        historyWithId("snapshot-history"),
      ]),
    };

    const [importResult, snapshot] = await Promise.all([
      database.importBeta(reader(source)),
      database.readPersistedSnapshot(),
    ]);

    expect(importResult.outcome).toBe("committed");
    const customerRows = snapshot.customers.state.customers;
    const quoteRows = snapshot.quotes.state.quotes;
    const historyRows = snapshot.history.state.entries;
    const sizes = [
      Array.isArray(customerRows) ? customerRows.length : -1,
      Array.isArray(quoteRows) ? quoteRows.length : -1,
      Array.isArray(historyRows) ? historyRows.length : -1,
    ];
    expect(
      sizes.every((count) => count === 0) ||
        sizes.every((count) => count === 1),
    ).toBe(true);
  });

  it("aborts all writes when even one Beta record is invalid", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "beta-customer-1" },
      ]),
      [legacyKeys.betaQuotes]: envelope("quotes", [
        {
          ...quote,
          id: "bad-quote",
          customerId: "missing-customer",
          title: "",
        },
      ]),
      [legacyKeys.betaHistory]: envelope("entries", [
        historyWithId("beta-history-1"),
      ]),
    };

    const result = await database.importBeta(reader(source));

    expect(result).toMatchObject({
      outcome: "aborted",
      reason: "invalid_source",
      imported: 0,
    });
    expect(result.rejected).toBeGreaterThan(0);
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [] },
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [] },
    });
    expect(await database.readPersisted("history")).toMatchObject({
      state: { entries: [] },
    });
    expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBeNull();
  });

  it.each(["customers", "quotes", "history", "snapshot", "marker"] as const)(
    "aborts the complete Beta import when the %s write phase fails",
    async (phase) => {
      const database = makeDatabase(phase, false, true);
      await database.initializeLegacy(reader({}));
      database.armFailure();
      const source = {
        [legacyKeys.betaCustomers]: envelope("customers", [
          { ...customer, id: "beta-customer-1" },
        ]),
      };

      const result = await database.importBeta(reader(source));

      expect(result).toMatchObject({
        outcome: "aborted",
        reason: "transaction_aborted",
        nothingWritten: true,
      });
      expect(await database.readPersisted("customers")).toMatchObject({
        state: { customers: [] },
      });
      expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBeNull();
      expect(await readFixtureRows(database.name, "customers")).toHaveLength(0);
    },
  );

  it("accepts a quote snapshot when its optional customer row was removed", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const sourceQuote = {
      [legacyKeys.betaQuotes]: envelope("quotes", [
        {
          ...quote,
          id: "quote-for-removed-customer",
          customerId: "removed-customer",
          customerSnapshot: { name: "Former Customer" },
        },
      ]),
      [legacyKeys.betaHistory]: envelope("entries", [history], 1),
    };
    const preview = await database.inspectBeta(reader(sourceQuote));
    const imported = await database.importBeta(reader(sourceQuote));

    expect(preview.total).toBe(2);
    expect(preview.duplicates).toBe(0);
    expect(preview.rejected).toBe(0);
    expect(preview.sources).toContainEqual(
      expect.objectContaining({ type: "quotes", records: 1, rejected: 0 }),
    );
    expect(imported).toMatchObject({ outcome: "committed", imported: 2 });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: {
        quotes: [
          {
            id: "quote-for-removed-customer",
            customerId: "removed-customer",
            customerSnapshot: { name: "Former Customer" },
          },
        ],
      },
    });
  });

  it("accepts partial v1.14/v2.0.x history snapshots, mismatched snapshot ids, and duplicate quote numbers on startup and writes", async () => {
    const database = makeDatabase();
    const partialLegacyHistory = {
      id: "imported-entry-id",
      timestamp: 1_700_000_000_001,
      type: "fdm",
      name: "Legacy Partial Print",
      summary: "PETG - 48g",
      totalCost: 25,
      sellPrice: 50,
      profit: 25,
      result: {
        totalCost: 25,
        sellPrice: 50,
        profit: 25,
        materialCost: 10,
      },
      snapshot: {
        id: "original-snapshot-id",
        timestamp: 1_700_000_000_001,
        type: "fdm",
        summary: "PETG - 48g",
        fdmMaterial: {
          type: "PETG",
          weightUsed: 48,
          costPerKg: 110,
        },
        fdmPrintParams: {
          printTimeHours: 2.3,
          printerPowerWatts: 350,
          failureMode: "percent",
          failureValue: 5,
        },
        legacyExtraTag: "preserved",
        results: {
          totalCost: 25,
          sellPrice: 50,
        },
      },
    };
    const quoteOne = { ...quote, id: "quote-dup-num-1", number: 1 };
    const quoteTwo = { ...quote, id: "quote-dup-num-2", number: 1 };

    await database.initializeLegacy(
      reader({
        [legacyKeys.history]: envelope("entries", [partialLegacyHistory], 2),
        [legacyKeys.quotes]: envelope("quotes", [quoteOne, quoteTwo], 1),
      }),
    );

    const persistedHistory = await database.readPersisted("history");
    expect(persistedHistory.state.entries).toEqual([partialLegacyHistory]);
    const persistedQuotes = await database.readPersisted("quotes");
    expect(persistedQuotes.state.quotes).toEqual([quoteOne, quoteTwo]);

    await database.writePersisted("quotes", {
      state: {
        quotes: [
          quoteOne,
          quoteTwo,
          { ...quote, id: "quote-dup-num-3", number: 1 },
        ],
        nextNumber: 2,
      },
      version: 1,
    });
    expect((await database.readPersisted("quotes")).state.quotes).toHaveLength(
      3,
    );
  });

  it("rejects an orphan quote with an invalid customer snapshot without writing any store", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const source = {
      [legacyKeys.betaQuotes]: envelope("quotes", [
        {
          ...quote,
          id: "orphan-invalid-snapshot",
          customerId: "missing-customer",
          customerSnapshot: { name: "", email: 42 },
        },
      ]),
      [legacyKeys.betaHistory]: envelope("entries", [history], 1),
    };

    const preview = await database.inspectBeta(reader(source));
    const outcome = await database.importBeta(reader(source));

    expect(preview).toMatchObject({
      total: 1,
      rejected: 1,
      categories: { invalid_record: 1 },
    });
    expect(preview.sources).toContainEqual(
      expect.objectContaining({ type: "quotes", records: 0, rejected: 1 }),
    );
    expect(outcome).toMatchObject({
      outcome: "aborted",
      reason: "invalid_source",
      imported: 0,
      rejected: 1,
      nothingWritten: true,
    });
    await expect(database.readPersisted("customers")).resolves.toMatchObject({
      state: { customers: [] },
    });
    await expect(database.readPersisted("quotes")).resolves.toMatchObject({
      state: { quotes: [] },
    });
    await expect(database.readPersisted("history")).resolves.toMatchObject({
      state: { entries: [] },
    });
    expect(await database.readSnapshot(legacyKeys.betaQuotes)).toBeNull();
    expect(await database.readSnapshot(legacyKeys.betaHistory)).toBeNull();
  });

  it("accepts Beta quotes with Studio quote_item_*, v2.0.2 ab-baseline/ab-current, or deleted history/customer references", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const studioQuote = {
      ...quote,
      id: "studio-quote-1",
      number: 1,
      customerId: "deleted-customer-1",
      customerSnapshot: undefined,
      items: [
        { ...quote.items[0], historyEntryId: "quote_item_1" },
        { ...quote.items[0], historyEntryId: "deleted-history-1" },
      ],
    };
    const abQuote = {
      ...quote,
      id: "ab-quote-1",
      number: 2,
      customerId: undefined,
      customerSnapshot: undefined,
      items: [
        { ...quote.items[0], historyEntryId: "ab-baseline" },
        { ...quote.items[0], historyEntryId: "ab-current" },
      ],
    };
    const source = {
      [legacyKeys.betaQuotes]: envelope("quotes", [studioQuote, abQuote]),
    };

    const preview = await database.inspectBeta(reader(source));
    const outcome = await database.importBeta(reader(source));

    expect(preview).toMatchObject({
      total: 2,
      rejected: 0,
      hasAny: true,
    });
    expect(preview.categories).not.toHaveProperty("invalid_relation");
    expect(outcome).toMatchObject({
      outcome: "committed",
      imported: 2,
      rejected: 0,
      nothingWritten: false,
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: {
        quotes: expect.arrayContaining([
          expect.objectContaining({
            id: "studio-quote-1",
            customerId: "deleted-customer-1",
            items: [
              expect.objectContaining({ historyEntryId: "quote_item_1" }),
              expect.objectContaining({ historyEntryId: "deleted-history-1" }),
            ],
          }),
          expect.objectContaining({
            id: "ab-quote-1",
            items: [
              expect.objectContaining({ historyEntryId: "ab-baseline" }),
              expect.objectContaining({ historyEntryId: "ab-current" }),
            ],
          }),
        ]),
        nextNumber: 3,
      },
    });
    expect(
      (await database.readPersisted("quotes")).state.quotes as unknown[],
    ).toHaveLength(2);
  });

  it("separates new candidates, destination duplicates and quote-number rejections", async () => {
    const database = makeDatabase();
    const destinationCustomer = { ...customer, id: "destination-customer" };
    const destinationQuote = {
      ...quote,
      id: "destination-quote",
      customerId: destinationCustomer.id,
      number: 5,
    };
    await database.initializeLegacy(
      reader({
        [legacyKeys.customers]: envelope("customers", [destinationCustomer]),
        [legacyKeys.quotes]: envelope("quotes", [destinationQuote]),
        [legacyKeys.history]: envelope("entries", [history], 2),
      }),
    );
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        destinationCustomer,
        { ...customer, id: "new-customer" },
      ]),
      [legacyKeys.betaQuotes]: envelope("quotes", [
        destinationQuote,
        {
          ...quote,
          id: "quote-number-conflict",
          customerId: destinationCustomer.id,
          number: 5,
        },
        {
          ...quote,
          id: "new-quote",
          customerId: destinationCustomer.id,
          number: 6,
        },
      ]),
    };

    const preview = await database.inspectBeta(reader(source));
    const outcome = await database.importBeta(reader(source));

    expect(preview).toMatchObject({
      total: 2,
      duplicates: 2,
      rejected: 1,
      hasAny: true,
      blockedReason: "invalid_source",
      categories: { duplicate_quote_number: 1 },
    });
    expect(preview.sources).toContainEqual(
      expect.objectContaining({
        type: "customers",
        records: 1,
        duplicates: 1,
        rejected: 0,
      }),
    );
    expect(preview.sources).toContainEqual(
      expect.objectContaining({
        type: "quotes",
        records: 1,
        duplicates: 1,
        rejected: 1,
      }),
    );
    expect(preview.total + preview.duplicates + preview.rejected).toBe(5);
    expect(outcome).toMatchObject({
      outcome: "aborted",
      imported: 0,
      duplicates: 2,
      total: 2,
      rejected: 1,
      nothingWritten: true,
    });
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [destinationCustomer] },
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [destinationQuote] },
    });
    expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBeNull();
  });

  it("does not count a destination quote ID with a changed number as a number rejection", async () => {
    const database = makeDatabase();
    const destinationQuote = { ...quote, id: "existing-quote", number: 4 };
    await database.initializeLegacy(
      reader({
        [legacyKeys.quotes]: envelope("quotes", [destinationQuote]),
        [legacyKeys.history]: envelope("entries", [history], 2),
      }),
    );
    const preview = await database.inspectBeta(
      reader({
        [legacyKeys.betaQuotes]: envelope("quotes", [
          { ...destinationQuote, number: 99 },
        ]),
      }),
    );

    expect(preview).toMatchObject({
      total: 0,
      duplicates: 1,
      rejected: 0,
      hasAny: false,
    });
    expect(preview.categories).not.toHaveProperty("duplicate_quote_number");
  });

  it("rejects duplicate source identifiers without writing any store", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "duplicate-source-customer" },
        { ...customer, id: "duplicate-source-customer" },
      ]),
    };

    const preview = await database.inspectBeta(reader(source));
    const result = await database.importBeta(reader(source));

    expect(preview).toMatchObject({
      total: 1,
      rejected: 1,
      categories: { duplicate_source_id: 1 },
    });
    expect(preview.sources).toContainEqual(
      expect.objectContaining({
        type: "customers",
        records: 1,
        rejected: 1,
      }),
    );
    expect(result).toMatchObject({
      outcome: "aborted",
      reason: "invalid_source",
      total: 1,
      rejected: 1,
      categories: { duplicate_source_id: 1 },
      nothingWritten: true,
    });
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [] },
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [] },
    });
    expect(await database.readPersisted("history")).toMatchObject({
      state: { entries: [] },
    });
    expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBeNull();
  });

  it("reports duplicate quote numbers as rejected, separate from candidates", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(
      reader({ [legacyKeys.history]: envelope("entries", [history], 2) }),
    );
    const source = {
      [legacyKeys.betaQuotes]: envelope("quotes", [
        {
          ...quote,
          id: "same-number-quote-1",
          customerId: "removed-customer",
          customerSnapshot: { name: "Former Customer" },
        },
        {
          ...quote,
          id: "same-number-quote-2",
          customerId: "removed-customer",
          customerSnapshot: { name: "Former Customer" },
        },
      ]),
    };

    const preview = await database.inspectBeta(reader(source));
    const imported = await database.importBeta(reader(source));

    expect(preview).toMatchObject({
      total: 1,
      rejected: 1,
      categories: { duplicate_quote_number: 1 },
      blockedReason: "invalid_source",
    });
    expect(preview.sources).toContainEqual(
      expect.objectContaining({ type: "quotes", records: 1, rejected: 1 }),
    );
    expect(imported).toMatchObject({
      outcome: "aborted",
      reason: "invalid_source",
      imported: 0,
      nothingWritten: true,
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { quotes: [] },
    });
  });

  it.each([
    ["customers", "state:customers"],
    ["quotes", "state:quotes"],
    ["history", "state:history"],
  ] as const)("fails closed when %s metadata is missing", async (type, key) => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await deleteFixtureRow(database.name, "metadata", key);

    await expect(database.readPersisted(type)).rejects.toMatchObject({
      code: "destination_corrupt",
    });
    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "destination_corrupt",
    });
    expect(await readFixtureRows(database.name, "metadata")).not.toContainEqual(
      expect.objectContaining({ key }),
    );
  });

  it.each([
    ["customers", "state:customers", 1],
    ["quotes", "state:quotes", 1],
    ["history", "state:history", 2],
  ] as const)(
    "fails closed when %s metadata version is unexpected",
    async (type, key, version) => {
      const database = makeDatabase();
      await database.initializeLegacy(reader({}));
      await putFixtureRow(database.name, "metadata", {
        key,
        version: version + 1,
        preferences: {},
        ...(type === "quotes" ? { nextNumber: 1 } : {}),
      });

      await expect(database.readPersisted(type)).rejects.toMatchObject({
        code: "destination_corrupt",
      });
      expect(await readFixtureRows(database.name, "metadata")).toContainEqual(
        expect.objectContaining({ key, version: version + 1 }),
      );
    },
  );

  it.each([
    ["customers", "state:customers", 1],
    ["quotes", "state:quotes", 1],
    ["history", "state:history", 2],
  ] as const)(
    "fails closed when %s preferences metadata is absent",
    async (type, key, version) => {
      const database = makeDatabase();
      await database.initializeLegacy(reader({}));
      await putFixtureRow(database.name, "metadata", {
        key,
        version,
        ...(type === "quotes" ? { nextNumber: 1 } : {}),
      });

      await expect(database.readPersisted(type)).rejects.toMatchObject({
        code: "destination_corrupt",
      });
      expect(await readFixtureRows(database.name, "metadata")).toContainEqual(
        expect.objectContaining({ key, version }),
      );
    },
  );

  it("does not reinitialize a database with an unexpected schema marker version", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await putFixtureRow(database.name, "metadata", {
      key: "web-pii-schema",
      version: 2,
    });

    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "database_not_initialized",
    });
    expect(await readFixtureRows(database.name, "metadata")).toContainEqual({
      key: "web-pii-schema",
      version: 2,
    });
    await expect(database.readPersisted("customers")).rejects.toMatchObject({
      code: "database_not_initialized",
    });
  });

  it("blocks an active or unreadable PII deletion lock without snapshots or writes", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "beta-customer-1" },
      ]),
    };
    const sourceReader = vi.fn(reader(source));
    await database.setPiiDeletionLock(true);
    await expect(
      database.writePersisted("customers", {
        state: { customers: [{ ...customer, id: "blocked-customer" }] },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });
    expect(await database.inspectBeta(sourceReader)).toMatchObject({
      blockedReason: "deletion_lock_active",
      hasAny: false,
    });
    const locked = await database.importBeta(sourceReader);
    expect(locked).toMatchObject({
      outcome: "aborted",
      reason: "deletion_lock_active",
      nothingWritten: true,
    });
    expect(sourceReader).not.toHaveBeenCalled();
    await expect(
      database.readSnapshot(legacyKeys.betaCustomers),
    ).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    await expect(database.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    expect(
      await database.readPersistedSnapshot({ allowDeletionLock: true }),
    ).toMatchObject({ customers: { state: { customers: [] } } });

    await database.setPiiDeletionLock(false);
    await putFixtureRow(database.name, "metadata", {
      key: "pii-deletion-lock",
      active: "unreadable",
    });
    const unreadable = await database.importBeta(reader(source));
    expect(unreadable).toMatchObject({
      outcome: "aborted",
      reason: "deletion_lock_unreadable",
      nothingWritten: true,
    });
    await expect(database.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_unreadable",
    });
  });

  it("enforces a durable withdrawal lock across independent same-origin writers", async () => {
    const firstTab = makeDatabase();
    await firstTab.initializeLegacy(reader({}));
    const secondTab = createWebPiiDatabase({ databaseName: firstTab.name });
    databases.push({
      name: firstTab.name,
      database: Object.assign(secondTab, {
        name: firstTab.name,
        armFailure: () => undefined,
      }),
    });

    await firstTab.setPiiDeletionLock(true);

    await expect(
      secondTab.writePersisted("customers", {
        state: {
          customers: [{ ...customer, id: "second-tab-after-withdrawal" }],
        },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });
    await expect(firstTab.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
  });

  it("receives a same-origin lock notification and clears renderer PII without deleting records", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await database.writePersisted("customers", {
      state: { customers: [customer] },
      version: 1,
    });
    withoutWebPiiPersistence(() => {
      useCustomerStore.setState({
        customers: [customer],
        searchQuery: "synthetic",
      });
    });

    const sender = new BroadcastChannel(WEB_PII_WITHDRAWAL_CHANNEL);
    sender.postMessage({ type: "withdrawal-locked" });
    await vi.waitFor(() =>
      expect(useCustomerStore.getState().customers).toEqual([]),
    );

    expect(useCustomerStore.getState().searchQuery).toBe("");
    expect(await readFixtureRows(database.name, "customers")).toEqual([
      customer,
    ]);
    sender.close();
  });

  it("uses the storage-event fallback to close a peer tab's PII state", async () => {
    resetLocalDataLifecycleForTests();
    withoutWebPiiPersistence(() => {
      useCustomerStore.setState({
        customers: [customer],
        searchQuery: "synthetic",
      });
    });

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: WEB_PII_WITHDRAWAL_STORAGE_SIGNAL,
        newValue: "synthetic-lock-notification",
      }),
    );

    expect(useCustomerStore.getState().customers).toEqual([]);
    expect(useCustomerStore.getState().searchQuery).toBe("");
  });

  it("does not hydrate legacy data while an IndexedDB withdrawal lock is active", async () => {
    const database = makeDatabase();
    await database.setPiiDeletionLock(true);

    await expect(database.initializeLegacy(reader({}))).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    expect(await readFixtureRows(database.name, "customers")).toHaveLength(0);
    expect(await readFixtureRows(database.name, "snapshots")).toHaveLength(0);
  });

  it("hydrates preserved stores read-only under the lock before any reconsent unlock", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await database.writePersisted("customers", {
      state: { customers: [customer] },
      version: 1,
    });
    await database.setPiiDeletionLock(true);
    setWithdrawalPending(true);
    withoutWebPiiPersistence(() => {
      useCustomerStore.setState({ customers: [], searchQuery: "" });
    });
    const rendererWrites = vi.spyOn(webPiiDatabase, "writePersisted");

    try {
      await initWebPiiPersistence(database, {
        allowLockedReadOnlyBootstrap: true,
      });

      expect(useCustomerStore.getState().customers).toEqual([customer]);
      expect(await database.isPiiDeletionLocked()).toBe(true);
      expect(rendererWrites).not.toHaveBeenCalled();
    } finally {
      rendererWrites.mockRestore();
    }
  });

  it("blocks direct Web writes and Beta import when the durable lock write failed", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    setWithdrawalPending(true);

    await expect(
      database.writePersisted("customers", {
        state: { customers: [{ ...customer, id: "blocked-pending" }] },
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "deletion_lock_active" });
    const result = await database.importBeta(
      reader({
        [legacyKeys.betaCustomers]: envelope("customers", [
          { ...customer, id: "blocked-beta-pending" },
        ]),
      }),
    );

    expect(result).toMatchObject({
      outcome: "aborted",
      reason: "deletion_lock_active",
      nothingWritten: true,
    });
    await expect(database.readPersisted("customers")).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
    await expect(
      database.readSnapshot(legacyKeys.betaCustomers),
    ).rejects.toMatchObject({
      code: "deletion_lock_active",
    });
  });

  it("rejects corrupt destinations and quote-number collisions or overflow", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    await putFixtureRow(database.name, "customers", {
      id: "corrupt-customer",
      name: 7,
    });
    const validSource = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "beta-customer-1" },
      ]),
    };
    expect(await database.importBeta(reader(validSource))).toMatchObject({
      outcome: "aborted",
      reason: "destination_corrupt",
      nothingWritten: true,
    });
    expect(await readFixtureRows(database.name, "customers")).toHaveLength(1);
    expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBeNull();

    const overflowDatabase = makeDatabase();
    await overflowDatabase.initializeLegacy(reader({}));
    const overflowSource = {
      [legacyKeys.betaQuotes]: JSON.stringify({
        state: {
          quotes: [
            {
              ...quote,
              id: "overflow-quote",
              number: Number.MAX_SAFE_INTEGER - 1,
            },
          ],
          nextNumber: Number.MAX_SAFE_INTEGER,
        },
        version: 1,
      }),
    };
    expect(
      await overflowDatabase.importBeta(reader(overflowSource)),
    ).toMatchObject({
      outcome: "aborted",
      reason: "quote_number_overflow",
      nothingWritten: true,
    });
    expect(await overflowDatabase.readPersisted("quotes")).toMatchObject({
      state: { quotes: [], nextNumber: 1 },
    });
  });

  it("hydrates and writes each store through its canonical IndexedDB adapter", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const cases = [
      ["open3dcalc_customers_v1", { customers: [customer] }],
      ["open3dcalc_quotes_v1", { quotes: [quote], nextNumber: 2 }],
      ["open3dcalc_history_v2", { entries: [history] }],
    ] as const;

    for (const [key, state] of cases) {
      const storage = createWebPiiPersistStorage<Record<string, unknown>>(
        database,
        key,
      );
      await storage.setItem(key, {
        state,
        version: key === legacyKeys.history ? 2 : 1,
      });
      const hydrated = await storage.getItem(key);
      expect(hydrated?.state).toMatchObject(state);
    }
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [customer] },
    });
    expect(await database.readPersisted("quotes")).toMatchObject({
      state: { nextNumber: 2 },
    });
    expect(await database.readPersisted("history")).toMatchObject({
      state: { entries: [history] },
    });
  });

  it("hydrates all three adapters from the same readonly transaction snapshot", async () => {
    const database = makeDatabase();
    await database.initializeLegacy(reader({}));
    const snapshot = await database.readPersistedSnapshot();
    const readPersisted = vi.spyOn(database, "readPersisted");
    prepareWebPiiHydrationSnapshot(snapshot);

    const values = await Promise.all([
      createWebPiiPersistStorage<Record<string, unknown>>(
        database,
        legacyKeys.customers,
      ).getItem(legacyKeys.customers),
      createWebPiiPersistStorage<Record<string, unknown>>(
        database,
        legacyKeys.quotes,
      ).getItem(legacyKeys.quotes),
      createWebPiiPersistStorage<Record<string, unknown>>(
        database,
        legacyKeys.history,
      ).getItem(legacyKeys.history),
    ]);

    expect(readPersisted).not.toHaveBeenCalled();
    expect(values[0]?.state).toMatchObject({ customers: [] });
    expect(values[1]?.state).toMatchObject({ quotes: [], nextNumber: 1 });
    expect(values[2]?.state).toMatchObject({ entries: [] });
  });

  it("reports a quota failure only after the transaction confirms abort", async () => {
    const database = makeDatabase("snapshot", true, true);
    await database.initializeLegacy(reader({}));
    database.armFailure();
    const source = {
      [legacyKeys.betaCustomers]: envelope("customers", [
        { ...customer, id: "beta-customer-1" },
      ]),
    };

    const result = await database.importBeta(reader(source));

    expect(result).toMatchObject({
      outcome: "aborted",
      reason: "quota_exceeded",
      nothingWritten: true,
    });
    expect(await database.readPersisted("customers")).toMatchObject({
      state: { customers: [] },
    });
    expect(await database.readSnapshot(legacyKeys.betaCustomers)).toBeNull();
  });
});
