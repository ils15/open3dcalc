import type { ComputeStoreInput } from "./calculatorStore.types";
import type { CalculationResult, SalesParameters } from "@/shared/types";
import {
  calculateFDM,
  calculateResin,
  computeProfitPerHour,
  computeTotalHoursForProfit,
  getBulkDiscount,
  resolveSellPriceAfterFees,
} from "@/shared/lib/calculator";

/**
 * Billable-minutes behind profit/hr (Fase 2 #70).
 * - print: always from printTimeHours.
 * - post: only when the postProcessing section is enabled.
 * - setup: only when labor is enabled, amortized per unit (setup / qty).
 */
function profitTimeMinutes(
  printTimeHours: number,
  setupTimeMinutes: number,
  postProcessingTimeMinutes: number,
  laborEnabled: boolean,
  postEnabled: boolean,
  qty: number,
): { printMinutes: number; postMinutes: number; setupEach: number } {
  const printMinutes = Math.max(0, printTimeHours) * 60;
  const postMinutes = postEnabled ? Math.max(0, postProcessingTimeMinutes) : 0;
  const setupEach =
    (laborEnabled ? Math.max(0, setupTimeMinutes) : 0) / Math.max(1, qty);
  return { printMinutes, postMinutes, setupEach };
}

/**
 * The frozen core calculator handles percentage fees. Apply the catalog's
 * fixed per-unit fee at the store boundary so legacy core formulas remain
 * untouched and the configured markup is still honored.
 */
function applyMarketplaceFixedFee(
  result: CalculationResult,
  baseCost: number,
  sales: SalesParameters,
): CalculationResult {
  const feeFixed = sales.marketplaceFeeFixed ?? 0;
  if (feeFixed <= 0) return result;

  const priceBeforeFees =
    baseCost + baseCost * (sales.profitMarginPercent / 100) + feeFixed;
  const resolved = resolveSellPriceAfterFees(
    baseCost,
    priceBeforeFees,
    sales.taxPercent,
    sales.marketplaceFeePercent,
    feeFixed,
  );

  return {
    ...result,
    sellPrice: resolved.sellPrice,
    taxAmount: resolved.taxAmount,
    marketplaceFee: resolved.marketplaceFee,
    profit: resolved.profit,
    actualMargin: resolved.actualMargin,
    feesConsumePrice: resolved.feesConsumePrice,
    totalFeePercent: resolved.totalFeePercent,
  };
}

