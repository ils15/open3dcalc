import { describe, it, expect } from "vitest";
import { computeMultiMaterialBreakdown } from "@/shared/lib/multiMaterial";

describe("computeMultiMaterialBreakdown (Phase 7m M2–M7)", () => {
  it("treats single-material as the degenerate N=1 case with homogeneous costPerGram", () => {
    const res = computeMultiMaterialBreakdown({
      system: "generic",
      batchQuantity: 1,
      materials: [
        {
          id: "pla-black",
          label: "PLA Black",
          spoolId: "spool-1",
          partWeightGrams: 100,
          costPerKg: 120,
          weightOrigin: "slicer",
        },
      ],
    });
    expect(res.valid).toBe(true);
    expect(res.homogeneousCostPerGram).toBe(0.12);
    expect(res.partWeightPerUnitGrams).toBe(100);
    expect(res.partMaterialCostPerUnit).toBe(12);
    expect(res.totalMaterialCostPerUnit).toBe(12);
    expect(res.spoolDeductions).toEqual([
      { spoolId: "spool-1", totalGrams: 100, materialIds: ["pla-black"] },
    ]);
  });

  it("separates purge waste from part weight, dilutes by batch, and nulls homogeneous costPerGram when N>1", () => {
    const res = computeMultiMaterialBreakdown({
      system: "ams",
      batchQuantity: 4,
      materials: [
        {
          id: "slot-1",
          label: "PLA Black",
          spoolId: "spool-blk",
          partWeightGrams: 40,
          costPerKg: 100,
          weightOrigin: "slicer",
        },
        {
          id: "slot-2",
          label: "PLA White",
          spoolId: "spool-wht",
          partWeightGrams: 10,
          costPerKg: 150,
          weightOrigin: "slicer",
        },
      ],
      purge: {
        plateFlushGrams: 60,
        plateTowerGrams: 20,
        purgeIntoInfill: true,
        transitionCount: 80,
        wasteCostPerKg: 100,
      },
      time: {
        multiColorHours: 6,
        singleColorBaselineHours: 4,
      },
    });

    expect(res.valid).toBe(true);
    expect(res.homogeneousCostPerGram).toBeNull();
    expect(res.partWeightPerUnitGrams).toBe(50);
    expect(res.partMaterialCostPerUnit).toBe(5.5); // 4.0 + 1.5
    expect(res.plateWasteGrams).toBe(80);
    expect(res.wastePerUnitGrams).toBe(20);
    expect(res.wasteCostPerUnit).toBe(2);
    expect(res.totalFilamentPerUnitGrams).toBe(70);
    expect(res.totalMaterialCostPerUnit).toBe(7.5);
    expect(res.timeOverhead).toEqual({
      multiColorHours: 6,
      singleColorBaselineHours: 4,
      overheadHours: 2,
      overheadPercent: 50,
    });
    expect(res.spoolDeductions).toEqual([
      { spoolId: "spool-blk", totalGrams: 160, materialIds: ["slot-1"] },
      { spoolId: "spool-wht", totalGrams: 40, materialIds: ["slot-2"] },
    ]);
  });

  it("groups multiple slots sharing the same physical spool (M6)", () => {
    const res = computeMultiMaterialBreakdown({
      system: "cfs",
      batchQuantity: 2,
      materials: [
        {
          id: "slot-1",
          label: "Black A",
          spoolId: "spool-blk",
          partWeightGrams: 20,
          costPerKg: 100,
          weightOrigin: "slicer",
        },
        {
          id: "slot-2",
          label: "Black B",
          spoolId: "spool-blk",
          partWeightGrams: 15,
          costPerKg: 100,
          weightOrigin: "slicer",
        },
      ],
    });
    expect(res.spoolDeductions).toEqual([
      {
        spoolId: "spool-blk",
        totalGrams: 70,
        materialIds: ["slot-1", "slot-2"],
      },
    ]);
  });

  it("reports validation errors instead of coercing incomplete data to zero (M3)", () => {
    const res = computeMultiMaterialBreakdown({
      system: "ace2",
      batchQuantity: 1,
      materials: [
        {
          id: "bad-slot",
          label: "Bad",
          partWeightGrams: Number.NaN,
          costPerKg: 100,
          weightOrigin: "manual",
        },
      ],
    });
    expect(res.valid).toBe(false);
    expect(res.validationErrors.length).toBeGreaterThan(0);
  });

  it("flags an empty materials array as invalid", () => {
    const res = computeMultiMaterialBreakdown({
      system: "mmu",
      batchQuantity: 1,
      materials: [],
    });
    expect(res.valid).toBe(false);
    expect(res.validationErrors).toContain(
      "materials must contain at least one entry",
    );
  });
});
