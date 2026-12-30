import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { CalculationResult, SalesParameters } from "@/shared/types";
import type { SellPriceOverrideResult } from "@/shared/lib/sellPriceOverride";
import { reverseFromSellPrice } from "@/shared/lib/sellPriceOverride";

/**
 * Which calculator tab the breakdown refers to. Mirrors the store's
 * `activeTab` union so this hook stays free of store coupling.
 */
export type CalculatorTab = "fdm" | "resin";

/** Stable semantic cost groups used by token-aware presentation surfaces. */
export type CostCategory =
  "filament" | "energy" | "machine" | "labor" | "failure" | "other";

/** One slice of the cost-distribution chart. */
export interface CostSegment {
  /** Already-translated label (chart + legend text). */
  readonly name: string;
  readonly value: number;
  /** Stable category used by the UI to resolve its design-token color. */
  readonly category: CostCategory;
  /** Share of `totalCost` in percent; 0 when the total is not positive. */
  readonly pct: number;
}

/** Marketplace + tax portion of the sell price. */
export interface FeeBreakdown {
  readonly taxAmount: number;
  readonly marketplaceFee: number;
  readonly total: number;
  /** True when the result carries a tax amount (drives the hero footnote). */
  readonly hasFees: boolean;
  /** True when taxPercent + marketplaceFeePercent >= 100%. */
  readonly feesConsumePrice?: boolean;
  /** Combined tax + marketplace fee percentage. */
  readonly totalFeePercent?: number;
}

/** Billable-time view of the result. */
export interface TimeMetrics {
  /**
   * Estimated print time in hours. `estimatedPrintTime` is already hours
   * (`calculator.ts` copies it from `print.printTimeHours`), so this is a
   * pass-through: dividing it by 60 again would be a 60x error.
   */
  readonly estimatedHours: number;
  /** `totalHoursForProfit`: print + post + setup hours. */
  readonly billableHours: number;
  readonly profitPerHour: number;
}

/** Full financial decomposition consumed by the results cards. */
export interface FinancialBreakdown {
  readonly chartData: readonly CostSegment[];
  /** Result paths whose cost values cannot be safely charted. */
  readonly invalidSegmentPaths: readonly string[];
  readonly overrideCalc: SellPriceOverrideResult | null;
  readonly displaySellPrice: number;
  /** Markup target from the calculation result, shown even without an override. */
  readonly targetMarkupPercent?: number;
  readonly displayProfit: number;
  readonly breakEvenPrice: number;
  /** Production cost before fees and profit (0 when there is no result). */
  readonly totalCost: number;
  /** Material cost normalized per gram, for the per-gram sub-label. */
  readonly costPerGram: number;
  readonly fees: FeeBreakdown;
  readonly time: TimeMetrics;
  readonly isFDM: boolean;
}

/** Inputs for {@link useFinancialBreakdown}. */
export interface FinancialBreakdownInput {
  readonly result: CalculationResult | null;
  readonly activeTab: CalculatorTab;
  /** Display-local sell-price override, or `null` for the calculated price. */
  readonly sellOverride: number | null;
  readonly fdmSales: SalesParameters;
  readonly resinSales: SalesParameters;
}

/** Segments at or below this value are hidden from the chart (matches UI). */
const SEGMENT_MIN_VALUE = 0.01;

/**
 * Builds the ordered, filtered cost-distribution segments.
 *
 * "Material" and "Hardware" are left untranslated to preserve the existing
 * chart rendering; every other label goes through `calc.chartLabels.*`.
 */
