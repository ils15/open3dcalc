import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/config/betaChannel", () => ({ isBetaChannel: false }));

const CUSTOMER_KEY = "open3dcalc_customers_v1";
const SYNTHETIC_CUSTOMER = JSON.stringify({
  state: {
    customers: [
      {
        id: "synthetic-customer-01",
        name: "Example Customer",
        email: "customer@example.invalid",
      },
    ],
  },
  version: 1,
});

// Synthetic persisted envelopes using the Stable v1.14 wire names and
// Zustand versions. These cover the three PII stores that must keep loading
// old local data after an application upgrade; no real customer data belongs
// in compatibility fixtures.
const STABLE_V1_14_PII_FIXTURES = {
  [CUSTOMER_KEY]: JSON.stringify({
    state: {
      customers: [
        {
          id: "stable-v114-customer",
          name: "Example Customer",
          company: "Example Workshop",
          email: "customer@example.invalid",
          phone: "555-0101",
          address: "1 Example Street",
          notes: "synthetic v1.14 fixture",
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_000_000,
          quoteCount: 1,
        },
      ],
      searchQuery: "",
    },
    version: 1,
  }),
  open3dcalc_quotes_v1: JSON.stringify({
    state: {
      quotes: [
        {
          id: "stable-v114-quote",
          number: 1,
          title: "Example Quote",
          customerId: "stable-v114-customer",
          customerSnapshot: {
            name: "Example Customer",
            company: "Example Workshop",
            email: "customer@example.invalid",
            phone: "555-0101",
          },
          items: [
            {
              historyEntryId: "stable-v114-history",
              name: "Example Print",
              quantity: 1,
              unitPrice: 12.5,
              totalPrice: 12.5,
              discountPercent: 0,
            },
          ],
          globalDiscountPercent: 0,
          subtotal: 12.5,
          discountAmount: 0,
          total: 12.5,
          status: "draft",
          validUntil: "2026-12-31",
          paymentTerms: "On delivery",
          deliveryEstimate: "3 days",
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_000_000,
        },
      ],
      nextNumber: 2,
      searchQuery: "",
      statusFilter: "all",
    },
    version: 1,
  }),
  open3dcalc_history_v2: JSON.stringify({
    state: {
      entries: [
        {
          id: "stable-v114-history",
          timestamp: 1_700_000_000_000,
          type: "fdm",
          name: "Example Print",
          summary: "PLA, 12 g",
          totalCost: 3.25,
          sellPrice: 12.5,
          profit: 9.25,
          result: {
            materialCost: 1,
            energyCost: 0.25,
            machineCost: 1,
            hardwareCost: 0,
            consumablesCost: 0,
            laborCost: 1,
            softwareCost: 0,
            failureCost: 0,
            extrasCost: 0,
            postProcessingCost: 0,
            subtotal: 3.25,
            totalCost: 3.25,
            sellPrice: 12.5,
            profit: 9.25,
            marketplaceFee: 0,
            taxAmount: 0,
            costPerGram: 0.27,
            costPerUnit: 3.25,
            unitWeight: 12,
            estimatedPrintTime: 1,
            targetMarginPercent: 0.5,
            breakEvenPrice: 3.25,
            actualMargin: 0.74,
            carbonFootprintGrams: 0,
          },
          snapshot: null,
        },
      ],
      search: "",
      sortBy: "date",
      sortOrder: "desc",
      filterType: "all",
      dateFrom: null,
      dateTo: null,
    },
    version: 2,
  }),
} as const;

describe("saveReloadChannels", () => {
  const oldNodeEnv = process.env.NODE_ENV;
  const oldUserAgent = navigator.userAgent;

  beforeEach(() => {
    process.env.NODE_ENV = "production";
    window.localStorage.clear();
    vi.resetModules();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    process.env.NODE_ENV = oldNodeEnv;
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: oldUserAgent,
    });
    vi.restoreAllMocks();
  });

  function setUserAgent(userAgent: string): void {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: userAgent,
    });
  }

  it("saves and reloads a Desktop customer through the guarded storage path", async () => {
    setUserAgent("Mozilla/5.0 Electron/43.0");
    const { resetManifestForTests } = await import("@/shared/lib/manifestGate");
    resetManifestForTests(undefined);
    const { guardedStorage } = await import("@/shared/lib/manifestStorage");

    guardedStorage.setItem(CUSTOMER_KEY, SYNTHETIC_CUSTOMER);
    expect(window.localStorage.getItem(CUSTOMER_KEY)).toBe(SYNTHETIC_CUSTOMER);

    vi.resetModules();
    const { resetManifestForTests: resetAfterReload } =
      await import("@/shared/lib/manifestGate");
    resetAfterReload(undefined);
    const { guardedStorage: reloadedStorage } =
      await import("@/shared/lib/manifestStorage");
    expect(reloadedStorage.getItem(CUSTOMER_KEY)).toBe(SYNTHETIC_CUSTOMER);
  });

  it("uses IndexedDB for Stable Web PII without replacing its localStorage source", async () => {
    setUserAgent("Mozilla/5.0 (compatible; web)");
    window.localStorage.setItem(CUSTOMER_KEY, SYNTHETIC_CUSTOMER);
    const { stablePiiPersistStorage } =
      await import("@/shared/lib/manifestStorage");
    const storage =
      stablePiiPersistStorage<Record<string, unknown>>(CUSTOMER_KEY);

    await storage.getItem(CUSTOMER_KEY);
    await storage.setItem(CUSTOMER_KEY, {
      state: { customers: [{ id: "synthetic-new-customer", name: "Example" }] },
      version: 1,
    });

    expect(window.localStorage.getItem(CUSTOMER_KEY)).toBe(SYNTHETIC_CUSTOMER);
  });

  it("does not hydrate Stable Web stores directly from legacy localStorage", async () => {
    setUserAgent("Mozilla/5.0 (compatible; web)");
    for (const [key, value] of Object.entries(STABLE_V1_14_PII_FIXTURES)) {
      window.localStorage.setItem(key, value);
    }

    const { resetManifestForTests } = await import("@/shared/lib/manifestGate");
    resetManifestForTests(undefined);
    const [{ useCustomerStore }, { useHistoryStore }, { useQuoteStore }] =
      await Promise.all([
        import("@/shared/stores/customerStore"),
        import("@/shared/stores/historyStore"),
        import("@/shared/stores/quoteStore"),
      ]);

    await Promise.all([
      useCustomerStore.persist.rehydrate(),
      useHistoryStore.persist.rehydrate(),
      useQuoteStore.persist.rehydrate(),
    ]);

    expect(useCustomerStore.getState().customers).toEqual([]);
    expect(useQuoteStore.getState().quotes).toEqual([]);
    expect(useHistoryStore.getState().entries).toEqual([]);

    for (const [key, original] of Object.entries(STABLE_V1_14_PII_FIXTURES)) {
      expect(window.localStorage.getItem(key)).toBe(original);
    }
  });
});
