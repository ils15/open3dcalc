import { afterEach, describe, expect, it, vi } from "vitest";
import {
  WEB_PII_WRITE_FAILURE_EVENT,
  clearWebPiiHydrationSnapshot,
  createWebPiiPersistStorage,
  prepareWebPiiHydrationSnapshot,
  webPiiPersistStorage,
  withoutWebPiiPersistence,
  withoutWebPiiPersistenceAsync,
} from "../webPiiPersistence";
import {
  WebPiiDatabaseError,
  type WebPiiDatabase,
  type WebPiiPersistedSnapshot,
} from "../webPiiDatabase";

function makeSnapshot(): WebPiiPersistedSnapshot {
  return {
    customers: {
      state: { customers: [{ id: "c1", name: "Alice" }], searchQuery: "" },
      version: 1,
    },
    quotes: {
      state: { quotes: [], nextNumber: 4 },
      version: 1,
    },
    history: {
      state: { entries: [] },
      version: 2,
    },
  };
}

function makeMockDatabase(
  overrides: Partial<WebPiiDatabase> = {},
): WebPiiDatabase {
  return {
    initializeLegacy: vi.fn().mockResolvedValue(undefined),
    inspectBeta: vi.fn(),
    importBeta: vi.fn(),
    readPersisted: vi.fn().mockResolvedValue({
      state: { customers: [] },
      version: 1,
    }),
    readPersistedSnapshot: vi.fn().mockResolvedValue(makeSnapshot()),
    writePersisted: vi.fn().mockResolvedValue(undefined),
    removePersisted: vi.fn().mockResolvedValue(undefined),
    setPiiDeletionLock: vi.fn().mockResolvedValue(undefined),
    isPiiDeletionLocked: vi.fn().mockResolvedValue(false),
    setPiiErasureLock: vi.fn().mockResolvedValue(undefined),
    isPiiErasurePending: vi.fn().mockResolvedValue(false),
    readSnapshot: vi.fn().mockResolvedValue(null),
    clearPiiForErasure: vi.fn().mockResolvedValue(undefined),
    inspectPiiErasureInventory: vi.fn().mockResolvedValue(undefined),
    verifyPiiErased: vi.fn().mockResolvedValue(true),
    isIndexedDbPiiDeletionLocked: vi.fn().mockResolvedValue(false),
    waitForIdle: vi.fn().mockResolvedValue(undefined),
    close: vi.fn(),
    ...overrides,
  } as unknown as WebPiiDatabase;
}

