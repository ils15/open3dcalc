import { useState, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  FileText,
  GitCompareArrows,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { useCurrency } from "@/shared/hooks/useCurrency";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import type { LayoutMode } from "@/shared/stores/layoutStore";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import {
  computeEffectiveMarginPercent,
  computeScenarioDeltas,
  useScenarioComparisonStore,
} from "@/shared/stores/scenarioComparisonStore";
import { useWizardStore } from "@/shared/stores/wizardStore";

interface StudioCalculatorModeSelectorProps {
  mode: LayoutMode;
  onModeChange?: (mode: LayoutMode) => void;
  onOpenSettings?: () => void;
}

/**
 * Slim Calculator Utility Strip.
 * Exposes live A/B scenario comparison, a clean calculator reset action, and an
 * optional shortcut to Calculator Preferences (now housed in Settings).
 */
export function StudioCalculatorModeSelector({
  mode,
  onOpenSettings,
}: StudioCalculatorModeSelectorProps): ReactElement {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));
  const { format: formatCurrency } = useCurrency();

  const results = useCalculatorStore((state) => state.results);
  const resetCalculator = useCalculatorStore((state) => state.resetCalculator);

  const pinnedScenario = useScenarioComparisonStore(
    (state) => state.pinnedScenario,
  );
  const pinFromCalculator = useScenarioComparisonStore(
    (state) => state.pinFromCalculator,
  );
  const clearPinnedScenario = useScenarioComparisonStore(
    (state) => state.clearPinnedScenario,
  );
  const [abQuoteSaved, setAbQuoteSaved] = useState(false);

  const tr = (key: string, ptFallback: string, enFallback: string): string => {
    const resolved = t(key);
    if (resolved && resolved !== key) return resolved;
    return isEn ? enFallback : ptFallback;
  };

  const handleCreateAbQuote = () => {
    if (!pinnedScenario || !results) return;
    const calcState = useCalculatorStore.getState();
    const isResin = calcState.activeTab === "resin";
    const currentMaterial = isResin
      ? `${calcState.resinMaterial.type} · ${calcState.resinMaterial.volumeUsedMl}ml`
      : `${calcState.fdmMaterial.type} · ${calcState.fdmMaterial.weightUsed}g`;
    const currentLabel = calcState.productName.trim() || currentMaterial;
    const qtyA = Math.max(1, pinnedScenario.quantity || 1);
    const qtyB = Math.max(1, calcState.quantity || 1);

    useQuoteStore.getState().addQuote({
      title: isEn
        ? `A/B Comparison: ${pinnedScenario.label}`
        : `Comparativo A/B: ${pinnedScenario.label}`,
      items: [
        {
          historyEntryId: "ab-baseline",
          name: isEn
            ? `Option A (Baseline): ${pinnedScenario.label} (${pinnedScenario.materialSummary} · ${pinnedScenario.infillPercent}% infill)`
            : `Opção A (Base): ${pinnedScenario.label} (${pinnedScenario.materialSummary} · ${pinnedScenario.infillPercent}% infill)`,
          quantity: qtyA,
          unitPrice: Number((pinnedScenario.sellPrice / qtyA).toFixed(2)),
          discountPercent: 0,
        },
        {
          historyEntryId: "ab-current",
          name: isEn
            ? `Option B (Alternative): ${currentLabel} (${currentMaterial} · ${calcState.infillPercent}% infill)`
            : `Opção B (Alternativa): ${currentLabel} (${currentMaterial} · ${calcState.infillPercent}% infill)`,
          quantity: qtyB,
          unitPrice: Number((results.sellPrice / qtyB).toFixed(2)),
          discountPercent: 0,
        },
      ],
      globalDiscountPercent: 0,
      status: "draft",
      validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10),
      paymentTerms: isEn
        ? "50% upfront, 50% on delivery"
        : "50% na aprovação, 50% na entrega",
      deliveryEstimate: isEn ? "3–5 business days" : "3 a 5 dias úteis",
      footerNote: isEn
        ? "Comparative quote with two production options (A vs. B)."
        : "Orçamento comparativo com duas opções de produção (A vs. B).",
    });
    setAbQuoteSaved(true);
    setTimeout(() => setAbQuoteSaved(false), 2500);
  };

  const handleReset = () => {
    resetCalculator();
    if (mode === "guided") {
      useWizardStore.getState().reset();
    }
  };

  const scenarioDeltas =
    pinnedScenario && results
      ? computeScenarioDeltas(pinnedScenario, results)
      : null;

  const currentMarginPercent = results
    ? computeEffectiveMarginPercent(results.sellPrice, results.profit)
    : 0;

  const formatSignedCurrency = (delta: number): string => {
    if (Math.abs(delta) < 0.005) return formatCurrency(0);
    const sign = delta > 0 ? "+" : "-";
    return `${sign}${formatCurrency(Math.abs(delta))}`;
  };

  const formatSignedPp = (deltaPp: number): string => {
    if (Math.abs(deltaPp) < 0.05) return "0.0 pp";
    const sign = deltaPp > 0 ? "+" : "";
    return `${sign}${deltaPp.toFixed(1)} pp`;
  };

  return (
    <section
      className={`flex w-full min-w-0 flex-col gap-2 md:mb-3 ${mode !== "classic" || pinnedScenario ? "mb-3" : ""}`}
    >
      {/* On a phone the classic form carries these itself: A/B lives with the
          result, reset beside the part name, preferences in the menu. */}
      <div
        className={`${mode === "classic" ? "hidden md:flex" : "flex"} flex-wrap items-center justify-between gap-2`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => pinFromCalculator()}
            disabled={!results}
            aria-pressed={Boolean(pinnedScenario)}
            title={tr(
              "studio.comparePinTitle",
              "Fixar o resultado atual como Cenário A para comparar alterações ao vivo",
              "Pin current result as Scenario A to compare live changes",
            )}
            className={`inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] disabled:opacity-50 ${
              pinnedScenario
                ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
            }`}
          >
            <GitCompareArrows
              className="h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>
              {pinnedScenario
                ? tr(
                    "studio.comparePinnedBtn",
                    "Base A Fixada",
                    "Baseline A Pinned",
                  )
                : tr(
                    "studio.comparePinBtn",
                    "Fixar Cenário Base (A/B)",
                    "Pin Baseline (A/B)",
                  )}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title={tr(
                "studio.workbenchPreferencesTitle",
                "Abrir preferências da calculadora em Configurações",
                "Open calculator preferences in Settings",
              )}
              className="hidden md:inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-secondary)] transition-all active:translate-y-[1px] hover:border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                {tr(
                  "studio.workbenchPreferences",
                  "Preferências",
                  "Preferences",
                )}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            title={tr(
              "studio.workbenchResetTitle",
              "Restaurar todos os valores padrão da calculadora",
              "Restore all default calculator values",
            )}
            className="inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-secondary)] transition-all active:translate-y-[1px] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{tr("studio.workbenchReset", "Resetar", "Reset")}</span>
          </button>
        </div>
      </div>

      {/* Live Scenario A/B Comparator Strip */}
      {pinnedScenario && results && scenarioDeltas && (
        <div
          role="region"
          aria-label={tr(
            "studio.compareBannerTitle",
            "Comparador de Cenários A/B",
            "A/B Scenario Comparator",
          )}
          className="flex flex-col gap-2 rounded-xl border border-[var(--color-border-accent)] bg-surface-sunken p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent)]">
                <GitCompareArrows className="h-3 w-3" aria-hidden="true" />
                {tr("studio.compareBaselineLabel", "Base (A)", "Baseline (A)")}
              </span>
              <span className="truncate text-xs font-bold text-text-primary">
                {pinnedScenario.label}
              </span>
              <span className="tabular-nums text-[11px] text-text-secondary">
                ({pinnedScenario.materialSummary} ·{" "}
                {pinnedScenario.infillPercent}% infill ·{" "}
                {pinnedScenario.profitMarginPercent}% markup)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleCreateAbQuote}
                title={tr(
                  "studio.compareCreateQuoteTitle",
                  "Criar rascunho de orçamento com as duas opções (A vs. B)",
                  "Create a quote draft with both options (A vs. B)",
                )}
                className="inline-flex min-h-11 md:min-h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-accent)] transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                {abQuoteSaved ? (
                  <>
                    <Check
                      className="h-3.5 w-3.5 text-positive"
                      aria-hidden="true"
                    />
                    <span className="text-positive">
                      {tr(
                        "studio.compareQuoteCreated",
                        "Orçamento A/B criado!",
                        "A/B Quote created!",
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {tr(
                        "studio.compareCreateQuote",
                        "Gerar Orçamento (A vs. B)",
                        "Create A/B Quote",
                      )}
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => pinFromCalculator()}
                className="inline-flex min-h-11 md:min-h-9 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-text-secondary transition-colors hover:bg-[var(--color-bg-hover)] hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>
                  {tr(
                    "studio.compareUpdatePin",
                    "Atualizar Base",
                    "Update Baseline",
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={clearPinnedScenario}
                aria-label={tr(
                  "studio.compareClearPin",
                  "Limpar Comparação",
                  "Clear Comparison",
                )}
                title={tr(
                  "studio.compareClearPin",
                  "Limpar Comparação",
                  "Clear Comparison",
                )}
                className="inline-flex min-h-11 md:min-h-9 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-text-secondary transition-colors hover:bg-[var(--color-bg-hover)] hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {tr(
                    "studio.compareClearPin",
                    "Limpar Comparação",
                    "Clear Comparison",
                  )}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {/* Metric 1: Total Cost (Lower is positive) */}
            <div className="rounded-lg border border-border-subtle bg-surface-raised px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                {tr("studio.compareCost", "Custo", "Cost")}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
                <span className="tabular-nums text-xs font-bold text-text-primary">
                  {formatCurrency(pinnedScenario.totalCost)} →{" "}
                  {formatCurrency(results.totalCost)}
                </span>
                <span
                  className={`tabular-nums text-[11px] font-bold ${
                    scenarioDeltas.costDelta < -0.005
                      ? "text-positive"
                      : scenarioDeltas.costDelta > 0.005
                        ? "text-danger"
                        : "text-text-secondary"
                  }`}
                >
                  {formatSignedCurrency(scenarioDeltas.costDelta)}
                </span>
              </div>
            </div>

            {/* Metric 2: Sell Price */}
            <div className="rounded-lg border border-border-subtle bg-surface-raised px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                {tr("studio.comparePrice", "Preço de Venda", "Sell Price")}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
                <span className="tabular-nums text-xs font-bold text-text-primary">
                  {formatCurrency(pinnedScenario.sellPrice)} →{" "}
                  {formatCurrency(results.sellPrice)}
                </span>
                <span
                  className={`tabular-nums text-[11px] font-bold ${
                    Math.abs(scenarioDeltas.sellPriceDelta) < 0.005
                      ? "text-text-secondary"
                      : "text-accent"
                  }`}
                >
                  {formatSignedCurrency(scenarioDeltas.sellPriceDelta)}
                </span>
              </div>
            </div>

            {/* Metric 3: Net Profit (Higher is positive) */}
            <div className="rounded-lg border border-border-subtle bg-surface-raised px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                {tr("studio.compareProfit", "Lucro Líquido", "Net Profit")}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
                <span className="tabular-nums text-xs font-bold text-text-primary">
                  {formatCurrency(pinnedScenario.profit)} →{" "}
                  {formatCurrency(results.profit)}
                </span>
                <span
                  className={`tabular-nums text-[11px] font-bold ${
                    scenarioDeltas.profitDelta > 0.005
                      ? "text-positive"
                      : scenarioDeltas.profitDelta < -0.005
                        ? "text-danger"
                        : "text-text-secondary"
                  }`}
                >
                  {formatSignedCurrency(scenarioDeltas.profitDelta)}
                </span>
              </div>
            </div>

            {/* Metric 4: Margin % (Higher is positive) */}
            <div className="rounded-lg border border-border-subtle bg-surface-raised px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-text-muted">
                {tr("studio.compareMargin", "Margem", "Margin")}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-1">
                <span className="tabular-nums text-xs font-bold text-text-primary">
                  {pinnedScenario.effectiveMarginPercent.toFixed(1)}% →{" "}
                  {currentMarginPercent.toFixed(1)}%
                </span>
                <span
                  className={`tabular-nums text-[11px] font-bold ${
                    scenarioDeltas.marginDeltaPp > 0.05
                      ? "text-positive"
                      : scenarioDeltas.marginDeltaPp < -0.05
                        ? "text-danger"
                        : "text-text-secondary"
                  }`}
                >
                  {formatSignedPp(scenarioDeltas.marginDeltaPp)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
