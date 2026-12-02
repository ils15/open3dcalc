import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  initWebPiiPersistence,
  refreshWebPiiStoresFromDatabase,
} from "../webPiiStartup";
import {
  WebPiiDatabaseError,
  webPiiDatabase,
  type WebPiiDatabase,
  type WebPiiPersistedSnapshot,
} from "../webPiiDatabase";
import {
  isWithdrawalPending,
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
} from "../localDataLifecycle";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { useConsentStore } from "@/shared/stores/consentStore";
import { issueReceipt } from "../consentReceipt";

function validSnapshot(): WebPiiPersistedSnapshot {
  return {
    customers: {
      state: {
        customers: [
          {
            id: "cust-1",
            name: "Ada Lovelace",
            createdAt: 1_700_000_000_000,
            updatedAt: 1_700_000_000_000,
            quoteCount: 0,
          },
        ],
        searchQuery: "",
      },
      version: 1,
    },
    quotes: {
      state: {
        quotes: [
          {
            id: "quote-1",
            number: 1,
            title: "Widget Batch",
            items: [],
            globalDiscountPercent: 0,
            subtotal: 0,
            discountAmount: 0,
            total: 0,
            status: "draft",
            validUntil: "",
            paymentTerms: "",
            deliveryEstimate: "",
            createdAt: 1_700_000_000_000,
            updatedAt: 1_700_000_000_000,
          },
        ],
        nextNumber: 2,
      },
      version: 1,
    },
    history: {
      state: {
        entries: [
          {
            id: "hist-1",
            timestamp: 1_700_000_000_000,
            type: "fdm",
            name: "Bracket",
            summary: "10g PLA",
            totalCost: 2,
            sellPrice: 6,
            profit: 4,
            result: { totalCost: 2, sellPrice: 6 },
            snapshot: null,
          },
        ],
      },
      version: 2,
    },
  };
}

function makeMockDb(overrides: Partial<WebPiiDatabase> = {}): WebPiiDatabase {
  return {
    initializeLegacy: vi.fn().mockResolvedValue(undefined),
    inspectBeta: vi.fn(),
    importBeta: vi.fn(),
    readPersisted: vi.fn(),
    readPersistedSnapshot: vi.fn().mockResolvedValue(validSnapshot()),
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

describe("webPiiStartup", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLocalDataLifecycleForTests();
    useConsentStore.setState({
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
    });
    useCustomerStore.setState({ customers: [], searchQuery: "" });
    useQuoteStore.setState({ quotes: [], nextNumber: 1, searchQuery: "" });
    useHistoryStore.setState({ entries: [], search: "" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetLocalDataLifecycleForTests();
    localStorage.clear();
  });

  it("engages withdrawal lock and skips DB init when consent withdrawal is unresolved", async () => {
    const { receipt } = await issueReceipt(["customers"], ["issue_quotes"]);
    useConsentStore.setState({
      consentGiven: false,
      receipt,
    });
    const db = makeMockDb();

    await initWebPiiPersistence(db);

    expect(isWithdrawalPending()).toBe(true);
    expect(db.initializeLegacy).not.toHaveBeenCalled();
    expect(db.readPersistedSnapshot).not.toHaveBeenCalled();
  });

  it("skips DB init when withdrawal is already pending", async () => {
    setWithdrawalPending(true);
    const db = makeMockDb();

    await initWebPiiPersistence(db);

    expect(db.initializeLegacy).not.toHaveBeenCalled();
    expect(db.readPersistedSnapshot).not.toHaveBeenCalled();
  });

  it("initializes legacy localStorage and rehydrates all three stores on normal startup", async () => {
    localStorage.setItem(
      "open3dcalc_customers_v1",
      '{"state":{"customers":[]}}',
    );
    const db = makeMockDb({
      initializeLegacy: vi.fn(async (read) => {
        expect(read("open3dcalc_customers_v1")).toBe(
          '{"state":{"customers":[]}}',
        );
        expect(read("missing_key")).toBeNull();
      }),
    });

    await initWebPiiPersistence(db);

    expect(db.initializeLegacy).toHaveBeenCalledTimes(1);
    expect(db.readPersistedSnapshot).toHaveBeenCalledWith();
    expect(useCustomerStore.persist.hasHydrated()).toBe(true);
    expect(useQuoteStore.persist.hasHydrated()).toBe(true);
    expect(useHistoryStore.persist.hasHydrated()).toBe(true);
  });

  it("supports locked read-only bootstrap without legacy migration", async () => {
    setWithdrawalPending(true);
    const db = makeMockDb();

    await initWebPiiPersistence(db, { allowLockedReadOnlyBootstrap: true });

    expect(db.initializeLegacy).not.toHaveBeenCalled();
    expect(db.readPersistedSnapshot).toHaveBeenCalledWith({
      allowDeletionLock: true,
    });
  });

  it("marks withdrawal pending when database reports deletion_lock_active", async () => {
    const db = makeMockDb({
      initializeLegacy: vi
        .fn()
        .mockRejectedValue(new WebPiiDatabaseError("deletion_lock_active")),
    });

    await initWebPiiPersistence(db);

    expect(isWithdrawalPending()).toBe(true);
  });

  it("rethrows non-lock database errors during startup", async () => {
    const db = makeMockDb({
      initializeLegacy: vi
        .fn()
        .mockRejectedValue(new WebPiiDatabaseError("destination_corrupt")),
    });

    await expect(initWebPiiPersistence(db)).rejects.toMatchObject({
      code: "destination_corrupt",
    });
  });

  it("throws hydration_failed when any store fails to report hydrated", async () => {
    const db = makeMockDb();

    vi.spyOn(useCustomerStore.persist, "hasHydrated").mockReturnValueOnce(
      false,
    );
    await expect(initWebPiiPersistence(db)).rejects.toMatchObject({
      code: "hydration_failed",
    });

    vi.spyOn(useQuoteStore.persist, "hasHydrated").mockReturnValueOnce(false);
    await expect(initWebPiiPersistence(db)).rejects.toMatchObject({
      code: "hydration_failed",
    });

    vi.spyOn(useHistoryStore.persist, "hasHydrated").mockReturnValueOnce(false);
    await expect(initWebPiiPersistence(db)).rejects.toMatchObject({
      code: "hydration_failed",
    });
  });

  it("refreshes in-memory stores from a committed snapshot and rejects malformed shapes", async () => {
    const snapshot = validSnapshot();
    const readSpy = vi
      .spyOn(webPiiDatabase, "readPersistedSnapshot")
      .mockResolvedValueOnce(snapshot);

    await refreshWebPiiStoresFromDatabase();

    expect(useCustomerStore.getState().customers).toHaveLength(1);
    expect(useQuoteStore.getState().quotes).toHaveLength(1);
    expect(useQuoteStore.getState().nextNumber).toBe(2);
    expect(useHistoryStore.getState().entries).toHaveLength(1);

    const badSnapshot = validSnapshot();
    badSnapshot.quotes.state.nextNumber = "not-a-number";
    readSpy.mockResolvedValueOnce(badSnapshot);

    await expect(refreshWebPiiStoresFromDatabase()).rejects.toMatchObject({
      code: "hydration_failed",
    });
  });
});