export function computeStoreResults(s: ComputeStoreInput): CalculationResult {
  const qty = s.quantity > 0 ? s.quantity : 1;
  const es = s.enabledSections;
  const fixedCostPerHour =
    s.fixedCosts.enabled && s.fixedCosts.monthlyPrintHours > 0
      ? s.fixedCosts.monthlyCost / s.fixedCosts.monthlyPrintHours
      : 0;
  if (s.activeTab === "fdm") {
    const result = calculateFDM(
      s.fdmMaterial,
      s.fdmPrintParams,
      s.fdmMachine,
      s.fdmLabor,
      s.fdmExtras,
      s.fdmSales,
      s.fdmOps,
      s.fdmSoft,
      s.fdmHardware,
      s.fdmFinishing,
      fixedCostPerHour,
    );
    const filtered = {
      ...result,
      materialCost: es.material ? result.materialCost : 0,
      energyCost: es.energy ? result.energyCost : 0,
      machineCost: es.machine ? result.machineCost : 0,
      hardwareCost: es.hardware ? result.hardwareCost : 0,
      consumablesCost: es.consumables ? result.consumablesCost : 0,
      laborCost: es.labor ? result.laborCost : 0,
      softwareCost: es.software ? result.softwareCost : 0,
      failureCost: es.failure ? result.failureCost : 0,
      extrasCost: es.extras ? result.extrasCost : 0,
      postProcessingCost: es.postProcessing ? result.postProcessingCost : 0,
    };
    const totalBaseCost =
      filtered.subtotal +
      filtered.failureCost +
      (es.packaging ? s.fdmSales.packagingCost : 0) +
      (es.shipping ? s.fdmSales.shippingCost : 0);
    const profitAmountRaw =
      totalBaseCost * (s.fdmSales.profitMarginPercent / 100);
    const priceBeforeFees = totalBaseCost + profitAmountRaw;
    const resolved = resolveSellPriceAfterFees(
      totalBaseCost,
      priceBeforeFees,
      s.fdmSales.taxPercent,
      s.fdmSales.marketplaceFeePercent,
    );
    const r = applyMarketplaceFixedFee(
      {
        ...filtered,
        totalCost: totalBaseCost,
        sellPrice: resolved.sellPrice,
        profit: resolved.profit,
        taxAmount: resolved.taxAmount,
        marketplaceFee: resolved.marketplaceFee,
        actualMargin: resolved.actualMargin,
        feesConsumePrice: resolved.feesConsumePrice,
        totalFeePercent: resolved.totalFeePercent,
      },
      totalBaseCost,
      s.fdmSales,
    );
    const t = profitTimeMinutes(
      s.fdmPrintParams.printTimeHours,
      s.fdmLabor.setupTimeMinutes,
      s.fdmLabor.postProcessingTimeMinutes,
      s.fdmLabor.enabled,
      es.postProcessing === true,
      qty,
    );
    const totalHoursForProfit = computeTotalHoursForProfit(
      t.printMinutes,
      t.postMinutes,
      t.setupEach,
    );
    if (qty > 1) {
      const laborPerUnit = s.fdmLabor.enabled
        ? ((s.fdmLabor.setupTimeMinutes +
            s.fdmLabor.postProcessingTimeMinutes) /
            60) *
          s.fdmLabor.hourlyRate
        : 0;
      const setupCost = laborPerUnit;
      const bulkDiscount = getBulkDiscount(qty, s.fdmSales.volumeDiscounts);
      const discountMultiplier = 1 - bulkDiscount / 100;
      const perUnitCost =
        (r.totalCost - setupCost + setupCost / qty) * discountMultiplier;
      if (r.feesConsumePrice) {
        return {
          ...r,
          totalCost: perUnitCost,
          sellPrice: 0,
          profit: 0,
          costPerUnit: perUnitCost,
          totalHoursForProfit,
          profitPerHour: 0,
        };
      }
      const perUnitSellPrice = r.sellPrice - setupCost + setupCost / qty;
      const perUnitProfit =
        perUnitSellPrice - perUnitCost - r.marketplaceFee - r.taxAmount;
      return {
        ...r,
        totalCost: perUnitCost,
        sellPrice: perUnitSellPrice,
        profit: perUnitProfit,
        costPerUnit: perUnitCost,
        totalHoursForProfit,
        profitPerHour: computeProfitPerHour(
          perUnitProfit,
          t.printMinutes,
          t.postMinutes,
          t.setupEach,
        ),
      };
    }
    return {
      ...r,
      totalHoursForProfit,
      profitPerHour: r.feesConsumePrice
        ? 0
        : computeProfitPerHour(
            r.profit,
            t.printMinutes,
            t.postMinutes,
            t.setupEach,
          ),
    };
  } else {
    const result = calculateResin(
      s.resinMaterial,
      s.resinPrintParams,
      s.resinMachine,
      s.resinLabor,
      s.resinExtras,
      s.resinSales,
      s.resinOps,
      s.resinSoft,
      s.resinPostProcess,
      s.resinHardware,
      fixedCostPerHour,
    );
    const filtered = {
      ...result,
      materialCost: es.material ? result.materialCost : 0,
      energyCost: es.energy ? result.energyCost : 0,
      machineCost: es.machine ? result.machineCost : 0,
      hardwareCost: es.hardware ? result.hardwareCost : 0,
      consumablesCost: es.consumables ? result.consumablesCost : 0,
      laborCost: es.labor ? result.laborCost : 0,
      softwareCost: es.software ? result.softwareCost : 0,
      failureCost: es.failure ? result.failureCost : 0,
      extrasCost: es.extras ? result.extrasCost : 0,
      postProcessingCost: es.postProcessing ? result.postProcessingCost : 0,
    };
    const totalBaseCost =
      filtered.subtotal +
      filtered.failureCost +
      (es.packaging ? s.resinSales.packagingCost : 0) +
      (es.shipping ? s.resinSales.shippingCost : 0);
    const profitAmountRaw =
      totalBaseCost * (s.resinSales.profitMarginPercent / 100);
    const priceBeforeFees = totalBaseCost + profitAmountRaw;
    const resolved = resolveSellPriceAfterFees(
      totalBaseCost,
      priceBeforeFees,
      s.resinSales.taxPercent,
      s.resinSales.marketplaceFeePercent,
    );
    const r = applyMarketplaceFixedFee(
      {
        ...filtered,
        totalCost: totalBaseCost,
        sellPrice: resolved.sellPrice,
        profit: resolved.profit,
        taxAmount: resolved.taxAmount,
        marketplaceFee: resolved.marketplaceFee,
        actualMargin: resolved.actualMargin,
        feesConsumePrice: resolved.feesConsumePrice,
        totalFeePercent: resolved.totalFeePercent,
      },
      totalBaseCost,
      s.resinSales,
    );
    const t = profitTimeMinutes(
      s.resinPrintParams.printTimeHours,
      s.resinLabor.setupTimeMinutes,
      s.resinLabor.postProcessingTimeMinutes,
      s.resinLabor.enabled,
      es.postProcessing === true,
      qty,
    );
    const totalHoursForProfit = computeTotalHoursForProfit(
      t.printMinutes,
      t.postMinutes,
      t.setupEach,
    );
    if (qty > 1) {
      const laborPerUnit = s.resinLabor.enabled
        ? ((s.resinLabor.setupTimeMinutes +
            s.resinLabor.postProcessingTimeMinutes) /
            60) *
          s.resinLabor.hourlyRate
        : 0;
      const setupCost = laborPerUnit;
      const bulkDiscount = getBulkDiscount(qty, s.resinSales.volumeDiscounts);
      const discountMultiplier = 1 - bulkDiscount / 100;
      const perUnitCost =
        (r.totalCost - setupCost + setupCost / qty) * discountMultiplier;
      if (r.feesConsumePrice) {
        return {
          ...r,
          totalCost: perUnitCost,
          sellPrice: 0,
          profit: 0,
          costPerUnit: perUnitCost,
          totalHoursForProfit,
          profitPerHour: 0,
        };
      }
      const perUnitSellPrice = r.sellPrice - setupCost + setupCost / qty;
      const perUnitProfit =
        perUnitSellPrice - perUnitCost - r.marketplaceFee - r.taxAmount;
      return {
        ...r,
        totalCost: perUnitCost,
        sellPrice: perUnitSellPrice,
        profit: perUnitProfit,
        costPerUnit: perUnitCost,
        totalHoursForProfit,
        profitPerHour: computeProfitPerHour(
          perUnitProfit,
          t.printMinutes,
          t.postMinutes,
          t.setupEach,
        ),
      };
    }
    return {
      ...r,
      totalHoursForProfit,
      profitPerHour: r.feesConsumePrice
        ? 0
        : computeProfitPerHour(
            resolved.profit,
            t.printMinutes,
            t.postMinutes,
            t.setupEach,
          ),
    };
  }
}
