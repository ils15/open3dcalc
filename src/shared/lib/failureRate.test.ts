import { describe, it, expect } from "vitest";
import {
  geometricFailureMultiplier,
  compareFailureModels,
  calculateFailureRate,
} from "@/shared/lib/failureRate";

describe("geometricFailureMultiplier", () => {
  it("matches expected attempts per success at 10% and 25%", () => {
    expect(geometricFailureMultiplier(0)).toBe(1);
    expect(geometricFailureMultiplier(10)).toBeCloseTo(1 / 0.9, 6);
    expect(geometricFailureMultiplier(25)).toBeCloseTo(1 / 0.75, 6);
  });

  it("returns null at or above 100% failure rate", () => {
    expect(geometricFailureMultiplier(100)).toBeNull();
    expect(geometricFailureMultiplier(120)).toBeNull();
  });

  it("returns 1 for negative or non-finite rates", () => {
    expect(geometricFailureMultiplier(-5)).toBe(1);
    expect(geometricFailureMultiplier(Number.NaN)).toBe(1);
  });
});

describe("compareFailureModels", () => {
  it("shows the underestimation gap between linear (1+p) and geometric (1/(1-p))", () => {
    const cmp = compareFailureModels(20);
    expect(cmp.linearMultiplier).toBe(1.2);
    expect(cmp.geometricMultiplier).toBe(1.25);
    expect(cmp.linearSurchargePercent).toBe(20);
    expect(cmp.geometricSurchargePercent).toBe(25);
    expect(cmp.multiplierDelta).toBe(0.05);
  });
});

describe("calculateFailureRate", () => {
  it("returns no_data when there are zero recorded attempts", () => {
    const r = calculateFailureRate({ successfulPrints: 0, failedPrints: 0 });
    expect(r.failureRatePercent).toBeNull();
    expect(r.expectedAttemptsPerSuccess).toBeNull();
    expect(r.reviewBucket).toBe("no_data");
  });

  it("computes observed rate, waste grams, cost, and bucket", () => {
    const r = calculateFailureRate({
      successfulPrints: 9,
      failedPrints: 1,
      avgGramsPerFailure: 50,
      filamentCostPerKg: 20,
    });
    expect(r.totalAttempts).toBe(10);
    expect(r.failureRatePercent).toBe(10);
    expect(r.wastedGrams).toBe(50);
    expect(r.wastedMaterialCost).toBe(1);
    expect(r.expectedAttemptsPerSuccess).toBeCloseTo(1.1111, 4);
    expect(r.reviewBucket).toBe("between_10_and_20");
  });

  it("handles 0% observed failure rate across valid attempts", () => {
    const r = calculateFailureRate({ successfulPrints: 12, failedPrints: 0 });
    expect(r.failureRatePercent).toBe(0);
    expect(r.expectedAttemptsPerSuccess).toBe(1);
    expect(r.reviewBucket).toBe("under_5");
  });

  it("classifies descriptive review buckets", () => {
    expect(
      calculateFailureRate({ successfulPrints: 94, failedPrints: 6 })
        .reviewBucket,
    ).toBe("between_5_and_10");
    expect(
      calculateFailureRate({ successfulPrints: 4, failedPrints: 1 })
        .reviewBucket,
    ).toBe("20_or_more");
  });
});