function buildChartSegments(
  result: CalculationResult,
  t: (key: string) => string,
): {
  readonly segments: CostSegment[];
  readonly invalidSegmentPaths: string[];
} {
  const total = result.totalCost;
  const invalidSegmentPaths: string[] = [];
  const raw: ReadonlyArray<
    readonly [path: string, name: string, value: number, category: CostCategory]
  > = [
    ["results.materialCost", "Material", result.materialCost, "filament"],
    [
      "results.energyCost",
      t("calc.chartLabels.energy"),
      result.energyCost,
      "energy",
    ],
    [
      "results.machineCost",
      t("calc.chartLabels.machine"),
      result.machineCost,
      "machine",
    ],
    ["results.hardwareCost", "Hardware", result.hardwareCost, "other"],
    [
      "results.postProcessingCost",
      t("calc.chartLabels.finishing"),
      result.postProcessingCost,
      "other",
    ],
    [
      "results.consumablesCost",
      t("calc.chartLabels.consumables"),
      result.consumablesCost,
      "other",
    ],
    [
      "results.softwareCost",
      t("calc.chartLabels.software"),
      result.softwareCost,
      "other",
    ],
    [
      "results.laborCost",
      t("calc.chartLabels.labor"),
      result.laborCost,
      "labor",
    ],
    [
      "results.failureCost",
      t("calc.chartLabels.failure"),
      result.failureCost,
      "failure",
    ],
    [
      "results.extrasCost",
      t("calc.chartLabels.extras"),
      result.extrasCost,
      "other",
    ],
  ];

  if (!Number.isFinite(total) || total < 0) {
    invalidSegmentPaths.push("results.totalCost");
  }

  const segments = raw.flatMap(([path, name, value, category]) => {
    if (!Number.isFinite(value) || value < 0) {
      invalidSegmentPaths.push(path);
      return [];
    }
    if (value <= SEGMENT_MIN_VALUE) return [];

    return [
      {
        name,
        value,
        category,
        pct: total > 0 ? (value / total) * 100 : 0,
      },
    ];
  });

  return { segments, invalidSegmentPaths };
}

/**
 * Pure financial decomposition of a calculator result.
 *
 * Computes everything the results cards render — cost-distribution segments,
 * the display-local sell-price override re-derivation, fee totals and
 * billable-time metrics — from the {@link CalculationResult} plus the active
 * tab's sales parameters. No JSX, no side effects, no store access: callers
 * own the inputs, which keeps the unit under test deterministic.
 *
 * Returns a null-safe breakdown when `result` is absent so callers can call
 * this hook unconditionally (React rules of hooks) and bail out afterwards.
 */
export function useFinancialBreakdown(
  input: FinancialBreakdownInput,
): FinancialBreakdown {
  const { result, activeTab, sellOverride, fdmSales, resinSales } = input;
  const { t } = useTranslation();

  return useMemo<FinancialBreakdown>(() => {
    const isFDM = activeTab === "fdm";

    if (!result) {
      return {
        chartData: [],
        invalidSegmentPaths: [],
        overrideCalc: null,
        displaySellPrice: 0,
        targetMarkupPercent: 0,
        displayProfit: 0,
        breakEvenPrice: 0,
        totalCost: 0,
        costPerGram: 0,
        fees: {
          taxAmount: 0,
          marketplaceFee: 0,
          total: 0,
          hasFees: false,
        },
        time: { estimatedHours: 0, billableHours: 0, profitPerHour: 0 },
        isFDM,
      };
    }

    const sales = isFDM ? fdmSales : resinSales;

    const overrideCalc =
      sellOverride == null
        ? null
        : reverseFromSellPrice(
            sellOverride,
            result.breakEvenPrice,
            sales.taxPercent,
            sales.marketplaceFeePercent,
            sales.marketplaceFeeFixed ?? 0,
          );

    const taxAmount = result.taxAmount;
    const marketplaceFee = result.marketplaceFee;
    const chart = buildChartSegments(result, t);

    return {
      chartData: chart.segments,
      invalidSegmentPaths: chart.invalidSegmentPaths,
      overrideCalc,
      displaySellPrice: sellOverride ?? result.sellPrice,
      targetMarkupPercent: result.targetMarginPercent,
      displayProfit: overrideCalc?.profit ?? result.profit,
      breakEvenPrice: result.breakEvenPrice,
      totalCost: result.totalCost,
      costPerGram: result.costPerGram,
      fees: {
        taxAmount,
        marketplaceFee,
        total: taxAmount + marketplaceFee,
        hasFees: taxAmount > 0,
        feesConsumePrice: result.feesConsumePrice === true,
        totalFeePercent:
          result.totalFeePercent ??
          sales.taxPercent + sales.marketplaceFeePercent,
      },
      time: {
        estimatedHours: result.estimatedPrintTime,
        billableHours: result.totalHoursForProfit ?? 0,
        profitPerHour: result.profitPerHour ?? 0,
      },
      isFDM,
    };
  }, [result, activeTab, sellOverride, fdmSales, resinSales, t]);
}
