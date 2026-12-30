import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Percent, Pencil, X } from "lucide-react";

import { useCurrency } from "@/shared/hooks/useCurrency";
import { roundCurrency } from "@/shared/lib/currency";
import {
  deriveRealMarginPercent,
  formatRealMarginPercent,
  SAFE_MARGIN_PLACEHOLDER,
} from "@/shared/lib/realMargin";
import type { FinancialBreakdown } from "@/shared/hooks/useFinancialBreakdown";

export interface PriceHeroCardProps {
  /** Pre-computed financial decomposition (see useFinancialBreakdown). */
  breakdown: FinancialBreakdown;
  /** Receives the new override, or `null` to clear it back to the calculated price. */
  onSellOverrideChange: (price: number | null) => void;
  /** Current commercial margin percent, when the surface can edit it. */
  marginPercent?: number;
  /** Writes a new commercial margin (recomputes the base suggested price). */
  onMarginChange?: (percent: number) => void;
  /** Optional ergonomic quick actions rendered inside the hero footer. */
  footerActions?: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
}

export function PriceHeroCard({
  breakdown,
  onSellOverrideChange,
  marginPercent,
  onMarginChange,
  footerActions,
  ref,
}: PriceHeroCardProps) {
  const { t, i18n } = useTranslation();
  const { format: fmtCurrency } = useCurrency();

  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState("");
  const [priceError, setPriceError] = useState(false);
  const [isEditingMargin, setIsEditingMargin] = useState(false);

  const openPriceEditor = () => {
    setPriceDraft(String(breakdown.displaySellPrice));
    setPriceError(false);
    setIsEditingPrice(true);
  };

  const handleConfirmPrice = () => {
    const parsed = parseFloat(priceDraft.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPriceError(true);
      return;
    }
    setPriceError(false);
    onSellOverrideChange(roundCurrency(parsed));
    setIsEditingPrice(false);
  };

  const handleCancelPrice = () => {
    setIsEditingPrice(false);
    setPriceError(false);
  };

  const handleResetPrice = () => {
    onSellOverrideChange(null);
  };

  const { overrideCalc, fees } = breakdown;
  const feesConsumePrice = Boolean(fees.feesConsumePrice && !overrideCalc);
  const feeFraction = (fees.totalFeePercent ?? 100) / 100;
  const targetMarkup = breakdown.targetMarkupPercent ?? 100;
  const locale = i18n.resolvedLanguage || i18n.language || "pt-BR";
  const realMargin = feesConsumePrice
    ? null
    : deriveRealMarginPercent(
        breakdown.displayProfit,
        breakdown.displaySellPrice,
      );
  const realMarginValue = formatRealMarginPercent(realMargin, locale);

  // useFinancialBreakdown exposes a flat shape; the old `breakdown.result.*`
  // reads pointed at a nested result the hook never had.
  const { totalCost, costPerGram, time } = breakdown;
  const printHours = time.estimatedHours;
  const profitPerHour =
    printHours > 0 ? breakdown.displayProfit / printHours : 0;

  return (
    <div
      ref={ref}
      data-testid="price-hero"
      /* Cartão neutro com o preço na cor de destaque (--price da identidade).
         Verde fica só para lucro. Vira crítico quando imposto + taxas
         consomem 100%+ do preço. */
      className={`rounded-2xl border p-4 text-[var(--text-primary)] shadow-[var(--shadow-sm)] space-y-3.5 ${
        feesConsumePrice
          ? "border-[var(--critical)]/70 bg-[var(--critical-subtle)]"
          : "border-[var(--border-subtle)] bg-[var(--surface-raised)]"
      }`}
    >
      {/* Header: PREÇO SUGERIDO + Badge Lucro */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${
              feesConsumePrice
                ? "text-[var(--critical)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            {t("calc.sellPrice")}
          </span>
          {!isEditingPrice && (
            <button
              type="button"
              onClick={openPriceEditor}
              aria-label={t("calc.sellPriceEdit")}
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-subtle)] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
          {/* Example reference: quick margin slider lives on the hero. */}
          {onMarginChange && marginPercent !== undefined && !isEditingPrice && (
            <button
              type="button"
              onClick={() => setIsEditingMargin((v) => !v)}
              aria-label={t("calc.marginQuickEdit")}
              aria-expanded={isEditingMargin}
              className={`p-1 rounded-md transition-colors ${
                isEditingMargin
                  ? "bg-[var(--accent-subtle)] text-[var(--accent)]"
                  : "text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-subtle)]"
              }`}
            >
              <Percent className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {overrideCalc ? (
          <>
            {/* contrast-site: price-hero-margin-label */}
            <span className="text-[11px] tabular-nums font-bold px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30">
              {t("calc.sellPriceCustom")}
            </span>
          </>
        ) : feesConsumePrice ? (
          <span className="text-[11px] tabular-nums font-bold px-2 py-0.5 rounded-full bg-[var(--critical-subtle)] text-[var(--critical)] border border-[var(--critical)]/50">
            {t("results.feesPercent", {
              percent: Math.round(feeFraction * 100),
            })}
          </span>
        ) : (
          <span className="text-[11px] tabular-nums font-bold px-2 py-0.5 rounded-full bg-[var(--positive-subtle)] text-[var(--positive)] border border-[var(--positive)]/40">
            {t("results.profitPercent", {
              percent: targetMarkup.toFixed(0),
            })}
          </span>
        )}
      </div>

      {/* Commercial context: target markup vs. the real margin actually earned */}
      <div
        data-testid="commercial-context"
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--text-muted)]"
      >
        <span className="whitespace-nowrap">
          {t("calc.markupTarget")}: <strong>{targetMarkup.toFixed(0)}%</strong>
        </span>
        <span className="whitespace-nowrap">
          {t("calc.actualMargin")}:{" "}
          <strong
            className={
              feesConsumePrice
                ? "text-[var(--critical)]"
                : "text-[var(--positive)]"
            }
          >
            {realMarginValue}
          </strong>
        </span>
        {overrideCalc && (
          <span className="whitespace-nowrap">
            {t("calc.effectiveMarkup")}:{" "}
            <strong>{overrideCalc.markupEffective.toFixed(0)}%</strong>
          </span>
        )}
      </div>

      {feesConsumePrice && (
        <div
          role="alert"
          data-testid="fees-consume-price-alert"
          className="rounded-xl border border-[var(--critical)]/70 bg-[var(--critical-subtle)] px-3 py-2 text-[11px] tabular-nums text-[var(--critical)]"
        >
          {t("results.feesExceedPrice", {
            percent: Math.round(feeFraction * 100),
          })}
        </div>
      )}

      {overrideCalc?.belowBreakEven && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--critical)]/70 bg-[var(--critical-subtle)] px-3 py-2 text-[11px] tabular-nums text-[var(--critical)]"
        >
          {t("calc.belowBreakEven", {
            value: fmtCurrency(breakdown.breakEvenPrice),
          })}
        </div>
      )}

      {priceError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--warning)]/70 bg-[var(--warning-subtle)] px-3 py-2 text-[11px] tabular-nums text-[var(--warning)]"
        >
          {t("calc.sellPriceInvalid")}
        </div>
      )}

      {/* Main Price */}
      {isEditingPrice ? (
        <div className="flex items-center justify-center gap-2 py-1">
          <label htmlFor="sell-price-override" className="sr-only">
            {t("calc.sellPriceInputLabel")}
          </label>
          <input
            id="sell-price-override"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            autoFocus
            value={priceDraft}
            onChange={(e) => setPriceDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleConfirmPrice();
              if (e.key === "Escape") {
                e.preventDefault();
                handleCancelPrice();
              }
            }}
            className="w-36 px-3 py-1.5 rounded-lg text-center text-xl tabular-nums font-bold bg-[var(--surface-input)] border border-[var(--border-default)] text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          />
          {/* contrast-site: price-hero-confirm-price-button */}
          <button
            type="button"
            onClick={handleConfirmPrice}
            aria-label={t("calc.sellPriceConfirm")}
            className="p-2 rounded-lg bg-[var(--positive-fill)] text-[var(--positive-fill-fg)] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-raised)] font-display"
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCancelPrice}
            aria-label={t("calc.sellPriceCancel")}
            className="p-2 rounded-lg bg-[var(--surface-sunken)] text-[var(--text-secondary)] hover:bg-[var(--surface-canvas)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="text-center py-1">
          <span
            data-testid="price-hero-value"
            className={`font-display text-4xl font-extrabold tracking-tight tabular-nums ${
              feesConsumePrice
                ? "text-[var(--critical)]"
                : "text-[var(--accent)]"
            }`}
          >
            {feesConsumePrice
              ? SAFE_MARGIN_PLACEHOLDER
              : fmtCurrency(breakdown.displaySellPrice)}
          </span>
        </div>
      )}

      {/* Quick margin slider (Example reference): recomputes the base price
          live; a set override keeps overriding and stays labelled custom. */}
      {isEditingMargin && onMarginChange && marginPercent !== undefined && (
        <div className="mt-1 space-y-1 border-t border-[var(--border-subtle)] pt-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>{t("calc.marginQuickLabel")}</span>
            <span className="tabular-nums font-bold text-[var(--accent)]">
              {marginPercent}%
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={200}
            step={5}
            value={marginPercent}
            onChange={(e) => onMarginChange(Number(e.target.value))}
            aria-label={t("calc.marginQuickEdit")}
            className="h-1.5 w-full cursor-pointer rounded bg-[var(--accent-icon-bg)] accent-[var(--accent)]"
          />
        </div>
      )}

      {/* Calculated fees — hidden while an override recomputes them or fees >= 100% */}
      {!overrideCalc && !feesConsumePrice && (
        <div
          data-testid="fee-breakdown"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--text-muted)]"
        >
          <span className="whitespace-nowrap">
            {t("bento.fields.taxAmount")}: {fmtCurrency(fees.taxAmount)}
          </span>
          <span className="whitespace-nowrap">
            {t("bento.fields.marketplaceFeeAmount")}:{" "}
            {fmtCurrency(fees.marketplaceFee)}
          </span>
          <span className="whitespace-nowrap">
            {t("bento.fields.totalFees")}: {fmtCurrency(fees.total)}
          </span>
        </div>
      )}

      {!overrideCalc && !feesConsumePrice && fees.hasFees && (
        <p className="text-center text-[11px] tabular-nums text-[var(--text-muted)]">
          {t("calc.taxesAndFeesIncluded", { value: fmtCurrency(fees.total) })}
        </p>
      )}

      {/* Two Metric Sub-Boxes: Custo de Produção & Lucro Líquido */}
      <div className="grid grid-cols-2 gap-2 pt-3.5 border-t border-[var(--border-subtle)]">
        <div className="p-2.5 rounded-xl bg-[var(--surface-sunken)] text-center">
          <span className="text-[11px] uppercase font-bold text-[var(--text-muted)] block mb-0.5">
            {t("results.hero.productionCost")}
          </span>
          <span className="text-base font-bold tabular-nums text-[var(--text-primary)] block">
            {fmtCurrency(totalCost)}
          </span>
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums block mt-0.5">
            {fmtCurrency(costPerGram)}/g
          </span>
        </div>

        <div className="p-2.5 rounded-xl bg-[var(--surface-sunken)] text-center">
          <span className="text-[11px] uppercase font-bold text-[var(--text-muted)] block mb-0.5">
            {t("results.hero.netProfit")}
          </span>
          <span
            className={`text-base font-bold tabular-nums block ${
              feesConsumePrice
                ? "text-[var(--critical)]"
                : "text-[var(--positive)]"
            }`}
          >
            {feesConsumePrice
              ? SAFE_MARGIN_PLACEHOLDER
              : fmtCurrency(breakdown.displayProfit)}
          </span>
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums block mt-0.5">
            {feesConsumePrice
              ? SAFE_MARGIN_PLACEHOLDER
              : t("results.profitPerMachineHour", {
                  value: fmtCurrency(profitPerHour),
                  interpolation: { escapeValue: false },
                })}
          </span>
        </div>
      </div>

      {overrideCalc && (
        <div className="text-center pt-1">
          <button
            type="button"
            onClick={handleResetPrice}
            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
          >
            {t("calc.sellPriceReset")}
          </button>
        </div>
      )}

      {footerActions}
    </div>
  );
}
