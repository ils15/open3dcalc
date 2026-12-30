import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { MarketplaceComparison } from "@/shared/components/Calculator/MarketplaceComparison";
import { SuggestedPriceTool } from "@/shared/components/Calculator/SuggestedPriceTool";
import { markupAfterDiscount } from "@/shared/lib/volumeDiscount";
import type { SuggestedPriceScenario } from "@/shared/lib/suggestedPrice";
import type { CalculationResult } from "@/shared/types";

export interface Step4ResultProps {
  results: CalculationResult | null;
  onFinish: () => void;
}

export function Step4Result({
  results,
  onFinish,
}: Step4ResultProps): React.ReactElement {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const [appliedScenario, setAppliedScenario] =
    useState<SuggestedPriceScenario | null>(null);
  const catalogMarketplaces = useCatalogStore((state) => state.marketplaces);
  const {
    activeTab,
    quantity,
    fdmSales,
    resinSales,
    selectedMarketplace,
    setSelectedMarketplace,
  } = useCalculatorStore(
    useShallow((state) => ({
      activeTab: state.activeTab,
      quantity: state.quantity,
      fdmSales: state.fdmSales,
      resinSales: state.resinSales,
      selectedMarketplace: state.selectedMarketplace,
      setSelectedMarketplace: state.setSelectedMarketplace,
    })),
  );
  const sales = activeTab === "fdm" ? fdmSales : resinSales;

  return (
    <div className="space-y-6">
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        role="group"
        aria-label={t("wizard.result.title")}
      >
        <ResultCard
          testId="wizard-total-cost"
          label={t("wizard.result.totalCost")}
          value={format(results?.totalCost ?? 0)}
          emphasis
        />
        <ResultCard
          testId="wizard-sell-price"
          label={t("wizard.result.sellPrice")}
          value={format(appliedScenario?.sellPrice ?? results?.sellPrice ?? 0)}
        />
        <ResultCard
          testId="wizard-profit"
          label={t("wizard.result.profit")}
          value={format(appliedScenario?.profit ?? results?.profit ?? 0)}
        />
      </div>
      {results && (
        <MarketplaceComparison
          totalCost={results.totalCost}
          marginPercent={markupAfterDiscount(sales, quantity)}
          taxPercent={sales.taxPercent}
          marketplaces={catalogMarketplaces}
          selectedMarketplaceId={selectedMarketplace.id}
          onUseMarketplace={setSelectedMarketplace}
        />
      )}
      {results && (
        <SuggestedPriceTool
          totalCost={results.totalCost}
          taxPercent={sales.taxPercent}
          marketplaceFeePercent={sales.marketplaceFeePercent}
          marketplaceFeeFixed={sales.marketplaceFeeFixed ?? 0}
          quantity={quantity}
          volumeDiscounts={sales.volumeDiscounts}
          initialMarginPercent={results.actualMargin}
          initialProfit={results.profit}
          initialSellPrice={results.sellPrice}
          onApply={setAppliedScenario}
        />
      )}
      <div className="flex flex-col items-center gap-2 text-center">
        <p className="text-sm text-[var(--color-text-secondary)]">
          {t("wizard.result.ctaHint")}
        </p>
        <button
          type="button"
          onClick={onFinish}
          className="min-h-11 rounded-lg bg-[var(--accent-fill)] px-5 font-semibold text-[var(--accent-fill-fg)] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 font-display"
        >
          {t("wizard.nav.finish")}
        </button>
      </div>
    </div>
  );
}

interface ResultCardProps {
  testId: string;
  label: string;
  value: string;
  emphasis?: boolean;
}

function ResultCard({
  testId,
  label,
  value,
  emphasis = false,
}: ResultCardProps): React.ReactElement {
  return (
    <div
      data-testid={testId}
      className={`rounded-xl border p-4 ${
        emphasis
          ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10"
          : "border-[var(--color-border)] bg-[var(--color-bg-elevated)]"
      }`}
    >
      <p className="text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
        {label}
      </p>
      <p className="mt-2 break-words text-lg font-semibold text-[var(--color-text-primary)]">
        {value}
      </p>
    </div>
  );
}
