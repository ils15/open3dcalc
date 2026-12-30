import { markupAfterDiscount } from "@/shared/lib/volumeDiscount";
import { BadgeDollarSign } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";

import { isFieldVisibleForLevel } from "../../Calculator.constants";
import { Select } from "@/shared/components/ui/Select";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import type { CalculationResult, SalesParameters } from "@/shared/types";
import {
  deriveRealMarginPercent,
  formatRealMarginPercent,
} from "@/shared/lib/realMargin";
import { BentoCard } from "./BentoCard";
import { BentoField } from "./BentoField";
import { BentoMetric } from "./BentoMetric";
import { MarketplaceComparison } from "../../MarketplaceComparison";
import { resolveMarketplaceImageSource } from "@/shared/components/marketplaceImageSource";

export interface BentoPricingCardProps {
  readonly result: CalculationResult;
  readonly sales: SalesParameters;
  readonly quantity: number;
  readonly breakEvenPrice: number;
  readonly profit: number;
  readonly displaySellPrice: number;
}

function parseNumber(value: string): number {
  return value === "" ? 0 : Number.parseFloat(value) || 0;
}

/** Editable commercial assumptions plus derived pricing signals. */
export function BentoPricingCard({
  result,
  sales,
  quantity,
  breakEvenPrice,
  profit,
  displaySellPrice,
}: BentoPricingCardProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const { format, symbol } = useCurrency();
  const catalogMarketplaces = useCatalogStore((state) => state.marketplaces);
  const {
    activeTab,
    calcLevel,
    hiddenFields,
    infillPercent,
    enabledSections,
    fdmPrintParams,
    resinPrintParams,
    fdmSales,
    resinSales,
    setFdmPrintParams,
    setResinPrintParams,
    setFdmSales,
    setResinSales,
    setSelectedMarketplace,
    selectedMarketplace,
    setQuantity,
    setInfillPercent,
  } = useCalculatorStore(
    useShallow((state) => ({
      activeTab: state.activeTab,
      calcLevel: state.calcLevel,
      hiddenFields: state.hiddenFields,
      infillPercent: state.infillPercent,
      enabledSections: state.enabledSections,
      fdmPrintParams: state.fdmPrintParams,
      resinPrintParams: state.resinPrintParams,
      fdmSales: state.fdmSales,
      resinSales: state.resinSales,
      setFdmPrintParams: state.setFdmPrintParams,
      setResinPrintParams: state.setResinPrintParams,
      setFdmSales: state.setFdmSales,
      setResinSales: state.setResinSales,
      setSelectedMarketplace: state.setSelectedMarketplace,
      selectedMarketplace: state.selectedMarketplace,
      setQuantity: state.setQuantity,
      setInfillPercent: state.setInfillPercent,
    })),
  );

  const isFDM = activeTab === "fdm";
  const currentSales = isFDM ? fdmSales : resinSales;
  const printParams = isFDM ? fdmPrintParams : resinPrintParams;
  const isSalesVisible = (fieldId: string): boolean =>
    isFieldVisibleForLevel(calcLevel, hiddenFields, "sales", fieldId);
  const isFailureVisible = (fieldId: string): boolean =>
    isFieldVisibleForLevel(calcLevel, hiddenFields, "failure", fieldId);
  const locale = i18n.resolvedLanguage?.startsWith("en") ? "en-US" : "pt-BR";
  const realMargin = deriveRealMarginPercent(profit, displaySellPrice);
  const realMarginValue = formatRealMarginPercent(realMargin, locale);
  const failureIsFixed = printParams.failureMode === "fixed";
  const marginTone =
    realMargin === null ? "neutral" : realMargin < 0 ? "negative" : "margin";

  const setSalesField = (
    field:
      | "marketplaceFeePercent"
      | "taxPercent"
      | "profitMarginPercent"
      | "shippingCost",
    value: number,
  ): void => {
    const nextSales = { ...currentSales, [field]: value };
    if (isFDM) {
      setFdmSales(nextSales);
    } else {
      setResinSales(nextSales);
    }
  };

  const setFailureValue = (value: number): void => {
    if (isFDM) {
      setFdmPrintParams({ ...fdmPrintParams, failureValue: value });
    } else {
      setResinPrintParams({ ...resinPrintParams, failureValue: value });
    }
  };

  return (
    <BentoCard
      title={t("bento.cards.pricing")}
      icon={BadgeDollarSign}
      className="lg:col-span-2"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {isSalesVisible("quantity") && (
          <BentoField
            label={t("bento.fields.quantity")}
            value={quantity}
            onChange={(value) => {
              const nextQuantity = parseNumber(value);
              setQuantity(nextQuantity > 0 ? nextQuantity : 1);
            }}
            type="number"
            unit={t("bento.units.items")}
            step="1"
            min="1"
            helper={t("tooltip.quantity")}
          />
        )}
        {isSalesVisible("infillPercent") && (
          <BentoField
            label={t("calc.infillPercent")}
            value={infillPercent}
            onChange={(value) => setInfillPercent(parseNumber(value))}
            type="number"
            unit="%"
            step="1"
            min="0"
            max="100"
            helper={t("tooltip.infillPercent")}
          />
        )}
        {isSalesVisible("marketplace") && (
          <div className="sm:col-span-2 xl:col-span-3">
            <Select
              label={t("calc.marketplace")}
              value={selectedMarketplace.id}
              onChange={(id) => {
                const marketplace = catalogMarketplaces.find(
                  (candidate) => candidate.id === id,
                );
                if (marketplace) setSelectedMarketplace(marketplace);
              }}
              options={catalogMarketplaces.map((marketplace) => ({
                label: marketplace.name,
                value: marketplace.id,
                image:
                  resolveMarketplaceImageSource(marketplace.logo) ?? undefined,
                subtitle: `${marketplace.feePercent}% + ${symbol} ${marketplace.feeFixed}`,
              }))}
              search
            />
            <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
              {t("calc.marketplaceFeeFixedHint")}
            </p>
          </div>
        )}
        {isSalesVisible("marketplaceFeePercent") && (
          <BentoField
            label={t("bento.fields.fee")}
            value={sales.marketplaceFeePercent}
            onChange={(value) =>
              setSalesField("marketplaceFeePercent", parseNumber(value))
            }
            type="number"
            unit="%"
            step="0.1"
            min="0"
            max="100"
            helper={t("tooltip.marketplaceFee")}
          />
        )}
        {isSalesVisible("taxPercent") && (
          <BentoField
            label={t("bento.fields.tax")}
            value={sales.taxPercent}
            onChange={(value) =>
              setSalesField("taxPercent", parseNumber(value))
            }
            type="number"
            unit="%"
            step="0.1"
            min="0"
            max="100"
            helper={t("tooltip.taxPercent")}
          />
        )}
        {isFailureVisible("failureValue") && (
          <BentoField
            label={t(
              failureIsFixed
                ? "bento.fields.failure"
                : "bento.fields.failureRate",
            )}
            value={printParams.failureValue}
            onChange={(value) => setFailureValue(parseNumber(value))}
            type="number"
            prefix={failureIsFixed ? symbol : undefined}
            unit={failureIsFixed ? undefined : "%"}
            step="0.1"
            min="0"
            max={failureIsFixed ? undefined : "100"}
            disabled={!enabledSections.failure}
            helper={t("tooltip.failureValue")}
          />
        )}
        {isSalesVisible("profitMarginPercent") && (
          <BentoField
            label={t("bento.fields.targetMargin")}
            value={sales.profitMarginPercent}
            onChange={(value) =>
              setSalesField("profitMarginPercent", parseNumber(value))
            }
            type="number"
            unit="%"
            step="0.1"
            min="0"
            helper={t("tooltip.profitMargin")}
          />
        )}
        {isSalesVisible("shippingCost") && (
          <BentoField
            label={t("calc.shipping")}
            value={sales.shippingCost}
            onChange={(value) =>
              setSalesField("shippingCost", parseNumber(value))
            }
            type="number"
            prefix={symbol}
            step="0.01"
            min="0"
            helper={t("tooltip.shipping")}
          />
        )}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2">
        <BentoMetric
          label={t("bento.fields.actualMargin")}
          value={realMarginValue}
          tone={marginTone}
        />
        <BentoMetric
          label={t("bento.fields.failure")}
          value={format(result.failureCost)}
          tone="failure"
        />
        <BentoMetric
          label={t("bento.fields.breakEven")}
          value={format(breakEvenPrice)}
          tone="margin"
        />
        <BentoMetric
          label={t("bento.fields.profit")}
          value={format(profit)}
          tone={profit < 0 ? "negative" : "revenue"}
        />
      </dl>
      <MarketplaceComparison
        totalCost={result.totalCost}
        marginPercent={markupAfterDiscount(sales, quantity)}
        taxPercent={sales.taxPercent}
        marketplaces={catalogMarketplaces}
        selectedMarketplaceId={selectedMarketplace.id}
        onUseMarketplace={setSelectedMarketplace}
      />
    </BentoCard>
  );
}
