import { describe, it, expect } from "vitest";
import {
  extrusionCrossSectionAreaMm2,
  calculateVolumetricFlow,
  compareVolumetricFlows,
} from "@/shared/lib/volumetricFlow";

describe("extrusionCrossSectionAreaMm2", () => {
  it("computes the Slic3r rounded-rectangle cross-section area", () => {
    // 0.45 mm width, 0.20 mm height:
    // 0.20 * (0.45 - 0.20) + pi * 0.20^2 / 4 = 0.05 + 0.0314159 = 0.0814159 mm^2
    expect(extrusionCrossSectionAreaMm2(0.45, 0.2)).toBeCloseTo(0.081416, 5);
  });

  it("handles w === h (circular cross-section)", () => {
    const area = extrusionCrossSectionAreaMm2(0.2, 0.2);
    expect(area).toBeCloseTo((Math.PI * 0.2 * 0.2) / 4, 6);
  });

  it.each([
    ["width < height", 0.15, 0.2],
    ["zero width", 0, 0.2],
    ["zero height", 0.45, 0],
    ["negative height", 0.45, -0.2],
    ["NaN width", Number.NaN, 0.2],
  ])("returns 0 for invalid geometry (%s)", (_label, w, h) => {
    expect(extrusionCrossSectionAreaMm2(w, h)).toBe(0);
  });
});

describe("calculateVolumetricFlow", () => {
  it("matches the documented filamentcalcs worked example", () => {
    const r = calculateVolumetricFlow({
      lineWidthMm: 0.45,
      layerHeightMm: 0.2,
      speedMmPerSec: 150,
      maxVolumetricFlowMm3PerSec: 12,
    });
    expect(r.requiredFlowMm3PerSec).toBeCloseTo(12.21, 2);
    expect(r.speedCeilingMmPerSec).toBeCloseTo(147.39, 1);
    expect(r.effectiveSpeedMmPerSec).toBeCloseTo(147.39, 1);
    expect(r.isFlowLimited).toBe(true);
    expect(r.flowUtilizationPercent).toBeGreaterThan(100);
  });

  it("reports non-limited flow when speed stays under ceiling", () => {
    const r = calculateVolumetricFlow({
      lineWidthMm: 0.45,
      layerHeightMm: 0.2,
      speedMmPerSec: 100,
      maxVolumetricFlowMm3PerSec: 12,
    });
    expect(r.isFlowLimited).toBe(false);
    expect(r.effectiveSpeedMmPerSec).toBe(100);
    expect(r.flowUtilizationPercent).toBeLessThan(100);
  });

  it("returns null ceiling when maxVolumetricFlowMm3PerSec is omitted", () => {
    const r = calculateVolumetricFlow({
      lineWidthMm: 0.45,
      layerHeightMm: 0.2,
      speedMmPerSec: 100,
    });
    expect(r.speedCeilingMmPerSec).toBeNull();
    expect(r.flowUtilizationPercent).toBeNull();
    expect(r.isFlowLimited).toBe(false);
    expect(r.effectiveSpeedMmPerSec).toBe(100);
  });
});

describe("compareVolumetricFlows", () => {
  it("computes deltas when raising layer height from 0.20 to 0.30 mm", () => {
    const cmp = compareVolumetricFlows(
      {
        lineWidthMm: 0.45,
        layerHeightMm: 0.2,
        speedMmPerSec: 150,
        maxVolumetricFlowMm3PerSec: 12,
      },
      {
        lineWidthMm: 0.45,
        layerHeightMm: 0.3,
        speedMmPerSec: 150,
        maxVolumetricFlowMm3PerSec: 12,
      },
    );
    expect(cmp.baseline.requiredFlowMm3PerSec).toBeCloseTo(12.21, 2);
    expect(cmp.candidate.requiredFlowMm3PerSec).toBeCloseTo(17.35, 2);
    expect(cmp.candidate.speedCeilingMmPerSec).toBeCloseTo(103.73, 1);
    expect(cmp.flowDeltaMm3PerSec).toBeGreaterThan(5);
    expect(cmp.effectiveSpeedDeltaMmPerSec).toBeLessThan(0);
  });
});
