import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronUp, RotateCcw, X } from "lucide-react";
import { ConfirmDialog } from "@/shared/components/ui/ConfirmDialog";
import { ToastContainer } from "@/shared/components/ui/Toast";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { useFilamentInventory } from "@/shared/stores/filamentInventory";
import { useShallow } from "zustand/react/shallow";
import { useKeyboardShortcuts } from "@/shared/hooks/useKeyboardShortcuts";
import { guardExport } from "@/shared/lib/demoExportGuard";
import { QuickStartBanner } from "@/shared/components/ui/QuickStartBanner";
import { ResultsSidebar } from "@/shared/components/Results/ResultsSidebar";
import { TechToggle } from "./TechToggle";
import { LevelToggle } from "./LevelToggle";
import { ProductName } from "./ProductName";
import { SectionNav } from "./SectionNav";
import { SectionRenderer } from "./SectionRenderer";
import { SECTIONS } from "./Calculator.constants";
import { hasCalculatorRailSpace } from "./Calculator.layout";
import "./Calculator.css";

export function Calculator() {
  const { t } = useTranslation();
  const undo = useCalculatorStore((s) => s.undo);

  useKeyboardShortcuts([
    {
      key: "z",
      ctrl: true,
      handler: () => undo(),
      description: t("calc.shortcuts.undo"),
    },
    {
      key: "e",
      ctrl: true,
      handler: () =>
        (
          document.querySelector('[data-shortcut="export"]') as HTMLElement
        )?.click(),
      description: t("calc.shortcuts.export"),
    },
    {
      key: "p",
      ctrl: true,
      handler: () => {
        if (guardExport()) return;
        window.print();
      },
      description: t("calc.shortcuts.print"),
    },
  ]);
  const store = useCalculatorStore();

  const { printers: catalogPrinters, materials: catalogMaterials } =
    useCatalogStore(
      useShallow((s) => ({ printers: s.printers, materials: s.materials })),
    );
  const inventorySpools = useFilamentInventory((s) => s.spools);
  const [showSpoolSelector, setShowSpoolSelector] = useState(false);

  const [activeSection, setActiveSection] = useState("material");
  const [hasThreeRegionSpace, setHasThreeRegionSpace] = useState(false);
  const [mobileResultsOpen, setMobileResultsOpen] = useState(false);
  const layoutMeasureRef = useRef<HTMLDivElement>(null);
  const [toastItems, setToastItems] = useState<
    { id: number; message: string; type: "error" | "success" | "info" }[]
  >([]);

  const dismissToast = (id: number) => {
    setToastItems((prev) => prev.filter((t) => t.id !== id));
  };

  // Explanatory feedback for export/share actions blocked in demo mode.
  const toastId = useRef(0);
  const notifyBlockedExport = useCallback((message: string) => {
    toastId.current += 1;
    setToastItems((prev) => [
      ...prev,
      { id: toastId.current, message, type: "info" },
    ]);
  }, []);

  const isFDM = store.activeTab === "fdm";
  const { symbol: currencySymbol, format: formatCurrency } = useCurrency();
  const formatMoney = useCallback(
    (value: number) =>
      typeof formatCurrency === "function"
        ? formatCurrency(value)
        : `${currencySymbol} ${value.toFixed(2)}`,
    [formatCurrency, currencySymbol],
  );
  const calcResults = store.results;
  const hasValidResults = Boolean(
    calcResults &&
    Number.isFinite(calcResults.sellPrice) &&
    Number.isFinite(calcResults.profit),
  );

  useEffect(() => {
    if (hasThreeRegionSpace || !mobileResultsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileResultsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasThreeRegionSpace, mobileResultsOpen]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = SECTIONS.map((s) =>
      document.getElementById(`section-${s.id}`),
    ).filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (visible?.target.id.startsWith("section-")) {
          setActiveSection(visible.target.id.slice("section-".length));
        }
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: [0, 0.2] },
    );

    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
  }, [store.calcLevel, isFDM]);

  useEffect(() => {
    const element = layoutMeasureRef.current;
    if (!element) return;

    const updateLayoutMode = (availableWidth: number): void => {
      const rootFontSize =
        Number.parseFloat(
          window.getComputedStyle(document.documentElement).fontSize,
        ) || 16;
      setHasThreeRegionSpace(
        hasCalculatorRailSpace(availableWidth, rootFontSize),
      );
    };

    // Measure once synchronously: the CSS breakout is already applied at the
    // desktop viewport, and ResizeObserver's first delivery is asynchronous.
    updateLayoutMode(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      updateLayoutMode(entry.contentRect.width);
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const [confirmReset, setConfirmReset] = useState(false);
  const handlePrinterSelect = (id: string) => {
    const p = catalogPrinters.find((p) => p.id === id);
    // Wave B (B4): a action setSelectedPrinter deriva power e custos da
    // máquina ativa (single source of truth) — sem double-set no componente.
    if (p) {
      store.setSelectedPrinter(
        p as Parameters<typeof store.setSelectedPrinter>[0],
      );
    }
  };

  const handleInput = useCallback(
    (value: string, setter: (v: number) => void) => {
      setter(value === "" ? 0 : parseFloat(value) || 0);
    },
    [],
  );

  return (
    <>
      <ConfirmDialog
        open={confirmReset}
        title={t("calc.startOver")}
        message={t("calc.startOverConfirm")}
        confirmLabel={t("studio.workbenchReset")}
        cancelLabel={t("common.cancel")}
        variant="warning"
        onConfirm={() => {
          setConfirmReset(false);
          store.resetCalculator();
        }}
        onCancel={() => setConfirmReset(false)}
      />
      <ToastContainer items={toastItems} onDismiss={dismissToast} />
      <h1 className="sr-only">{t("nav.calculator")}</h1>
      <div
        ref={layoutMeasureRef}
        data-testid="calculator-measure"
        className="calculator-viewport-measure min-w-0"
      >
        <div
          data-testid="calculator-layout"
          data-layout-mode={
            hasThreeRegionSpace ? "three-region" : "inline-results"
          }
          className={`${hasThreeRegionSpace ? "" : "pb-14 md:pb-[72px]"} ${
            hasThreeRegionSpace
              ? "grid calculator-layout--three-region"
              : "flex flex-col gap-3 md:grid md:grid-cols-[auto_minmax(0,1fr)] md:gap-4 xl:gap-6"
          }`}
        >
          <div
            data-testid="calculator-section-nav"
            className={`min-w-0 ${
              hasThreeRegionSpace
                ? "col-start-1 row-start-1"
                : "calc-section-tabs md:col-start-1 md:row-start-1"
            }`}
          >
            <SectionNav
              activeSection={activeSection}
              onSectionClick={setActiveSection}
              onOpenMobileResults={() => setMobileResultsOpen(true)}
            />
          </div>
          <div
            id="section-results"
            data-tutorial="results"
            data-testid="results-sidebar"
            role={
              !hasThreeRegionSpace && mobileResultsOpen ? "dialog" : undefined
            }
            aria-modal={
              !hasThreeRegionSpace && mobileResultsOpen ? true : undefined
            }
            aria-label={
              !hasThreeRegionSpace && mobileResultsOpen
                ? t("calc.results")
                : undefined
            }
            style={
              !hasThreeRegionSpace && mobileResultsOpen
                ? { zIndex: 51 }
                : undefined
            }
            className={`calculator-results min-w-0 ${
              hasThreeRegionSpace
                ? "calculator-results-sidebar col-start-3 row-start-1 flex flex-col gap-4 self-start sticky top-[var(--calc-sticky-top,4.5rem)] max-h-[var(--calc-sticky-max-h,calc(100dvh-6rem))] scroll-mt-24"
                : mobileResultsOpen
                  ? "calculator-results-sheet fixed inset-x-0 bottom-0 mx-auto flex max-h-[85dvh] max-w-2xl scroll-mt-24 flex-col rounded-t-2xl border-t border-[var(--color-border)] bg-[var(--color-bg-primary)] p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
                  : "hidden"
            }`}
          >
            {!hasThreeRegionSpace && mobileResultsOpen && (
              <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-[var(--color-border)] shrink-0">
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {t("calc.results")}
                </span>
                <button
                  type="button"
                  data-testid="mobile-results-close"
                  onClick={() => setMobileResultsOpen(false)}
                  aria-label={t("common.close")}
                  className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            )}
            <div
              data-tutorial="results-sidebar"
              className="flex min-h-0 flex-1 flex-col gap-4"
            >
              <ResultsSidebar
                onExportBlocked={notifyBlockedExport}
                presentation={hasThreeRegionSpace ? "sidebar" : "inline"}
              />
            </div>
          </div>
          <div
            data-testid="calculator-inputs"
            className={`calculator-controls min-w-0 @container space-y-3 sm:space-y-4 ${
              hasThreeRegionSpace
                ? "col-start-2 row-start-1"
                : "md:col-start-2 md:row-start-1"
            }`}
          >
            <QuickStartBanner />
            <div className="calc-setup surface rounded-2xl sm:px-4 sm:py-3">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 sm:flex sm:flex-wrap sm:gap-3">
                <div className="order-2 sm:order-none">
                  <TechToggle wrapOnNarrow />
                </div>
                <div className="order-1 col-span-2 flex min-w-0 gap-2 sm:order-none sm:min-w-[200px] sm:flex-1">
                  <ProductName />
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    aria-label={t("calc.startOver")}
                    title={t("calc.startOver")}
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] md:hidden"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="order-3 min-w-0 sm:order-none sm:w-full sm:pt-2 sm:border-t border-[var(--color-border)] xl:w-auto xl:pt-0 xl:border-t-0 xl:border-l xl:pl-3 flex flex-wrap items-center justify-between gap-2">
                  <LevelToggle wrapOnNarrow />
                </div>
              </div>
            </div>
            <SectionRenderer
              t={t}
              currencySymbol={currencySymbol}
              handleInput={handleInput}
              isFDM={isFDM}
              showSpoolSelector={showSpoolSelector}
              setShowSpoolSelector={setShowSpoolSelector}
              inventorySpools={inventorySpools}
              catalogMaterials={catalogMaterials}
              catalogPrinters={catalogPrinters}
              handlePrinterSelect={handlePrinterSelect}
            />
          </div>
        </div>
        {!hasThreeRegionSpace && mobileResultsOpen && (
          <div
            data-testid="mobile-results-backdrop"
            aria-hidden="true"
            onClick={() => setMobileResultsOpen(false)}
            className="fixed inset-0 bg-[var(--color-overlay-scrim)] backdrop-blur-xs"
            style={{ zIndex: 50 }}
          />
        )}
        {!hasThreeRegionSpace && (
          <div
            className="mobile-results-bar fixed inset-x-3 mx-auto max-w-xl pointer-events-none"
            style={{
              zIndex: "var(--z-viewer)",
            }}
          >
            <button
              type="button"
              data-testid="mobile-results-pill"
              data-tutorial="results-pill"
              aria-expanded={mobileResultsOpen}
              aria-controls="section-results"
              onClick={() => setMobileResultsOpen((prev) => !prev)}
              className="pointer-events-auto w-full min-h-12 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-5 py-1.5 shadow-[var(--shadow-lg)] flex items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {hasValidResults ? formatMoney(calcResults!.sellPrice) : "--"}
                </span>
                {hasValidResults && (
                  <span className="text-xs tabular-nums font-semibold text-[var(--positive)] whitespace-nowrap">
                    {formatMoney(calcResults!.profit)} · +
                    {Math.round(calcResults!.targetMarginPercent ?? 0)}%
                  </span>
                )}
              </div>
              <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] whitespace-nowrap">
                {t("results.viewDetails", "Ver detalhes")}
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>
        )}
      </div>
    </>
  );
}