describe("webPiiPersistence", () => {
  afterEach(() => {
    clearWebPiiHydrationSnapshot();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns no-op test adapter when indexedDB is unavailable in test mode", async () => {
    const storage = webPiiPersistStorage<Record<string, unknown>>(
      "open3dcalc_customers_v1",
    );
    await expect(
      storage.getItem("open3dcalc_customers_v1"),
    ).resolves.toBeNull();
    await expect(
      storage.setItem("open3dcalc_customers_v1", { state: {}, version: 1 }),
    ).resolves.toBeUndefined();
    await expect(
      storage.removeItem("open3dcalc_customers_v1"),
    ).resolves.toBeUndefined();
  });

  it("rejects unknown or mismatched store keys", async () => {
    vi.stubGlobal("indexedDB", {});
    const db = makeMockDatabase();

    expect(() =>
      createWebPiiPersistStorage(db, "open3dcalc_unknown_key"),
    ).toThrowError(WebPiiDatabaseError);

    const storage = createWebPiiPersistStorage<Record<string, unknown>>(
      db,
      "open3dcalc_customers_v1",
    );

    await expect(storage.getItem("open3dcalc_quotes_v1")).rejects.toMatchObject(
      { code: "unexpected_store_key" },
    );
    await expect(
      storage.setItem("open3dcalc_quotes_v1", { state: {}, version: 1 }),
    ).rejects.toMatchObject({ code: "unexpected_store_key" });
    await expect(
      storage.removeItem("open3dcalc_quotes_v1"),
    ).rejects.toMatchObject({ code: "unexpected_store_key" });
  });

  it("serves each prepared hydration snapshot entry once then falls back to database", async () => {
    vi.stubGlobal("indexedDB", {});
    const db = makeMockDatabase();
    const snapshot = makeSnapshot();
    prepareWebPiiHydrationSnapshot(snapshot);

    const customers = createWebPiiPersistStorage<Record<string, unknown>>(
      db,
      "open3dcalc_customers_v1",
    );
    const quotes = createWebPiiPersistStorage<Record<string, unknown>>(
      db,
      "open3dcalc_quotes_v1",
    );
    const history = createWebPiiPersistStorage<Record<string, unknown>>(
      db,
      "open3dcalc_history_v2",
    );

    await expect(customers.getItem("open3dcalc_customers_v1")).resolves.toEqual(
      snapshot.customers,
    );
    // Second read for already-consumed store falls back to database
    await expect(customers.getItem("open3dcalc_customers_v1")).resolves.toEqual(
      { state: { customers: [] }, version: 1 },
    );
    expect(db.readPersisted).toHaveBeenCalledWith("customers");

    // Consuming remaining two clears the snapshot
    await expect(quotes.getItem("open3dcalc_quotes_v1")).resolves.toEqual(
      snapshot.quotes,
    );
    await expect(history.getItem("open3dcalc_history_v2")).resolves.toEqual(
      snapshot.history,
    );

    await quotes.getItem("open3dcalc_quotes_v1");
    expect(db.readPersisted).toHaveBeenCalledWith("quotes");
  });

  it("persists and removes items through database and dispatches failure events", async () => {
    vi.stubGlobal("indexedDB", {});
    const events: string[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent<{ code: string }>).detail.code);
    };
    window.addEventListener(WEB_PII_WRITE_FAILURE_EVENT, listener);

    try {
      const db = makeMockDatabase();
      const storage = createWebPiiPersistStorage<Record<string, unknown>>(
        db,
        "open3dcalc_quotes_v1",
      );

      await storage.setItem("open3dcalc_quotes_v1", {
        state: { quotes: [], nextNumber: 1 },
        version: 1,
      });
      expect(db.writePersisted).toHaveBeenCalledWith("quotes", {
        state: { quotes: [], nextNumber: 1 },
        version: 1,
      });

      await storage.removeItem("open3dcalc_quotes_v1");
      expect(db.removePersisted).toHaveBeenCalledWith("quotes");

      vi.mocked(db.writePersisted).mockRejectedValueOnce(
        new WebPiiDatabaseError("quota_exceeded"),
      );
      await storage.setItem("open3dcalc_quotes_v1", {
        state: { quotes: [], nextNumber: 1 },
        version: 1,
      });

      vi.mocked(db.removePersisted).mockRejectedValueOnce(
        new Error("generic failure"),
      );
      await storage.removeItem("open3dcalc_quotes_v1");

      expect(events).toEqual(["quota_exceeded", "write_failed"]);
    } finally {
      window.removeEventListener(WEB_PII_WRITE_FAILURE_EVENT, listener);
    }
  });

  it("suppresses writes synchronously and asynchronously while restoring prior state on error", async () => {
    vi.stubGlobal("indexedDB", {});
    const db = makeMockDatabase();
    const storage = createWebPiiPersistStorage<Record<string, unknown>>(
      db,
      "open3dcalc_history_v2",
    );

    expect(() =>
      withoutWebPiiPersistence(() => {
        void storage.setItem("open3dcalc_history_v2", {
          state: { entries: [] },
          version: 2,
        });
        void storage.removeItem("open3dcalc_history_v2");
        throw new Error("sync boom");
      }),
    ).toThrow("sync boom");

    await expect(
      withoutWebPiiPersistenceAsync(async () => {
        await storage.setItem("open3dcalc_history_v2", {
          state: { entries: [] },
          version: 2,
        });
        await storage.removeItem("open3dcalc_history_v2");
        throw new Error("async boom");
      }),
    ).rejects.toThrow("async boom");

    expect(db.writePersisted).not.toHaveBeenCalled();
    expect(db.removePersisted).not.toHaveBeenCalled();

    // Suppression must be restored after exceptions
    await storage.setItem("open3dcalc_history_v2", {
      state: { entries: [] },
      version: 2,
    });
    expect(db.writePersisted).toHaveBeenCalledTimes(1);
  });
});
