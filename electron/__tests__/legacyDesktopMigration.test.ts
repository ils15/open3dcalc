/** @vitest-environment node */

import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const syntheticDesktopPolicy = vi.hoisted(() => ({
  available: true,
  blockerCodes: [] as string[],
  targets: [
    { surface: "sqlite_domain_tables", id: "customers" },
    { surface: "sqlite_domain_tables", id: "quotes" },
    { surface: "sqlite_domain_tables", id: "quote_items" },
    { surface: "sqlite_domain_tables", id: "history_entries" },
    { surface: "sqlite_domain_tables", id: "pii_stage" },
    { surface: "sqlite_domain_tables", id: "legacy_residue" },
    {
      surface: "sqlite_storage_table",
      id: "open3dcalc_pwless_customers_v1",
    },
    { surface: "sqlite_storage_table", id: "open3dcalc_pwless_quotes_v1" },
    { surface: "sqlite_storage_table", id: "open3dcalc_pwless_history_v1" },
    { surface: "localStorage", id: "open3dcalc_customers_v1" },
    { surface: "localStorage", id: "open3dcalc_quotes_v1" },
    { surface: "localStorage", id: "open3dcalc_history_v2" },
    {
      surface: "app_owned_file_pattern",
      id: "userData/new-pii-erasure-snapshot.json",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/new-pii-erasure-snapshot.json.tmp-<pid>",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/erasure/erasure-snapshots/snapshot-<uuid>.bin",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/erasure/erasure-snapshots/snapshot-<uuid>.meta.json",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/.open3dcalc-import-<timestamp>.tmp",
    },
  ],
  approvedProtocolTargets: [
    { surface: "sqlite_storage_table", id: "open3dcalc_customers_v1" },
    { surface: "sqlite_storage_table", id: "open3dcalc_quotes_v1" },
    { surface: "sqlite_storage_table", id: "open3dcalc_history_v2" },
    { surface: "sqlite_storage_table", id: "open3dcalc_migration_done_v2" },
    { surface: "sqlite_storage_table", id: "open3dcalc_consent_v1" },
  ],
  approvedExclusions: [
    {
      manifestKey: "appdata_diagnostic_backup",
      surface: "appdata_files",
      reason: "user_selected_external_path",
    },
  ],
}));

vi.mock("../erasurePolicy.js", () => ({
  ELECTRON_LOCALSTORAGE_PII_KEYS: [
    "open3dcalc_customers_v1",
    "open3dcalc_quotes_v1",
    "open3dcalc_history_v2",
  ],
  getDesktopErasurePolicy: () => syntheticDesktopPolicy,
  validateDesktopPiiTargetPlan: (candidate: unknown, expected: unknown) => {
    if (!Array.isArray(candidate) || !Array.isArray(expected)) return false;
    const key = (target: unknown) => JSON.stringify(target);
    return (
      candidate.length === expected.length &&
      [...candidate].map(key).sort().join("\n") ===
        [...expected].map(key).sort().join("\n")
    );
  },
}));
import {
  applyLegacyDesktopMigration,
  detectLegacyDesktopData,
  LEGACY_MIGRATION_CHANNELS,
  registerLegacyDesktopMigrationHandlers,
} from "../legacyDesktopMigration.js";
import { newPiiErasureJournalPath } from "../newPiiErasure.js";
import { requestNewPiiErasure } from "../newPiiErasure.js";
import { requestWithdrawal } from "../withdrawalJournal.js";
import type { MinimalStorageDb } from "../storageRows.js";
import type { IpcMain, IpcMainInvokeEvent } from "electron";
import type {
  CalculationResult,
  CalculationSnapshot,
} from "../../src/shared/types/index.js";

const LEGACY = {
  customers: "open3dcalc_customers_v1",
  quotes: "open3dcalc_quotes_v1",
  history: "open3dcalc_history_v2",
} as const;
const PWLESS = {
  customers: "open3dcalc_pwless_customers_v1",
  quotes: "open3dcalc_pwless_quotes_v1",
  history: "open3dcalc_pwless_history_v1",
} as const;

let db: Database.Database;
let profileDir: string;

function envelope(
  field: string,
  records: unknown[],
  version: number,
  extra = {},
) {
  return JSON.stringify({ state: { [field]: records, ...extra }, version });
}

function customer(id: string, name = id) {
  return {
    id,
    name,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    quoteCount: 0,
  };
}

function quote(
  id: string,
  number: number,
  customerId: string,
  historyEntryId: string,
) {
  return {
    id,
    number,
    title: `Quote ${id}`,
    customerId,
    items: [
      {
        historyEntryId,
        name: "Item",
        quantity: 1,
        unitPrice: 4,
        totalPrice: 4,
        discountPercent: 0,
      },
    ],
    globalDiscountPercent: 0,
    subtotal: 4,
    discountAmount: 0,
    total: 4,
    status: "draft",
    validUntil: "2027-01-01",
    paymentTerms: "",
    deliveryEstimate: "",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
  };
}

function calculationResult(): CalculationResult {
  return {
    materialCost: 1,
    energyCost: 1,
    machineCost: 1,
    hardwareCost: 1,
    consumablesCost: 1,
    laborCost: 1,
    softwareCost: 1,
    failureCost: 1,
    extrasCost: 1,
    postProcessingCost: 1,
    subtotal: 1,
    totalCost: 1,
    sellPrice: 1,
    profit: 1,
    marketplaceFee: 1,
    taxAmount: 1,
    costPerGram: 1,
    costPerUnit: 1,
    unitWeight: 1,
    estimatedPrintTime: 1,
    targetMarginPercent: 1,
    breakEvenPrice: 1,
    actualMargin: 1,
    carbonFootprintGrams: 1,
  };
}

