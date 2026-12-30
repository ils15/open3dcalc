import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  Calculator,
  Printer,
  Spool,
  Store,
  Wrench,
} from "lucide-react";

import { CatalogTab, type CatalogSection } from "./CatalogTab";
import { SpoolShelf, SpoolManagerView } from "@/shared/components/SpoolShelf";
import { LOW_STOCK_GRAMS } from "@/shared/components/SpoolShelf/SpoolCard";
import { WorkshopBusinessProfileView } from "./WorkshopBusinessProfileView";
import { MakerToolboxView } from "./MakerToolboxView";
import { useLayoutStore } from "@/shared/stores/layoutStore";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useFilamentInventory } from "@/shared/stores/filamentInventory";
import { isLowStockSpool } from "@/shared/stores/spoolStore";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useWorkspaceContainerClass } from "@/shared/components/studio/workspaceWidth";
import type { Tab } from "@/shared/components/AppShell/tabs";

type WorkshopSection = CatalogSection | "stock" | "business" | "toolbox";

interface WorkshopHubProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

const ROUTE_SECTION: Partial<Record<Tab, WorkshopSection>> = {
  inventory: "stock",
  marketplace: "marketplaces",
};

const SECTION_ROUTE: Record<WorkshopSection, Tab> = {
  printers: "catalog",
  materials: "catalog",
  stock: "inventory",
  marketplaces: "marketplace",
  business: "catalog",
  toolbox: "catalog",
};

const SECTIONS: {
  id: WorkshopSection;
  label: string;
  icon: typeof Printer;
}[] = [
  { id: "printers", label: "workshop.printers", icon: Printer },
  { id: "materials", label: "workshop.materials", icon: Boxes },
  { id: "stock", label: "workshop.stock", icon: Spool },
  { id: "marketplaces", label: "workshop.salesChannels", icon: Store },
  { id: "business", label: "workshop.businessProfile", icon: Building2 },
  { id: "toolbox", label: "workshop.toolbox", icon: Wrench },
];

function getSectionFromRoute(tab: Tab): WorkshopSection {
  return ROUTE_SECTION[tab] ?? "printers";
}

