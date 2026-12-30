import { describe, expect, it } from "vitest";

import { compareMarketplaceProfits } from "@/shared/lib/compareMarketplaces";
import { marketplaces } from "@/shared/lib/marketplace";
import { markupAfterDiscount } from "@/shared/lib/volumeDiscount";
import { useCalculatorStore } from "../calculatorStore";
import { computeStoreResults } from "../calculatorStore.compute";
import type { ComputeStoreInput } from "../calculatorStore.types";

const initial = useCalculatorStore.getInitialState();

function input(over: Partial<ComputeStoreInput> = {}): ComputeStoreInput {
  return {
    ...initial,
    fdmLabor: {
      ...initial.fdmLabor,
      enabled: true,
      setupTimeMinutes: 60,
      postProcessingTimeMinutes: 30,
      hourlyRate: 40,
    },
    resinLabor: {
      ...initial.resinLabor,
      enabled: true,
      setupTimeMinutes: 60,
      postProcessingTimeMinutes: 30,
      hourlyRate: 40,
    },
    ...over,
  };
}

const tiers = [
  { minQuantity: 5, discountPercent: 5 },
  { minQuantity: 10, discountPercent: 10 },
];

describe.each(["fdm", "resin"] as const)("quantity discount on %s", (tab) => {
  const key = tab === "fdm" ? "fdmSales" : "resinSales";
  const withSwitch = (quantity: number, extra = {}) =>
    input({
      activeTab: tab,
      quantity,
      [key]: {
        ...initial[key],
        taxPercent: 6,
        marketplaceFeePercent: 14,
        marketplaceFeeFixed: 4,
        profitMarginPercent: 100,
        volumeDiscounts: tiers,
        volumeDiscountOnPrice: true,
        ...extra,
      },
    });

  it("changes nothing for one part", () => {
    expect(computeStoreResults(withSwitch(1))).toEqual(
      computeStoreResults(withSwitch(1, { volumeDiscountOnPrice: false })),
    );
  });

  it("shares only the setup hour and takes the tier off the price", () => {
    const one = computeStoreResults(withSwitch(1));
    const ten = computeStoreResults(withSwitch(10));
    // 60 min at R$ 40/h: R$ 40 for one part, R$ 4 for each of ten.
    expect(ten.totalCost).toBeCloseTo(one.totalCost - 36, 6);
    // cost x markup x 90% + fixed fee, grossed up by 20% of fees
    expect(ten.sellPrice).toBeCloseTo((ten.totalCost * 2 * 0.9 + 4) / 0.8, 6);
  });

  it("reports a profit and margin that add up", () => {
    const r = computeStoreResults(withSwitch(10));
    expect(r.profit).toBeCloseTo(
      r.sellPrice - r.totalCost - r.taxAmount - r.marketplaceFee,
      6,
    );
    expect(r.profit).toBeCloseTo(r.totalCost * 0.8, 6);
    expect(r.targetMarginPercent).toBeCloseTo(80, 6);
    expect(r.breakEvenPrice).toBe(r.totalCost);
    expect(r.actualMargin).toBeCloseTo((r.profit / r.sellPrice) * 100, 6);
  });

  it("follows the hourly rate the owner sets", () => {
    const base = withSwitch(10);
    const labor = tab === "fdm" ? "fdmLabor" : "resinLabor";
    const dearer = computeStoreResults({
      ...base,
      [labor]: { ...base[labor], hourlyRate: 80 },
    });
    expect(dearer.sellPrice).toBeGreaterThan(
      computeStoreResults(base).sellPrice,
    );
  });

  it("matches the price shown by the marketplace comparison", () => {
    const channel = marketplaces.find((m) => m.id === "mercadolivre")!;
    const state = withSwitch(10, {
      marketplaceFeePercent: channel.feePercent,
      marketplaceFeeFixed: channel.feeFixed,
    });
    const result = computeStoreResults(state);
    const [row] = compareMarketplaceProfits({
      totalCost: result.totalCost,
      marginPercent: markupAfterDiscount(state[key], state.quantity),
      taxPercent: 6,
      marketplaces: [channel],
    });
    expect(row.sellPrice).toBeCloseTo(result.sellPrice, 6);
    expect(row.netProfit).toBeCloseTo(result.profit, 6);
  });
});

describe.each(["fdm", "resin"] as const)("fixed cost on %s", (tab) => {
  const key = tab === "fdm" ? "fdmMachine" : "resinMachine";
  const machineCost = (machineOn: boolean, fixedOn: boolean) =>
    computeStoreResults(
      input({
        activeTab: tab,
        [key]: { ...initial[key], enabled: machineOn },
        fixedCosts: {
          enabled: fixedOn,
          monthlyCost: 320,
          monthlyPrintHours: 160,
        },
      }),
    ).machineCost;

  it("is still charged with the machine cost switched off", () => {
    expect(machineCost(false, false)).toBe(0);
    expect(machineCost(false, true)).toBeCloseTo(
      machineCost(true, true) - machineCost(true, false),
      6,
    );
    expect(machineCost(false, true)).toBeGreaterThan(0);
  });
});
