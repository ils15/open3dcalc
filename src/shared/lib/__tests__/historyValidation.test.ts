import { describe, expect, it } from "vitest";
import { DEMO_HISTORY_SEEDS } from "../demoDataset";
import {
  isValidCalculationSnapshot,
  isValidCalculationResult,
  isValidHistorySnapshotForRecord,
} from "../historyValidation";

const validSnapshot = DEMO_HISTORY_SEEDS[0].snapshot;

describe("isValidCalculationSnapshot", () => {
  it("accepts the complete shared snapshot fixture", () => {
    expect(isValidCalculationSnapshot(validSnapshot)).toBe(true);
  });

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects unsafe snapshot timestamps (%s)",
    (timestamp) => {
      expect(isValidCalculationSnapshot({ ...validSnapshot, timestamp })).toBe(
        false,
      );
    },
  );

  it("requires a history record and its snapshot to share type while allowing distinct snapshot ids from JSON import", () => {
    const snapshot = { ...validSnapshot, id: "history-record-1", type: "fdm" };

    expect(
      isValidHistorySnapshotForRecord(snapshot, "history-record-1", "fdm"),
    ).toBe(true);
    // historyStore.importJson can assign/regenerate entry.id independently of snapshot.id.
    expect(
      isValidHistorySnapshotForRecord(snapshot, "other-record", "fdm"),
    ).toBe(true);
    expect(
      isValidHistorySnapshotForRecord(snapshot, "history-record-1", "resin"),
    ).toBe(false);
    expect(isValidHistorySnapshotForRecord(snapshot, "", "fdm")).toBe(false);
  });

  it("accepts partial v1.14 and v2.0.x legacy snapshots and preserves unknown fields", () => {
    const legacyFdmSnapshot = {
      id: "legacy-fdm-1",
      timestamp: 1_700_000_000_000,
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
      fdmLabor: {
        enabled: true,
        setupTimeMinutes: 30,
      },
      fdmSales: {
        packagingCost: 2,
        profitMarginPercent: 50,
      },
      legacyExtraFlag: "kept",
      results: {
        totalCost: 25,
        sellPrice: 50,
        profit: 25,
        legacyResultTag: "kept",
      },
    };

    expect(isValidCalculationSnapshot(legacyFdmSnapshot)).toBe(true);
    expect(
      isValidHistorySnapshotForRecord(
        legacyFdmSnapshot,
        "imported-entry-1",
        "fdm",
      ),
    ).toBe(true);
    expect(legacyFdmSnapshot.legacyExtraFlag).toBe("kept");
  });

  it("rejects malformed snapshots with empty slices or invalid field types", () => {
    expect(isValidCalculationSnapshot({})).toBe(false);
    expect(
      isValidCalculationSnapshot({ ...validSnapshot, fdmPrintParams: {} }),
    ).toBe(false);
    expect(
      isValidCalculationSnapshot({
        ...validSnapshot,
        fdmMaterial: { ...validSnapshot.fdmMaterial, weightUsed: "48" },
      }),
    ).toBe(false);
  });
});

describe("isValidCalculationResult", () => {
  const validResult = validSnapshot.results;
  const legacyResult = { ...validResult };
  delete legacyResult.profitPerHour;
  delete legacyResult.totalHoursForProfit;

  it("accepts the shared calculation result fixture", () => {
    expect(isValidCalculationResult(validResult)).toBe(true);
  });

  it("keeps optional legacy result fields optional and accepts partial cost fields", () => {
    expect(isValidCalculationResult(legacyResult)).toBe(true);
    expect(
      isValidCalculationResult({
        totalCost: 12.5,
        sellPrice: 25,
        materialCost: 8,
        unknownLegacyField: true,
      }),
    ).toBe(true);
  });

  it("rejects empty or invalid-type results", () => {
    expect(isValidCalculationResult({})).toBe(false);
    expect(
      isValidCalculationResult({
        totalCost: 10,
        sellPrice: 20,
        materialCost: "bad",
      }),
    ).toBe(false);
  });

  it.each(["totalCost", "sellPrice"] as const)(
    "rejects a negative %s without requiring optional fields",
    (field) => {
      expect(
        isValidCalculationResult({ ...legacyResult, [field]: -0.01 }),
      ).toBe(false);
    },
  );
});