function calculationSnapshot(
  id = "snapshot-1",
  type: "fdm" | "resin" = "fdm",
): CalculationSnapshot {
  const machine = {
    enabled: true,
    machineCost: 1,
    depreciationMonths: 1,
    hoursPerMonth: 1,
    maintenanceEnabled: true,
    maintenanceCost: 1,
  };
  const labor = {
    enabled: true,
    setupTimeMinutes: 1,
    postProcessingTimeMinutes: 1,
    hourlyRate: 1,
  };
  const sales = {
    packagingCost: 1,
    shippingCost: 1,
    taxPercent: 1,
    marketplaceFeePercent: 1,
    profitMarginPercent: 1,
    volumeDiscounts: [],
  };
  const printParams = {
    printTimeHours: 1,
    printerPowerWatts: 1,
    energyCostPerKwh: 1,
    failureMode: "none" as const,
    failureValue: 1,
    riskMultiplier: 1,
    heatUpTimeMinutes: 1,
    heatUpPowerPercent: 1,
  };
  return {
    id,
    timestamp: 1_700_000_000_000,
    type,
    summary: "Saved calculation",
    fdmMaterial: {
      type: "pla",
      weightUsed: 1,
      purgeWeight: 1,
      costPerKg: 1,
      density: 1,
      spoolEfficiency: 1,
    },
    fdmPrintParams: printParams,
    fdmMachine: machine,
    fdmHardware: {
      enabled: true,
      nozzleEnabled: true,
      nozzleCost: 1,
      nozzleLifespanKg: 1,
      bedEnabled: true,
      bedAdhesionCost: 1,
    },
    fdmFinishing: { enabled: true, suppliesCost: 1 },
    fdmLabor: labor,
    fdmExtras: { extrasCost: 1 },
    fdmSales: sales,
    fdmOps: { enabled: true, ppeCostPerPrint: 1, carbonIntensity: 1 },
    fdmSoft: { enabled: true, slicerMonthlyCost: 1, modelFileCost: 1 },
    fixedCosts: { enabled: true, monthlyCost: 1, monthlyPrintHours: 1 },
    resinMaterial: {
      type: "resin",
      volumeUsedMl: 1,
      costPerLiter: 1,
      density: 1,
      wasteMarginPercent: 1,
    },
    resinPrintParams: printParams,
    resinPostProcess: {
      washingEnabled: true,
      alcoholCostPerLiter: 1,
      alcoholVolumeLiters: 1,
      curingEnabled: true,
      curingTimeMinutes: 1,
      curingPowerWatts: 1,
    },
    resinMachine: machine,
    resinHardware: {
      enabled: true,
      lcdCost: 1,
      lcdLifespanHours: 1,
      fepCost: 1,
      fepLifespanPrints: 1,
    },
    resinLabor: labor,
    resinExtras: { extrasCost: 1 },
    resinSales: sales,
    resinOps: { enabled: true, ppeCostPerPrint: 1, carbonIntensity: 1 },
    resinSoft: { enabled: true, slicerMonthlyCost: 1, modelFileCost: 1 },
    selectedPrinterId: "printer-1",
    selectedMarketplaceId: "marketplace-1",
    productName: "Product",
    quantity: 1,
    infillPercent: 20,
    targetMarginMode: false,
    enabledSections: {},
    results: calculationResult(),
  };
}

function history(id: string, type: "fdm" | "resin" = "fdm") {
  return {
    id,
    timestamp: 1_700_000_000_000,
    type,
    name: `History ${id}`,
    summary: "saved calculation",
    totalCost: 8,
    sellPrice: 16,
    profit: 8,
    result: calculationResult(),
    snapshot: calculationSnapshot(id, type),
  };
}

function createDatabase(seed: Array<[string, string]> = []): Database.Database {
  const database = new Database(":memory:");
  database.exec(
    "CREATE TABLE storage (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL)",
  );
  database.exec(`
    CREATE TABLE customers (id TEXT);
    CREATE TABLE quotes (id TEXT);
    CREATE TABLE quote_items (id INTEGER);
    CREATE TABLE history_entries (id TEXT);
    CREATE TABLE pii_stage (id TEXT);
    CREATE TABLE legacy_residue (id TEXT);
  `);
  const insert = database.prepare(
    "INSERT INTO storage (key, value, updated_at) VALUES (?, ?, 1)",
  );
  for (const [key, value] of seed) insert.run(key, value);
  return database;
}

function resetDatabase(seed: Array<[string, string]> = []): Database.Database {
  db.close();
  return createDatabase(seed);
}

function allRows(database: Database.Database = db) {
  return database
    .prepare("SELECT key, value, updated_at FROM storage ORDER BY key")
    .all() as Array<{ key: string; value: string; updated_at: number }>;
}

function legacyRows(database: Database.Database = db) {
  const keys = Object.values(LEGACY) as string[];
  return allRows(database).filter(({ key }) => keys.includes(key));
}

function applyMigration(database: Database.Database = db) {
  return applyLegacyDesktopMigration(
    database as unknown as MinimalStorageDb,
    profileDir,
  );
}

function standardSeed(): Array<[string, string]> {
  return [
    [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
    [
      LEGACY.quotes,
      envelope("quotes", [quote("q1", 2, "c1", "h1")], 1, {
        nextNumber: 3,
      }),
    ],
    [LEGACY.history, envelope("entries", [history("h1")], 2)],
  ];
}

beforeEach(() => {
  db = createDatabase();
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "o3dc-legacy-migration-"));
});

afterEach(() => {
  db.close();
  fs.rmSync(profileDir, { recursive: true, force: true });
});

