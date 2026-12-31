import { describe, it, expect } from "vitest";
import {
  NAMED_MATERIAL_TDS,
  getNamedTdsForFamily,
} from "@/shared/lib/materialTds";

describe("materialTds", () => {
  it("every entry names an exact product, TDS revision, and source", () => {
    expect(NAMED_MATERIAL_TDS.length).toBeGreaterThanOrEqual(5);
    for (const entry of NAMED_MATERIAL_TDS) {
      expect(entry.productName.trim().length).toBeGreaterThan(3);
      expect(entry.tdsRevision.trim().length).toBeGreaterThan(2);
      expect(entry.source.trim().length).toBeGreaterThan(5);
      expect(entry.materialFamilyId.trim().length).toBeGreaterThan(1);
    }
  });

  it("filters TDS entries by material family id (case-insensitive)", () => {
    const petg = getNamedTdsForFamily("PETG");
    expect(petg.length).toBeGreaterThanOrEqual(2);
    expect(petg.every((e) => e.materialFamilyId === "petg")).toBe(true);
    expect(getNamedTdsForFamily("unknown-polymer")).toEqual([]);
    expect(getNamedTdsForFamily(undefined)).toEqual([]);
  });
});