export function WorkshopHub({
  activeTab,
  onTabChange,
}: WorkshopHubProps): React.ReactElement {
  const { t } = useTranslation();
  const { symbol: currencySymbol } = useCurrency();
  const containerClass = useWorkspaceContainerClass();
  const stockView = useLayoutStore((s) => s.stockView ?? "manager");
  const setStockView = useLayoutStore((s) => s.setStockView);
  const activeTechnology = useCalculatorStore((s) => s.activeTab ?? "fdm");
  const selectedPrinter = useCalculatorStore((s) => s.selectedPrinter);
  const fdmMaterial = useCalculatorStore((s) => s.fdmMaterial);
  const resinMaterial = useCalculatorStore((s) => s.resinMaterial);
  const selectedMarketplace = useCalculatorStore((s) => s.selectedMarketplace);
  const spools = useFilamentInventory((s) => s.spools ?? []);
  const lowSpoolCount = useMemo(
    () =>
      spools.filter((spool) => isLowStockSpool(spool, LOW_STOCK_GRAMS)).length,
    [spools],
  );
  const activeMaterialSummary =
    activeTechnology === "fdm"
      ? fdmMaterial
        ? `${fdmMaterial.type} · ${currencySymbol} ${fdmMaterial.costPerKg}/kg`
        : "PLA"
      : resinMaterial
        ? `${resinMaterial.type} · ${currencySymbol} ${resinMaterial.costPerLiter}/L`
        : "Standard";

  const [selectedSection, setSelectedSection] = useState<WorkshopSection>(() =>
    getSectionFromRoute(activeTab),
  );
  // Legacy routes open their corresponding section. The catalog route retains
  // the selected printer/material section while treating stale legacy-only
  // selections as the default when the user re-enters Minha Oficina.
  const section =
    ROUTE_SECTION[activeTab] ??
    (selectedSection === "stock" || selectedSection === "marketplaces"
      ? "printers"
      : selectedSection);

  const selectSection = (next: WorkshopSection) => {
    setSelectedSection(next);
    onTabChange(SECTION_ROUTE[next]);
  };

  return (
    <section
      className={`${containerClass} flex flex-col gap-3 pb-4 sm:gap-4 sm:pb-16 text-[var(--color-text-primary)]`}
    >
      {/* Active Workshop Setup Summary Strip */}
      <div
        data-testid="workshop-active-setup-deck"
        className="surface flex flex-col gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-1.5 sm:px-3 sm:py-2 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] sm:flex-wrap">
          <div className="hidden items-center gap-1.5 pr-1 sm:flex">
            <span className="inline-flex h-2 w-2 shrink-0 rounded-full bg-[var(--color-accent)]" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {t("workshop.activeSetupTitle")}
            </span>
            <span className="rounded-md border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--color-accent)]">
              {activeTechnology === "fdm" ? "FDM" : t("catalog.resinFilter")}
            </span>
          </div>

          <button
            type="button"
            data-testid="workshop-slot-printer"
            onClick={() => selectSection("printers")}
            title={t("workshop.activePrinterSlot")}
            className={`inline-flex min-h-11 sm:min-h-9 max-w-full shrink-0 items-center gap-1.5 rounded-lg border px-2.5 sm:px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
              section === "printers"
                ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
            }`}
          >
            <Printer
              className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span className="sr-only">{t("workshop.activePrinterSlot")}: </span>
            <span className="truncate max-w-[18ch] font-medium">
              {selectedPrinter?.name ?? "—"}
            </span>
          </button>

          <button
            type="button"
            data-testid="workshop-slot-material"
            onClick={() => selectSection("materials")}
            title={t("workshop.activeMaterialSlot")}
            className={`inline-flex min-h-11 sm:min-h-9 max-w-full shrink-0 items-center gap-1.5 rounded-lg border px-2.5 sm:px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
              section === "materials"
                ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
            }`}
          >
            <Boxes
              className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span className="sr-only">
              {t("workshop.activeMaterialSlot")}:{" "}
            </span>
            <span className="truncate max-w-[20ch] font-medium">
              {activeMaterialSummary}
            </span>
          </button>

          <button
            type="button"
            data-testid="workshop-slot-stock"
            onClick={() => selectSection("stock")}
            title={t("workshop.activeStockSlot")}
            className={`inline-flex min-h-11 sm:min-h-9 max-w-full shrink-0 items-center gap-1.5 rounded-lg border px-2.5 sm:px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
              section === "stock"
                ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
            }`}
          >
            {lowSpoolCount > 0 ? (
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 text-[var(--color-warning)]"
                aria-hidden="true"
              />
            ) : (
              <Spool
                className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                aria-hidden="true"
              />
            )}
            <span className="sr-only">{t("workshop.activeStockSlot")}: </span>
            <span className="truncate max-w-[18ch] font-medium">
              {lowSpoolCount > 0
                ? t("workshop.stockLowAlert", { count: lowSpoolCount })
                : t("workshop.stockNormal", { count: spools.length })}
            </span>
          </button>

          <button
            type="button"
            data-testid="workshop-slot-channel"
            onClick={() => selectSection("marketplaces")}
            title={t("workshop.activeChannelSlot")}
            className={`inline-flex min-h-11 sm:min-h-9 max-w-full shrink-0 items-center gap-1.5 rounded-lg border px-2.5 sm:px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
              section === "marketplaces"
                ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                : "border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
            }`}
          >
            <Store
              className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <span className="sr-only">{t("workshop.activeChannelSlot")}: </span>
            <span className="truncate max-w-[20ch] font-medium">
              {selectedMarketplace
                ? `${selectedMarketplace.name} (${selectedMarketplace.feePercent}%)`
                : "—"}
            </span>
          </button>
        </div>

        <button
          type="button"
          data-testid="workshop-open-calculator-btn"
          onClick={() => onTabChange("calculator")}
          className="hidden sm:inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg bg-[var(--color-accent-fill)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent-fill-fg)] transition-colors hover:bg-[var(--color-accent-fill-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] lg:self-auto font-display"
        >
          <Calculator className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("workshop.openInCalculator")}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <div
        className="surface flex gap-1 overflow-x-auto rounded-xl border border-[var(--color-border)] p-1 [scrollbar-width:none] sm:grid sm:grid-cols-3 sm:gap-1.5 sm:p-1.5 lg:flex lg:flex-wrap lg:items-center"
        role="tablist"
        aria-label={t("workshop.title")}
      >
        {SECTIONS.map(({ id, label, icon: Icon }) => {
          const selected = section === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`workshop-tab-${id}`}
              aria-controls="workshop-panel"
              aria-selected={selected}
              onClick={() => selectSection(id)}
              className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 max-sm:shrink-0 max-sm:whitespace-nowrap py-2 text-center text-xs font-semibold leading-tight transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:text-[13px] lg:flex-1 lg:min-w-fit lg:whitespace-nowrap ${
                selected
                  ? "border-[var(--color-accent-fill)] bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(label)}</span>
            </button>
          );
        })}
      </div>

      <div
        id="workshop-panel"
        role="tabpanel"
        aria-labelledby={`workshop-tab-${section}`}
        className="min-w-0"
      >
        {section === "business" ? (
          <WorkshopBusinessProfileView />
        ) : section === "toolbox" ? (
          <MakerToolboxView />
        ) : section === "stock" ? (
          <div className="flex flex-col gap-4">
            {/* Stock presentation toggle: the full management view or the
                compact shelf. The choice persists in the declared
                open3dcalc_layout_v1 preference (layoutStore.stockView). */}
            <div
              role="group"
              aria-label={t("workshop.stockViewLabel")}
              className="surface flex w-fit items-center gap-1 rounded-xl border border-[var(--color-border)] p-1"
            >
              {(
                [
                  ["manager", "workshop.stockViewManager"],
                  ["shelf", "workshop.stockViewShelf"],
                ] as const
              ).map(([view, labelKey]) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={stockView === view}
                  onClick={() => setStockView(view)}
                  className={`min-h-10 sm:min-h-9 rounded-lg px-3.5 sm:px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                    stockView === view
                      ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {t(labelKey)}
                </button>
              ))}
            </div>
            {stockView === "manager" ? (
              <SpoolManagerView onTabChange={onTabChange} />
            ) : (
              <SpoolShelf onUseInCalculator={() => onTabChange("calculator")} />
            )}
          </div>
        ) : (
          <CatalogTab
            activeSection={section}
            showHeader={false}
            showSectionTabs={false}
            onOpenCalculator={() => onTabChange("calculator")}
          />
        )}
      </div>
    </section>
  );
}
