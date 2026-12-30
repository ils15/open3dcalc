import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart2,
  CheckCircle2,
  FileText,
  Save,
  ScrollText,
  Share2,
  Sparkles,
} from "lucide-react";

import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useDemoExportGuard } from "@/shared/hooks/useDemoExportGuard";
import { exportQuoteJson, downloadQuoteJson } from "@/shared/lib/quoteApi";
import { generateShareUrl } from "@/shared/lib/calculationLink";

export interface ExportActionsCardProps {
  /** Forwards the explanation when an export/share action is blocked in demo. */
  readonly onExportBlocked?: (message: string) => void;
  /** The results hierarchy places save-settings with the first action group. */
  readonly showSaveSettings?: boolean;
}

/**
 * Save / export / share toolbar plus the demo-mode badge.
 *
 * Owns the demo export guard and every status flag locally — the panel only
 * forwards the blocked-feedback callback. The `data-tutorial="export"` hook is
 * preserved for the onboarding tours.
 */
export function ExportActionsCard({
  onExportBlocked,
  showSaveSettings = true,
}: ExportActionsCardProps) {
  const { t, i18n } = useTranslation();
  const { currency } = useCurrency();
  const { isDemoMode, guard } = useDemoExportGuard(onExportBlocked);

  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");
  const [shareStatus, setShareStatus] = useState<"idle" | "copied">("idle");

  const saveSettings = useCalculatorStore((s) => s.saveSettings);

  const handleExportQuote = () => {
    if (guard()) return;
    const state = useCalculatorStore.getState();
    const results = state.results;
    if (!results) return;
    const name = state.productName || t("results.defaultQuoteName");
    const qty = state.quantity || 1;
    const isFdm = state.activeTab === "fdm";
    const pkg = isFdm
      ? state.fdmSales.packagingCost
      : state.resinSales.packagingCost;
    const ship = isFdm
      ? state.fdmSales.shippingCost
      : state.resinSales.shippingCost;
    const locale = i18n.resolvedLanguage || i18n.language || "pt-BR";
    const json = exportQuoteJson(
      results,
      name,
      qty,
      pkg || 0,
      ship || 0,
      locale,
      currency,
    );
    downloadQuoteJson(json, `quote_${Date.now()}.json`);
  };

  const handleShareLink = async () => {
    if (guard()) return;
    const state = useCalculatorStore.getState();
    const shareState = {
      activeTab: state.activeTab,
      fdmMaterial: state.fdmMaterial,
      fdmPrintParams: state.fdmPrintParams,
      fdmMachine: state.fdmMachine,
      fdmHardware: state.fdmHardware,
      fdmFinishing: state.fdmFinishing,
      fdmLabor: state.fdmLabor,
      fdmExtras: state.fdmExtras,
      fdmSales: state.fdmSales,
      fdmOps: state.fdmOps,
      fdmSoft: state.fdmSoft,
      resinMaterial: state.resinMaterial,
      resinPrintParams: state.resinPrintParams,
      resinMachine: state.resinMachine,
      resinHardware: state.resinHardware,
      resinPostProcess: state.resinPostProcess,
      resinLabor: state.resinLabor,
      resinExtras: state.resinExtras,
      resinSales: state.resinSales,
      resinOps: state.resinOps,
      resinSoft: state.resinSoft,
      selectedPrinterId: state.selectedPrinter.id,
      selectedMarketplaceId: state.selectedMarketplace.id,
      fdmAmsEnabled: state.fdmAmsEnabled,
      fdmAmsSlots: state.fdmAmsSlots,
      fixedCosts: state.fixedCosts,
      productName: state.productName,
      quantity: state.quantity,
      infillPercent: state.infillPercent,
      targetMarginMode: state.targetMarginMode,
      enabledSections: state.enabledSections,
    };
    const url = generateShareUrl(shareState);
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus("copied");
      setTimeout(() => setShareStatus("idle"), 2500);
    } catch {
      // Clipboard API may fail in some contexts — fallback
      const textArea = document.createElement("textarea");
      textArea.value = url;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setShareStatus("copied");
      setTimeout(() => setShareStatus("idle"), 2500);
    }
  };

  return (
    <>
      {/*
       * Two primaries over a tertiary pair — the prototype's hierarchy, not a
       * flat 2-column grid.
       *
       * The flat version was tried and measured: it costs 36px more of section
       * height (225 -> 189px in the results sidebar) and buys no density,
       * because the density comes from radius/padding/type rather than from
       * side-by-side buttons. That stayed. What was wrong was the SHAPE: three
       * buttons in two columns left "Exportar Cotação" alone on row 2 with an
       * empty half-cell beside it. Measured orphan: a 162px-wide empty cell at
       * the sidebar width, 441px in the wide layout.
       *
       * So the primaries keep the top row — the PDF spanning both columns when
       * it is the only primary, or sharing the row with "Salvar Configurações"
       * when that one is shown — and the tertiary pair nests in its own
       * `grid-cols-2` below. Same two rows, same two 32px rows of buttons,
       * same 8px gap: the group still measures 189px.
       *
       * `w-full` on each button is load-bearing, not cosmetic. Grid items get
       * their column width from the implicit `justify-items: stretch`; drop
       * the grid and that stretch disappears with it, collapsing a button to
       * content width (a 43px "CSV" pill). Declaring the width keeps the
       * rendering identical whether or not the grid ever comes back.
       */}
      <div data-tutorial="export" className="grid grid-cols-2 gap-2">
        {isDemoMode && (
          <div
            role="status"
            className="col-span-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent)]/30 text-[11px] font-semibold text-[var(--accent)]"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t("demo.export.badge")}</span>
          </div>
        )}
        {showSaveSettings && (
          <button
            type="button"
            onClick={() => {
              saveSettings();
              setSaveStatus("saved");
              setTimeout(() => setSaveStatus("idle"), 2000);
            }}
            className={`w-full min-h-[44px] py-2 rounded-lg text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none flex items-center justify-center gap-1 truncate ${
              saveStatus === "saved"
                ? "bg-[var(--positive)] text-[var(--text-inverse)]"
                : "bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)]/30 hover:border-[var(--accent)]"
            }`}
          >
            {saveStatus === "saved" ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Save className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {saveStatus === "saved"
                ? t("calc.saved")
                : t("calc.saveSettings")}
            </span>
          </button>
        )}
        <button
          type="button"
          data-shortcut="export"
          onClick={async () => {
            if (guard()) return;
            const state = useCalculatorStore.getState();
            const results = state.results;
            if (!results) return;
            const { exportPdf } = await import("@/shared/lib/pdfExport");
            const locale = i18n.resolvedLanguage || i18n.language || "pt-BR";
            exportPdf(results, locale, currency);
          }}
          /* A proposta em PDF é a ação principal do grupo: o único botão
             cheio daqui, na cor da marca. As outras ficam em contorno. */
          className={`w-full min-h-[44px] py-2 rounded-lg text-xs font-semibold font-display bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] border border-[var(--accent-fill-border)] hover:bg-[var(--accent-fill-hover)] transition-all focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none flex items-center justify-center gap-1.5 truncate${
            showSaveSettings ? "" : " col-span-2"
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />{" "}
          <span className="truncate">{t("calc.exportProposalPdf")}</span>
        </button>
        {/*
         * The tertiary pair nests its own 2-column grid rather than sitting as
         * two more cells of the outer one: three cells in two columns is
         * exactly what orphaned the quote action on row 2.
         */}
        <div
          data-testid="export-tertiary"
          className="col-span-2 min-w-0 grid grid-cols-2 gap-2"
        >
          {/* contrast-site: export-actions-csv-button */}
          <button
            type="button"
            onClick={async () => {
              if (guard()) return;
              const state = useCalculatorStore.getState();
              const results = state.results;
              if (!results) return;
              const { exportResultToCsv, downloadCsv } =
                await import("@/shared/lib/csvExport");
              const csv = exportResultToCsv(
                results,
                state.productName || "open3dcalc",
              );
              downloadCsv(csv, "open3dcalc_resultado.csv");
            }}
            className="w-full min-h-[32px] py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--surface-hover)] transition-all focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none flex items-center justify-center gap-1 truncate"
          >
            <BarChart2 className="w-3.5 h-3.5 shrink-0" /> CSV
          </button>
          <button
            type="button"
            onClick={handleExportQuote}
            className="w-full min-h-[32px] py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--surface-hover)] transition-all focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none flex items-center justify-center gap-1 truncate"
          >
            <ScrollText className="w-3.5 h-3.5 shrink-0" />{" "}
            <span className="truncate">{t("results.exportQuote")}</span>
          </button>
        </div>
      </div>

      {/* Share Link */}
      <button
        type="button"
        onClick={handleShareLink}
        className={`w-full min-h-[32px] py-1.5 rounded-lg text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none flex items-center justify-center gap-2 ${
          shareStatus === "copied"
            ? "bg-[var(--positive)] text-[var(--text-inverse)]"
            : "bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--surface-hover)]"
        }`}
        aria-label={t("results.shareLink")}
      >
        {shareStatus === "copied" ? (
          <>
            <CheckCircle2 className="w-4 h-4 shrink-0" />{" "}
            <span>{t("results.linkCopied")}</span>
          </>
        ) : (
          <>
            <Share2 className="w-4 h-4 shrink-0" />{" "}
            <span>{t("results.shareLink")}</span>
          </>
        )}
      </button>
    </>
  );
}