describe("legacyDesktopMigration — v1.14 storage to 2.x pwless storage", () => {
  it("detects valid source rows and reports invalid entries", () => {
    db = resetDatabase([
      [
        LEGACY.customers,
        envelope("customers", [customer("c1"), customer("c2", " ")], 1),
      ],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);

    expect(detectLegacyDesktopData(db as unknown as MinimalStorageDb)).toEqual({
      sources: [
        {
          type: "customers",
          records: 1,
          candidateCount: 1,
          duplicateCount: 0,
          rejected: 1,
          corrupt: false,
          destinationCorrupt: false,
        },
        {
          type: "quotes",
          records: 0,
          candidateCount: 0,
          duplicateCount: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
        {
          type: "history",
          records: 1,
          candidateCount: 1,
          duplicateCount: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
      ],
      total: 2,
      hasAny: true,
      rejected: 1,
      rejectedPerType: { customers: 1, quotes: 0, history: 0 },
      unmigratedTables: [],
      blocked: true,
      blockReasons: ["rejected_records"],
    });
  });

  it("rejects one-character customer names and aborts the whole batch without writes", () => {
    db = resetDatabase([
      [LEGACY.customers, envelope("customers", [customer("c1", "X")], 1)],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
      [
        PWLESS.customers,
        envelope("customers", [customer("saved", "Saved")], 1),
      ],
    ]);
    const before = allRows();

    expect(
      detectLegacyDesktopData(db as unknown as MinimalStorageDb),
    ).toMatchObject({
      blocked: true,
      rejectedPerType: { customers: 1, quotes: 0, history: 0 },
    });
    expect(() => applyMigration()).toThrow(/rejected_records:customers=1/);
    expect(allRows()).toEqual(before);
  });

  it.each([
    ["one-character", "X"],
    ["whitespace-only", "  \t\n "],
  ] as const)(
    "rejects a %s customer snapshot and preserves source and destination rows",
    (_label, name) => {
      const invalidQuote = {
        ...quote("q1", 2, "c1", "h1"),
        customerSnapshot: { name },
      };
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [
          LEGACY.quotes,
          envelope("quotes", [invalidQuote], 1, { nextNumber: 3 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
        [
          PWLESS.customers,
          envelope("customers", [customer("saved", "Saved")], 1),
        ],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        /rejected_records:customers=0,quotes=1,history=0/,
      );
      expect(allRows()).toEqual(before);
    },
  );

  it.each([
    ["null", null],
    ["negative", -1],
    ["fractional", 1.5],
    ["unsafe", Number.MAX_SAFE_INTEGER + 1],
  ] as const)(
    "rejects %s quote exportedAt and preserves source and destination rows",
    (_label, exportedAt) => {
      const invalidQuote = {
        ...quote("q1", 2, "c1", "h1"),
        exportedAt,
      };
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [
          LEGACY.quotes,
          envelope("quotes", [invalidQuote], 1, { nextNumber: 3 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
        [
          PWLESS.customers,
          envelope("customers", [customer("saved", "Saved")], 1),
        ],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        /rejected_records:customers=0,quotes=1,history=0/,
      );
      expect(allRows()).toEqual(before);
    },
  );

  it.each([
    ["totalCost", "totalCost"],
    ["sellPrice", "sellPrice"],
  ] as const)(
    "rejects a negative CalculationResult %s without writes",
    (_label, field) => {
      const invalidHistory = {
        ...history("h1"),
        result: { ...calculationResult(), [field]: -1 },
      };
      db = resetDatabase([
        [LEGACY.history, envelope("entries", [invalidHistory], 2)],
        [PWLESS.history, envelope("entries", [history("saved")], 2)],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        /rejected_records:customers=0,quotes=0,history=1/,
      );
      expect(allRows()).toEqual(before);
    },
  );

  it.each(["totalCost", "sellPrice"] as const)(
    "rejects a negative top-level history %s without writes or changing source bytes",
    (field) => {
      const invalidHistory = { ...history("h1"), [field]: -1 };
      const sourceBytes = envelope("entries", [invalidHistory], 2);
      db = resetDatabase([
        [LEGACY.history, sourceBytes],
        [PWLESS.history, envelope("entries", [history("saved")], 2)],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        /rejected_records:customers=0,quotes=0,history=1/,
      );
      expect(allRows()).toEqual(before);
      expect(
        legacyRows().find(({ key }) => key === LEGACY.history)?.value,
      ).toBe(sourceBytes);
    },
  );

  it.each([
    ["undefined", undefined],
    ["valid", 1_800_000_000_000],
  ] as const)(
    "accepts %s quote exportedAt and a valid customer snapshot",
    (_label, exportedAt) => {
      const validQuote = {
        ...quote("q1", 2, "c1", "h1"),
        customerSnapshot: { name: "AB" },
        exportedAt,
      };
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [LEGACY.quotes, envelope("quotes", [validQuote], 1, { nextNumber: 3 })],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
      ]);

      expect(applyMigration()).toMatchObject({ imported: 3, rejected: 0 });
      const imported = JSON.parse(
        db.prepare("SELECT value FROM storage WHERE key = ?").get(PWLESS.quotes)
          ?.value as string,
      );
      expect(imported.state.quotes[0]).toMatchObject({
        customerSnapshot: { name: "AB" },
        ...(exportedAt === undefined ? {} : { exportedAt }),
      });
      if (exportedAt === undefined) {
        expect(imported.state.quotes[0].exportedAt).toBeUndefined();
      }
    },
  );

  it("rejects whitespace-only quote item names and aborts the whole batch without writes", () => {
    const invalidQuote = {
      ...quote("q1", 2, "c1", "h1"),
      items: [
        {
          ...quote("q1", 2, "c1", "h1").items[0],
          name: "  \t\n ",
        },
      ],
    };
    db = resetDatabase([
      [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
      [LEGACY.quotes, envelope("quotes", [invalidQuote], 1, { nextNumber: 3 })],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);
    const before = allRows();

    expect(() => applyMigration()).toThrow(
      /rejected_records:customers=0,quotes=1/,
    );
    expect(allRows()).toEqual(before);
  });

  it.each([
    [
      "negative timestamp",
      (snapshot: CalculationSnapshot) => ({ ...snapshot, timestamp: -1 }),
    ],
    [
      "fractional timestamp",
      (snapshot: CalculationSnapshot) => ({ ...snapshot, timestamp: 1.5 }),
    ],
    [
      "unsafe timestamp",
      (snapshot: CalculationSnapshot) => ({
        ...snapshot,
        timestamp: Number.MAX_SAFE_INTEGER + 1,
      }),
    ],
    [
      "mismatched type",
      (snapshot: CalculationSnapshot) => ({
        ...snapshot,
        type: "resin" as const,
      }),
    ],
  ])(
    "rejects history snapshots with a %s and aborts without writes",
    (_reason, alterSnapshot) => {
      const invalidHistory = {
        ...history("h1"),
        snapshot: alterSnapshot(calculationSnapshot("h1")),
      };
      db = resetDatabase([
        [LEGACY.history, envelope("entries", [invalidHistory], 2)],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        /rejected_records:customers=0,quotes=0,history=1/,
      );
      expect(allRows()).toEqual(before);
    },
  );

  it("accepts a history snapshot when entry.id differs from snapshot.id (historyStore.importJson)", () => {
    const importedHistory = {
      ...history("h1"),
      snapshot: calculationSnapshot("imported-original-snapshot-id"),
    };
    db = resetDatabase([
      [LEGACY.history, envelope("entries", [importedHistory], 2)],
    ]);

    expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
    const imported = JSON.parse(
      db.prepare("SELECT value FROM storage WHERE key = ?").get(PWLESS.history)
        ?.value as string,
    );
    expect(imported.state.entries[0].snapshot.id).toBe(
      "imported-original-snapshot-id",
    );
  });

  it("accepts a history snapshot with safe timestamp and matching identity and type", () => {
    db = resetDatabase([
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);

    expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
    const imported = JSON.parse(
      db.prepare("SELECT value FROM storage WHERE key = ?").get(PWLESS.history)
        ?.value as string,
    );
    expect(imported.state.entries[0].snapshot).toMatchObject({
      id: "h1",
      type: "fdm",
      timestamp: 1_700_000_000_000,
    });
  });

  it("previews import candidates separately from rows already in the destination", () => {
    db = resetDatabase([
      [
        LEGACY.customers,
        envelope("customers", [customer("existing"), customer("fresh")], 1),
      ],
      [LEGACY.history, envelope("entries", [history("existing-history")], 2)],
      [PWLESS.customers, envelope("customers", [customer("existing")], 1)],
      [PWLESS.history, envelope("entries", [history("existing-history")], 2)],
    ]);

    const preview = detectLegacyDesktopData(db as unknown as MinimalStorageDb);

    expect(preview.sources).toEqual([
      {
        type: "customers",
        records: 1,
        candidateCount: 1,
        duplicateCount: 1,
        rejected: 0,
        corrupt: false,
        destinationCorrupt: false,
      },
      {
        type: "quotes",
        records: 0,
        candidateCount: 0,
        duplicateCount: 0,
        rejected: 0,
        corrupt: false,
        destinationCorrupt: false,
      },
      {
        type: "history",
        records: 0,
        candidateCount: 0,
        duplicateCount: 1,
        rejected: 0,
        corrupt: false,
        destinationCorrupt: false,
      },
    ]);
    expect(preview.total).toBe(1);
    expect(preview.hasAny).toBe(true);
    expect(preview.blocked).toBe(false);
    expect(preview.blockReasons).toEqual([]);

    const handlers = new Map<
      string,
      (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
    >();
    const ipcMain = {
      handle(
        channel: string,
        listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
      ) {
        handlers.set(channel, listener);
      },
    } as Pick<IpcMain, "handle">;
    registerLegacyDesktopMigrationHandlers(
      ipcMain,
      { $client: db as unknown as MinimalStorageDb },
      () => {},
      profileDir,
    );

    expect(
      handlers.get(LEGACY_MIGRATION_CHANNELS.detect)!({} as IpcMainInvokeEvent),
    ).toEqual(preview);
  });

  it("imports a history entry with a complete calculation result and restorable snapshot", () => {
    db = resetDatabase([
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);

    expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
    const savedHistory = JSON.parse(
      allRows().find(({ key }) => key === PWLESS.history)!.value,
    ).state.entries;
    expect(savedHistory).toEqual([history("h1")]);
  });

  it.each(
    (["createdAt", "updatedAt"] as const).flatMap((field) =>
      [-1, 1.5, Number.MAX_SAFE_INTEGER + 1].map(
        (timestamp) => [field, timestamp] as const,
      ),
    ),
  )(
    "rejects customer %s timestamp %s before writes and preserves the source",
    (field, timestamp) => {
      const invalidCustomer = customer("c1");
      invalidCustomer[field] = timestamp;
      const source = envelope("customers", [invalidCustomer], 1);
      db = resetDatabase([[LEGACY.customers, source]]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        "[legacyMigration] refused (rejected_records:customers=1,quotes=0,history=0)",
      );
      expect(allRows()).toEqual(before);
      expect(legacyRows()).toEqual([
        { key: LEGACY.customers, value: source, updated_at: 1 },
      ]);
      expect(
        allRows().some(({ key }) =>
          Object.values(PWLESS).some(
            (destinationKey) => destinationKey === key,
          ),
        ),
      ).toBe(false);
    },
  );

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects history timestamp %s before writes and preserves the source",
    (timestamp) => {
      const invalidHistory = history("h1");
      invalidHistory.timestamp = timestamp;
      const source = envelope("entries", [invalidHistory], 2);
      db = resetDatabase([[LEGACY.history, source]]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        "[legacyMigration] refused (rejected_records:customers=0,quotes=0,history=1)",
      );
      expect(allRows()).toEqual(before);
      expect(legacyRows()).toEqual([
        { key: LEGACY.history, value: source, updated_at: 1 },
      ]);
      expect(
        allRows().some(({ key }) =>
          Object.values(PWLESS).some(
            (destinationKey) => destinationKey === key,
          ),
        ),
      ).toBe(false);
    },
  );

  it.each(
    (["createdAt", "updatedAt"] as const).flatMap((field) =>
      [0, Number.MAX_SAFE_INTEGER].map(
        (timestamp) => [field, timestamp] as const,
      ),
    ),
  )("imports customer %s timestamp boundary %s", (field, timestamp) => {
    const boundaryCustomer = customer("c1");
    boundaryCustomer[field] = timestamp;
    db = resetDatabase([
      [LEGACY.customers, envelope("customers", [boundaryCustomer], 1)],
    ]);

    expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
    const importedCustomer = JSON.parse(
      allRows().find(({ key }) => key === PWLESS.customers)!.value,
    ).state.customers[0];
    expect(importedCustomer).toEqual(boundaryCustomer);
  });

  it.each([0, Number.MAX_SAFE_INTEGER])(
    "imports history timestamp boundary %s",
    (timestamp) => {
      const boundaryHistory = history("h1");
      boundaryHistory.timestamp = timestamp;
      db = resetDatabase([
        [LEGACY.history, envelope("entries", [boundaryHistory], 2)],
      ]);

      expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
      const importedHistory = JSON.parse(
        allRows().find(({ key }) => key === PWLESS.history)!.value,
      ).state.entries[0];
      expect(importedHistory).toEqual(boundaryHistory);
    },
  );

  it.each([
    [
      "negative item quantity",
      (row: ReturnType<typeof quote>) => {
        row.items[0].quantity = -1;
      },
    ],
    [
      "zero item quantity",
      (row: ReturnType<typeof quote>) => {
        row.items[0].quantity = 0;
      },
    ],
    [
      "negative unit price",
      (row: ReturnType<typeof quote>) => {
        row.items[0].unitPrice = -1;
      },
    ],
    [
      "negative item total price",
      (row: ReturnType<typeof quote>) => {
        row.items[0].totalPrice = -1;
      },
    ],
    [
      "negative item discount",
      (row: ReturnType<typeof quote>) => {
        row.items[0].discountPercent = -1;
      },
    ],
    [
      "item discount above 100",
      (row: ReturnType<typeof quote>) => {
        row.items[0].discountPercent = 100.01;
      },
    ],
    [
      "negative global discount",
      (row: ReturnType<typeof quote>) => {
        row.globalDiscountPercent = -1;
      },
    ],
    [
      "global discount above 100",
      (row: ReturnType<typeof quote>) => {
        row.globalDiscountPercent = 100.01;
      },
    ],
    [
      "negative subtotal",
      (row: ReturnType<typeof quote>) => {
        row.subtotal = -1;
      },
    ],
    [
      "negative discount amount",
      (row: ReturnType<typeof quote>) => {
        row.discountAmount = -1;
      },
    ],
    [
      "negative total",
      (row: ReturnType<typeof quote>) => {
        row.total = -1;
      },
    ],
  ])(
    "rejects %s and aborts the complete migration without writes",
    (_reason, invalidate) => {
      const invalidQuote = quote("q1", 2, "c1", "h1");
      invalidate(invalidQuote);
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [
          LEGACY.quotes,
          envelope("quotes", [invalidQuote], 1, { nextNumber: 3 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        "[legacyMigration] refused (rejected_records:customers=0,quotes=1,history=0)",
      );
      expect(allRows()).toEqual(before);
      expect(
        allRows().some(({ key }) =>
          Object.values(PWLESS).some(
            (destinationKey) => destinationKey === key,
          ),
        ),
      ).toBe(false);
      expect(legacyRows()).toEqual(before);
    },
  );

  it.each([0, 100])(
    "imports quote quantity and price boundaries with %s-percent discounts",
    (discountPercent) => {
      const boundaryQuote = quote("q1", 2, "c1", "h1");
      boundaryQuote.items[0].quantity = 0.5;
      boundaryQuote.items[0].unitPrice = 0;
      boundaryQuote.items[0].totalPrice = 0;
      boundaryQuote.items[0].discountPercent = discountPercent;
      boundaryQuote.globalDiscountPercent = discountPercent;
      boundaryQuote.subtotal = 0;
      boundaryQuote.discountAmount = 0;
      boundaryQuote.total = 0;
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [
          LEGACY.quotes,
          envelope("quotes", [boundaryQuote], 1, { nextNumber: 3 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
      ]);

      expect(applyMigration().perType.quotes).toBe(1);
      const importedQuote = JSON.parse(
        allRows().find(({ key }) => key === PWLESS.quotes)!.value,
      ).state.quotes[0];
      expect(importedQuote).toEqual(boundaryQuote);
    },
  );

  it.each([
    ["createdAt", -1],
    ["createdAt", 1.5],
    ["createdAt", Number.MAX_SAFE_INTEGER + 1],
    ["updatedAt", -1],
    ["updatedAt", 1.5],
    ["updatedAt", Number.MAX_SAFE_INTEGER + 1],
  ] as const)(
    "rejects quote with invalid %s timestamp %s and aborts without writes",
    (field, timestamp) => {
      const invalidQuote = quote("q1", 2, "c1", "h1");
      invalidQuote[field] = timestamp;
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [
          LEGACY.quotes,
          envelope("quotes", [invalidQuote], 1, { nextNumber: 3 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
      ]);
      const before = allRows();

      expect(
        detectLegacyDesktopData(db as unknown as MinimalStorageDb),
      ).toMatchObject({
        blocked: true,
        blockReasons: ["rejected_records"],
        rejectedPerType: { customers: 0, quotes: 1, history: 0 },
      });
      expect(() => applyMigration()).toThrow(
        "[legacyMigration] refused (rejected_records:customers=0,quotes=1,history=0)",
      );
      expect(allRows()).toEqual(before);
      expect(legacyRows()).toEqual(before);
      expect(
        allRows().some(({ key }) =>
          Object.values(PWLESS).some(
            (destinationKey) => destinationKey === key,
          ),
        ),
      ).toBe(false);
    },
  );

  it.each([
    ["createdAt", 0],
    ["createdAt", Number.MAX_SAFE_INTEGER],
    ["updatedAt", 0],
    ["updatedAt", Number.MAX_SAFE_INTEGER],
  ] as const)(
    "imports quote with %s timestamp boundary %s",
    (field, timestamp) => {
      const boundaryQuote = quote("q1", 2, "c1", "h1");
      boundaryQuote[field] = timestamp;
      db = resetDatabase([
        [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
        [
          LEGACY.quotes,
          envelope("quotes", [boundaryQuote], 1, { nextNumber: 3 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
      ]);

      expect(applyMigration()).toMatchObject({ imported: 3, rejected: 0 });
      const importedQuote = JSON.parse(
        allRows().find(({ key }) => key === PWLESS.quotes)!.value,
      ).state.quotes[0];
      expect(importedQuote).toEqual(boundaryQuote);
    },
  );

  it.each([
    ["incomplete calculation result", { ...history("bad"), result: {} }],
    [
      "malformed restore snapshot",
      {
        ...history("bad"),
        snapshot: { ...calculationSnapshot(), fdmPrintParams: {} },
      },
    ],
  ])("rejects history with %s and counts it", (_reason, entry) => {
    db = resetDatabase([[LEGACY.history, envelope("entries", [entry], 2)]]);
    const before = allRows();

    expect(() => applyMigration()).toThrow(
      "[legacyMigration] refused (rejected_records:customers=0,quotes=0,history=1)",
    );
    expect(allRows()).toEqual(before);
    expect(allRows().some(({ key }) => key === PWLESS.history)).toBe(false);
    expect(legacyRows()).toHaveLength(1);
  });

  it("merges valid records, preserves relations and advances quote numbering", () => {
    db = resetDatabase([
      ...standardSeed(),
      [PWLESS.customers, envelope("customers", [customer("c2")], 1)],
      [
        PWLESS.quotes,
        envelope("quotes", [quote("q2", 9, "c2", "h0")], 1, {
          nextNumber: 1,
          searchQuery: "kept",
        }),
      ],
      [PWLESS.history, envelope("entries", [history("h0")], 2)],
    ]);
    const sourceBefore = legacyRows();

    const report = applyMigration();

    expect(report).toEqual({
      imported: 3,
      skipped: 0,
      rejected: 0,
      perType: { customers: 1, quotes: 1, history: 1 },
      rejectedPerType: { customers: 0, quotes: 0, history: 0 },
    });
    const savedQuoteState = JSON.parse(
      allRows().find(({ key }) => key === PWLESS.quotes)!.value,
    ).state;
    const importedQuote = savedQuoteState.quotes.find(
      (row: { id: string }) => row.id === "q1",
    );
    expect(importedQuote.number).toBe(2);
    expect(importedQuote.customerId).toBe("c1");
    expect(importedQuote.items[0].historyEntryId).toBe("h1");
    expect(savedQuoteState.nextNumber).toBe(10);
    expect(savedQuoteState.searchQuery).toBe("kept");
    expect(legacyRows()).toEqual(sourceBefore);
  });

  it("excludes duplicate-ID source quote numbers from the merged maximum", () => {
    db = resetDatabase([
      [PWLESS.customers, envelope("customers", [customer("c1")], 1)],
      [
        PWLESS.quotes,
        envelope("quotes", [quote("q1", 1, "c1", "h1")], 1, {
          nextNumber: 2,
        }),
      ],
      [PWLESS.history, envelope("entries", [history("h1")], 2)],
      [
        LEGACY.quotes,
        envelope(
          "quotes",
          [quote("q1", 50, "c1", "h1"), quote("q2", 2, "c1", "h1")],
          1,
          { nextNumber: 2 },
        ),
      ],
    ]);

    expect(applyMigration()).toMatchObject({ imported: 1, skipped: 1 });
    const savedQuoteState = JSON.parse(
      allRows().find(({ key }) => key === PWLESS.quotes)!.value,
    ).state;

    expect(savedQuoteState.quotes).toEqual([
      quote("q1", 1, "c1", "h1"),
      quote("q2", 2, "c1", "h1"),
    ]);
    expect(savedQuoteState.nextNumber).toBe(3);
  });

  it("preserves a higher persisted nextNumber and remains idempotent", () => {
    db = resetDatabase([
      [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
      [
        LEGACY.quotes,
        envelope("quotes", [quote("q1", 2, "c1", "h1")], 1, {
          nextNumber: 24,
        }),
      ],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);

    expect(applyMigration().imported).toBe(3);
    const before = allRows();
    expect(applyMigration().imported).toBe(0);
    expect(allRows()).toEqual(before);
    expect(
      JSON.parse(allRows().find(({ key }) => key === PWLESS.quotes)!.value)
        .state.nextNumber,
    ).toBe(24);
  });

  it.each([Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1, 1.5])(
    "refuses an exhausted or unsafe source quote counter %s without writes",
    (nextNumber) => {
      db = resetDatabase([
        ...standardSeed().filter(([key]) => key !== LEGACY.quotes),
        [
          LEGACY.quotes,
          envelope("quotes", [quote("q1", 2, "c1", "h1")], 1, {
            nextNumber,
          }),
        ],
        [PWLESS.customers, envelope("customers", [], 1)],
      ]);
      const before = allRows();

      expect(
        detectLegacyDesktopData(db as unknown as MinimalStorageDb),
      ).toMatchObject({
        blocked: true,
        blockReasons: ["quote_number_overflow"],
      });

      expect(() => applyMigration()).toThrow(/quote_number_overflow/);
      expect(allRows()).toEqual(before);
    },
  );

  it("refuses when the highest valid quote number leaves no safe next number", () => {
    db = resetDatabase([
      [LEGACY.customers, envelope("customers", [customer("c1")], 1)],
      [
        LEGACY.quotes,
        envelope(
          "quotes",
          [quote("q1", Number.MAX_SAFE_INTEGER - 1, "c1", "h1")],
          1,
          { nextNumber: Number.MAX_SAFE_INTEGER - 1 },
        ),
      ],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
      [PWLESS.customers, envelope("customers", [customer("existing")], 1)],
    ]);
    const before = allRows();

    expect(
      detectLegacyDesktopData(db as unknown as MinimalStorageDb),
    ).toMatchObject({
      blocked: true,
      blockReasons: ["quote_number_overflow"],
    });
    expect(() => applyMigration()).toThrow(/quote_number_overflow/);
    expect(allRows()).toEqual(before);
  });

  it("allows the last counter that can be incremented safely", () => {
    db = resetDatabase([
      [
        LEGACY.quotes,
        envelope("quotes", [], 1, { nextNumber: Number.MAX_SAFE_INTEGER - 1 }),
      ],
    ]);

    expect(applyMigration()).toMatchObject({ imported: 0, rejected: 0 });
    expect(
      JSON.parse(allRows().find(({ key }) => key === PWLESS.quotes)!.value)
        .state.nextNumber,
    ).toBe(Number.MAX_SAFE_INTEGER - 1);
  });

  it.each([
    ["malformed bytes", "{broken"],
    ["unsupported version", envelope("quotes", [], 99)],
    [
      "invalid record shape",
      envelope("quotes", [{ id: "broken", number: 1 }], 1),
    ],
  ])("aborts without writes when a destination has %s", (_reason, raw) => {
    db = resetDatabase([...standardSeed(), [PWLESS.quotes, raw]]);
    const before = allRows();

    expect(
      detectLegacyDesktopData(db as unknown as MinimalStorageDb),
    ).toMatchObject({
      blocked: true,
      blockReasons: ["destination_corrupt"],
      sources: [
        { type: "customers", destinationCorrupt: false },
        { type: "quotes", destinationCorrupt: true },
        { type: "history", destinationCorrupt: false },
      ],
    });
    expect(() => applyMigration()).toThrow(/destination/i);
    expect(allRows()).toEqual(before);
  });

  it("rolls back every destination write when the final storage write fails", () => {
    db = resetDatabase(standardSeed());
    db.exec(`
      CREATE TRIGGER reject_history_target
      BEFORE INSERT ON storage
      WHEN NEW.key = '${PWLESS.history}'
      BEGIN SELECT RAISE(ABORT, 'injected mid-migration failure'); END;
    `);
    const before = allRows();

    expect(() => applyMigration()).toThrow(/injected mid-migration failure/);
    expect(allRows()).toEqual(before);
  });

  it("aborts without writing when any source row or relation is rejected", () => {
    db = resetDatabase([
      [
        LEGACY.customers,
        envelope(
          "customers",
          [customer("c1"), customer("c1", "Duplicate"), customer("bad", " ")],
          1,
        ),
      ],
      [
        LEGACY.quotes,
        envelope(
          "quotes",
          [
            quote("q1", 1, "c1", "h1"),
            quote("duplicate-number", 1, "c1", "h1"),
            quote("orphan", 2, "missing-customer", "missing-history"),
          ],
          1,
          { nextNumber: 3 },
        ),
      ],
      [
        LEGACY.history,
        envelope(
          "entries",
          [history("h1"), { ...history("bad"), type: "unknown" }],
          2,
        ),
      ],
    ]);

    const before = allRows();
    expect(() => applyMigration()).toThrow(
      "[legacyMigration] refused (rejected_records:customers=2,quotes=1,history=1)",
    );
    expect(allRows()).toEqual(before);
    expect(legacyRows().length).toBe(3);
    expect(
      allRows().some(({ key }) =>
        Object.values(PWLESS).some((destinationKey) => destinationKey === key),
      ),
    ).toBe(false);
  });

  it("rejects repeated source IDs and aborts without changing source or destination", () => {
    db = resetDatabase([
      [
        LEGACY.customers,
        envelope(
          "customers",
          [
            customer("repeated"),
            customer("repeated", "Different"),
            customer("fresh"),
          ],
          1,
        ),
      ],
      [PWLESS.customers, envelope("customers", [customer("already-there")], 1)],
    ]);
    expect(
      detectLegacyDesktopData(db as unknown as MinimalStorageDb).sources[0],
    ).toMatchObject({ candidateCount: 2, duplicateCount: 0, rejected: 1 });
    const before = allRows();
    const sourceBefore = legacyRows();
    const destinationBefore = allRows().filter(({ key }) =>
      (Object.values(PWLESS) as string[]).includes(key),
    );

    expect(() => applyMigration()).toThrow(
      "[legacyMigration] refused (rejected_records:customers=1,quotes=0,history=0)",
    );
    expect(allRows()).toEqual(before);
    expect(legacyRows()).toEqual(sourceBefore);
    expect(
      allRows().filter(({ key }) =>
        (Object.values(PWLESS) as string[]).includes(key),
      ),
    ).toEqual(destinationBefore);
  });

  it("previews relations, duplicate quote numbers and repeated IDs as Apply does", () => {
    db = resetDatabase([
      [
        LEGACY.customers,
        envelope("customers", [customer("c1"), customer("c1", "Repeated")], 1),
      ],
      [
        LEGACY.quotes,
        envelope(
          "quotes",
          [
            quote("missing-customer", 1, "missing", "h1"),
            quote("missing-history", 2, "c1", "missing"),
            quote("number-first", 3, "c1", "h1"),
            quote("number-duplicate", 3, "c1", "h1"),
          ],
          1,
          { nextNumber: 4 },
        ),
      ],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);

    const preview = detectLegacyDesktopData(db as unknown as MinimalStorageDb);

    expect(preview).toMatchObject({
      blocked: true,
      blockReasons: ["rejected_records"],
      total: 5,
      hasAny: true,
      rejected: 2,
      rejectedPerType: { customers: 1, quotes: 1, history: 0 },
      sources: [
        {
          type: "customers",
          candidateCount: 1,
          duplicateCount: 0,
          rejected: 1,
        },
        { type: "quotes", candidateCount: 3, duplicateCount: 0, rejected: 1 },
        { type: "history", candidateCount: 1, duplicateCount: 0, rejected: 0 },
      ],
    });
    expect(() => applyMigration()).toThrow(
      "[legacyMigration] refused (rejected_records:customers=1,quotes=1,history=0)",
    );
  });

  it("aborts an unsupported source envelope before writing and reports only safe counts", () => {
    const source = envelope("customers", [customer("c1"), customer("c2")], 99);
    db = resetDatabase([[LEGACY.customers, source]]);

    expect(() => applyMigration()).toThrow(
      "[legacyMigration] refused (rejected_records:customers=2,quotes=0,history=0)",
    );
    expect(allRows()).toEqual([
      { key: LEGACY.customers, value: source, updated_at: 1 },
    ]);
  });

  it("accepts a missing customer relation when the quote has a valid snapshot", () => {
    const historicalQuote = {
      ...quote("q-snapshot", 1, "deleted-customer", "h1"),
      customerSnapshot: {
        name: "Historical customer",
        company: "Example Co.",
        email: "history@example.test",
        phone: "+1 555 0100",
      },
    };
    db = resetDatabase([
      [
        LEGACY.quotes,
        envelope("quotes", [historicalQuote], 1, { nextNumber: 2 }),
      ],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);

    const report = applyMigration();

    expect(report).toMatchObject({ imported: 2, rejected: 0 });
    const storedQuotes = JSON.parse(
      db.prepare("SELECT value FROM storage WHERE key = ?").get(PWLESS.quotes)
        ?.value as string,
    );
    expect(storedQuotes.state.quotes).toEqual([historicalQuote]);
  });

  it("allows a quote with missing customer and synthetic or deleted historyEntryId references", () => {
    const syntheticQuote = {
      ...quote("q-synthetic", 1, "deleted-customer", "quote_item_1"),
      items: [
        ...quote("q-synthetic", 1, "deleted-customer", "quote_item_1").items,
        {
          historyEntryId: "ab-baseline",
          name: "Baseline A/B",
          quantity: 1,
          unitPrice: 10,
          totalPrice: 10,
          discountPercent: 0,
        },
        {
          historyEntryId: "ab-current",
          name: "Current A/B",
          quantity: 1,
          unitPrice: 12,
          totalPrice: 12,
          discountPercent: 0,
        },
        {
          historyEntryId: "deleted-history-entry",
          name: "Deleted history item",
          quantity: 1,
          unitPrice: 5,
          totalPrice: 5,
          discountPercent: 0,
        },
      ],
    };
    db = resetDatabase([
      [
        LEGACY.quotes,
        envelope("quotes", [syntheticQuote], 1, { nextNumber: 2 }),
      ],
    ]);

    const preview = detectLegacyDesktopData(db as unknown as MinimalStorageDb);
    expect(preview).toMatchObject({
      blocked: false,
      blockReasons: [],
      total: 1,
      rejected: 0,
    });
    expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
    const storedQuotes = JSON.parse(
      db.prepare("SELECT value FROM storage WHERE key = ?").get(PWLESS.quotes)
        ?.value as string,
    );
    expect(storedQuotes.state.quotes).toEqual([syntheticQuote]);
  });

  it("does not treat duplicate quote.number values in destination as destinationCorrupt", () => {
    db = resetDatabase([
      [
        PWLESS.quotes,
        envelope(
          "quotes",
          [
            quote("dest-1", 1, "c1", "quote_item_1"),
            quote("dest-2", 1, "c1", "ab-baseline"),
          ],
          1,
          { nextNumber: 2 },
        ),
      ],
      [
        LEGACY.quotes,
        envelope("quotes", [quote("src-3", 2, "c1", "quote_item_2")], 1, {
          nextNumber: 3,
        }),
      ],
    ]);

    const preview = detectLegacyDesktopData(db as unknown as MinimalStorageDb);
    expect(preview).toMatchObject({
      blocked: false,
      blockReasons: [],
      total: 1,
      rejected: 0,
    });
    expect(preview.sources.find((s) => s.type === "quotes")).toMatchObject({
      destinationCorrupt: false,
      candidateCount: 1,
    });
    expect(applyMigration()).toMatchObject({ imported: 1, rejected: 0 });
  });

  it("rejects an orphan quote when its customer snapshot has the wrong shape", () => {
    const historicalQuote = {
      ...quote("q-invalid-snapshot", 1, "deleted-customer", "h1"),
      customerSnapshot: { name: "Historical customer", email: 42 },
    };
    db = resetDatabase([
      [
        LEGACY.quotes,
        envelope("quotes", [historicalQuote], 1, { nextNumber: 2 }),
      ],
      [LEGACY.history, envelope("entries", [history("h1")], 2)],
    ]);
    const before = allRows();

    expect(() => applyMigration()).toThrow(
      "[legacyMigration] refused (rejected_records:customers=0,quotes=1,history=0)",
    );
    expect(allRows()).toEqual(before);
  });

  it.each(["", "  \t\n  "])(
    "rejects an orphan quote with an empty customer snapshot name (%j)",
    (name) => {
      const historicalQuote = {
        ...quote("q-empty-snapshot", 1, "deleted-customer", "h1"),
        customerSnapshot: { name },
      };
      db = resetDatabase([
        [
          LEGACY.quotes,
          envelope("quotes", [historicalQuote], 1, { nextNumber: 2 }),
        ],
        [LEGACY.history, envelope("entries", [history("h1")], 2)],
      ]);
      const before = allRows();

      expect(() => applyMigration()).toThrow(
        "[legacyMigration] refused (rejected_records:customers=0,quotes=1,history=0)",
      );
      expect(allRows()).toEqual(before);
    },
  );

  it("enforces rejection policy when apply is called through main-process IPC", () => {
    const source = envelope(
      "customers",
      [customer("sensitive-placeholder", " ")],
      1,
    );
    db = resetDatabase([[LEGACY.customers, source]]);
    const handlers = new Map<
      string,
      (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
    >();
    const ipcMain = {
      handle(
        channel: string,
        listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
      ) {
        handlers.set(channel, listener);
      },
    } as Pick<IpcMain, "handle">;
    registerLegacyDesktopMigrationHandlers(
      ipcMain,
      { $client: db as unknown as MinimalStorageDb },
      () => {},
      profileDir,
    );
    const before = allRows();

    let safeMessage = "";
    try {
      handlers.get(LEGACY_MIGRATION_CHANNELS.apply)!({} as IpcMainInvokeEvent);
    } catch (error) {
      safeMessage = error instanceof Error ? error.message : "";
    }
    expect(safeMessage).toBe(
      "[legacyMigration] refused (rejected_records:customers=1,quotes=0,history=0)",
    );
    expect(safeMessage).not.toContain("sensitive-placeholder");
    expect(allRows()).toEqual(before);
    expect(
      allRows().some(({ key }) =>
        Object.values(PWLESS).some((destinationKey) => destinationKey === key),
      ),
    ).toBe(false);
  });

  it("blocks rather than guesses when normalized or opaque PII tables contain rows", () => {
    db = resetDatabase(standardSeed());
    db.prepare("INSERT INTO customers (id) VALUES (?)").run("normalized-row");
    db.prepare("INSERT INTO legacy_residue (id) VALUES (?)").run("opaque-row");
    const before = allRows();

    expect(
      detectLegacyDesktopData(db as unknown as MinimalStorageDb)
        .unmigratedTables,
    ).toEqual([
      { table: "customers", records: 1 },
      { table: "legacy_residue", records: 1 },
    ]);
    expect(() => applyMigration()).toThrow(/unmigrated_data_present/);
    expect(allRows()).toEqual(before);
    expect(allRows().some(({ key }) => key === PWLESS.customers)).toBe(false);
  });

  it("refuses apply under an unreadable erasure lock before writing", () => {
    db = resetDatabase(standardSeed());
    fs.writeFileSync(newPiiErasureJournalPath(profileDir), "{broken");
    const handlers = new Map<
      string,
      (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
    >();
    const ipcMain = {
      handle(
        channel: string,
        listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
      ) {
        handlers.set(channel, listener);
      },
    } as Pick<IpcMain, "handle">;
    registerLegacyDesktopMigrationHandlers(
      ipcMain,
      { $client: db as unknown as MinimalStorageDb },
      () => {},
      profileDir,
    );
    const before = allRows();

    const preview = handlers.get(LEGACY_MIGRATION_CHANNELS.detect)!(
      {} as IpcMainInvokeEvent,
    ) as ReturnType<typeof detectLegacyDesktopData>;
    expect(preview.blocked).toBe(true);
    expect(
      preview.blockReasons.some((reason) =>
        reason.startsWith("deletion_lock_"),
      ),
    ).toBe(true);
    expect(() =>
      handlers.get(LEGACY_MIGRATION_CHANNELS.apply)!({} as IpcMainInvokeEvent),
    ).toThrow(/lock/i);
    expect(allRows()).toEqual(before);
  });

  it("does not let an unvalidated legacy withdrawal journal create an irreversible PII lock", () => {
    db = resetDatabase(standardSeed());
    requestWithdrawal(profileDir, {
      requestId: "req-1",
      profile: "test-profile",
      targets: [{ surface: "sqlite_storage_table", id: LEGACY.customers }],
      receiptId: "receipt-1",
      nonce: "nonce-1",
      issuedAt: "2026-10-01T00:00:00.000Z",
      expiresAt: "2026-10-02T00:00:00.000Z",
    });
    expect(() => applyMigration()).not.toThrow();
  });

  it("refuses apply under a valid pending PII-erasure lock before writing", () => {
    db = resetDatabase(standardSeed());
    requestNewPiiErasure(
      profileDir,
      "c".repeat(64),
      new Date("2026-10-01T00:00:00.000Z"),
    );
    const before = allRows();

    expect(() => applyMigration()).toThrow(/deletion_lock_active/);
    expect(allRows()).toEqual(before);
  });
});
