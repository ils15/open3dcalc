import React, { Suspense, lazy, useState } from "react";
import {
  TrendingUp,
  DollarSign,
  Layers,
  Clock,
  Package,
  Percent,
  Plus,
  ArrowUpRight,
  Info,
  ShieldCheck,
  Boxes,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useTranslation } from "react-i18next";
import { Tab } from "@/shared/components/AppShell/tabs";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { useSpoolStore, isLowStockSpool } from "@/shared/stores/spoolStore";
import { LOW_STOCK_GRAMS } from "@/shared/components/SpoolShelf/SpoolCard";
import { useIsDemoMode } from "@/shared/hooks/useDemoMode";
import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import { useReducedMotion } from "@/shared/hooks/useReducedMotion";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useWorkspaceContainerClass } from "./workspaceWidth";
import { splitHoursMinutes } from "@/shared/lib/format";

/* A5: the four workspaces are lazy-mounted so a workspace nobody opens never
   pays for its chart/heatmap code. */
const MaterialEfficiencyHeatmap = lazy(() =>
  import("@/shared/components/Dashboard/MaterialEfficiencyHeatmap").then(
    (m) => ({ default: m.MaterialEfficiencyHeatmap }),
  ),
);

const ProfitAnalyticsModule = lazy(() =>
  import("@/shared/components/Dashboard/ProfitAnalyticsModule").then((m) => ({
    default: m.ProfitAnalyticsModule,
  })),
);

type Workspace = "finance" | "pricing" | "operations" | "engineering";

const WORKSPACES: {
  id: Workspace;
  labelKey: string;
  icon: typeof TrendingUp;
}[] = [
  { id: "finance", labelKey: "dashboard.ws.finance", icon: TrendingUp },
  { id: "pricing", labelKey: "dashboard.ws.pricing", icon: DollarSign },
  { id: "operations", labelKey: "dashboard.ws.operations", icon: Boxes },
  { id: "engineering", labelKey: "dashboard.ws.engineering", icon: Layers },
];

interface StudioDashboardViewProps {
  onTabChange: (tab: Tab) => void;
}

export const StudioDashboardView: React.FC<StudioDashboardViewProps> = ({
  onTabChange,
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n?.language || "pt-BR";
  const { format: formatCurrency, symbol: currencySymbol } = useCurrency();
  const containerWidthClass = useWorkspaceContainerClass();
  const isDemoMode = useIsDemoMode();
  const entries = useHistoryStore((s) => s.entries);
  const printers = useCatalogStore((s) => s.printers);
  const salesChannels = useCatalogStore((s) => s.marketplaces);
  const spools = useSpoolStore((s) => s.spools);
  // recharts animates in JS, so the CSS backstop for reduced motion cannot
  // reach it — the chart has to honour the preference itself.
  const prefersReduced = useReducedMotion();

  const [workspace, setWorkspace] = useState<Workspace>("finance");
  const [activeRange, setActiveRange] = useState<
    "7d" | "30d" | "month" | "all"
  >("30d");
  const isUsingDemo = isDemoMode;
  const now = new Date();
  const rangeStart = new Date(now);
  if (activeRange === "7d") rangeStart.setDate(now.getDate() - 6);
  if (activeRange === "30d") rangeStart.setDate(now.getDate() - 29);
  if (activeRange === "month") rangeStart.setDate(1);
  rangeStart.setHours(0, 0, 0, 0);
  const visibleEntries =
    activeRange === "all"
      ? entries
      : entries.filter((entry) => entry.timestamp >= rangeStart.getTime());
  const hasRealData = visibleEntries.length > 0;

  // The dashboard reports saved calculations, not completed orders. Weight
  // units remain separate: FDM is grams while resin is millilitres.
  const realRevenue = visibleEntries.reduce(
    (sum, entry) => sum + entry.sellPrice,
    0,
  );
  const realProfit = visibleEntries.reduce(
    (sum, entry) => sum + entry.profit,
    0,
  );
  const realCost = visibleEntries.reduce(
    (sum, entry) => sum + entry.totalCost,
    0,
  );
  const realMachineHours = visibleEntries.reduce((sum, entry) => {
    const snapshot = entry.snapshot;
    return (
      sum +
      (entry.type === "fdm"
        ? (snapshot?.fdmPrintParams.printTimeHours ?? 0)
        : (snapshot?.resinPrintParams.printTimeHours ?? 0))
    );
  }, 0);
  const fdmMaterialByType = new Map<string, number>();
  const hoursByMaterial = new Map<string, number>();
  let realFdmGrams = 0;
  let realResinMl = 0;
  const fdmCalculations = visibleEntries.filter(
    (entry) => entry.type === "fdm",
  ).length;
  const resinCalculations = visibleEntries.filter(
    (entry) => entry.type === "resin",
  ).length;
  for (const entry of visibleEntries) {
    const snapshot = entry.snapshot;
    if (!snapshot) continue;
    if (entry.type === "fdm") {
      const material =
        snapshot.fdmMaterial.type ||
        (snapshot.fdmAmsEnabled && snapshot.fdmAmsSlots?.length
          ? (snapshot.fdmAmsSlots.find((slot) => slot.enabled)?.materialType ??
            "FDM")
          : "FDM");
      let grams = 0;
      if (snapshot.fdmAmsEnabled && snapshot.fdmAmsSlots?.length) {
        for (const slot of snapshot.fdmAmsSlots) {
          if (!slot.enabled) continue;
          grams +=
            slot.weightUsedGrams +
            slot.purgeWeightGrams +
            slot.transitionPurgeGrams;
        }
      } else {
        grams =
          snapshot.fdmMaterial.weightUsed + snapshot.fdmMaterial.purgeWeight;
      }
      if (grams > 0) {
        fdmMaterialByType.set(
          material,
          (fdmMaterialByType.get(material) ?? 0) + grams,
        );
        realFdmGrams += grams;
      }
      const hours = snapshot.fdmPrintParams.printTimeHours ?? 0;
      if (hours > 0) {
        hoursByMaterial.set(
          material,
          (hoursByMaterial.get(material) ?? 0) + hours,
        );
      }
    } else {
      realResinMl += snapshot.resinMaterial.volumeUsedMl;
    }
  }
  const calculationCount = isUsingDemo ? 9 : visibleEntries.length;
  const revenue = isUsingDemo ? 3737.94 : realRevenue;
  const netProfit = isUsingDemo ? 1980.05 : realProfit;
  const cost = isUsingDemo ? 1457.13 : realCost;
  const machineHours = isUsingDemo ? 106.5 : realMachineHours;
  const fdmGrams = isUsingDemo ? 4020 : realFdmGrams;
  const resinMillilitres = isUsingDemo ? 140 : realResinMl;
  const avgTicket = calculationCount > 0 ? revenue / calculationCount : 0;
  const marginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;

  // ── Pricing workspace derivations (saved entries only) ──
  const aboveBreakEven = visibleEntries.filter((entry) => entry.profit > 0);
  const aboveBreakEvenPct =
    visibleEntries.length > 0
      ? (aboveBreakEven.length / visibleEntries.length) * 100
      : 0;
  const topEntries = [...visibleEntries]
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 5);
  const marginByMaterial = [...fdmMaterialByType.entries()].flatMap(
    ([material]) => {
      const materialEntries = visibleEntries.filter(
        (entry) =>
          entry.type === "fdm" &&
          (entry.snapshot?.fdmMaterial.type ?? "FDM") === material,
      );
      const sell = materialEntries.reduce((sum, e) => sum + e.sellPrice, 0);
      const profit = materialEntries.reduce((sum, e) => sum + e.profit, 0);
      return sell > 0
        ? [
            {
              material,
              margin: (profit / sell) * 100,
              count: materialEntries.length,
            },
          ]
        : [];
    },
  );

  // ── Operations workspace derivations ──
  const lowSpools = spools.filter((spool) =>
    isLowStockSpool(spool, LOW_STOCK_GRAMS),
  );
  const failureRates = visibleEntries.flatMap((entry) => {
    const params =
      entry.type === "fdm"
        ? entry.snapshot?.fdmPrintParams
        : entry.snapshot?.resinPrintParams;
    if (!params || params.failureMode !== "percent") return [];
    const rate = params.failureValue * (params.riskMultiplier ?? 1);
    return Number.isFinite(rate) ? [rate] : [];
  });
  const avgFailureRate =
    failureRates.length > 0
      ? failureRates.reduce((sum, rate) => sum + rate, 0) / failureRates.length
      : null;

  // Performance chart data
  const revenueChartData = isUsingDemo
    ? [
        { daysAgo: 23, preco: 450, lucro: 240, custo: 210 },
        { daysAgo: 20, preco: 180, lucro: 95, custo: 85 },
        { daysAgo: 14, preco: 620, lucro: 330, custo: 290 },
        { daysAgo: 12, preco: 320, lucro: 170, custo: 150 },
        { daysAgo: 9, preco: 480, lucro: 255, custo: 225 },
        { daysAgo: 8, preco: 390, lucro: 205, custo: 185 },
        { daysAgo: 6, preco: 1250, lucro: 670, custo: 580 },
        { daysAgo: 5, preco: 210, lucro: 110, custo: 100 },
        { daysAgo: 3, preco: 80, lucro: 42, custo: 38 },
      ].map(({ daysAgo, ...point }) => ({
        ...point,
        date: new Date(now.getTime() - daysAgo * 86_400_000).toLocaleDateString(
          locale,
          { day: "2-digit", month: "2-digit" },
        ),
      }))
    : hasRealData
      ? [...visibleEntries].reverse().reduce<
          {
            date: string;
            dateKey: string;
            preco: number;
            lucro: number;
            custo: number;
          }[]
        >((points, entry) => {
          const date = new Date(entry.timestamp);
          const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
          const label = date.toLocaleDateString(locale, {
            day: "2-digit",
            month: "2-digit",
          });
          const point = points.find((item) => item.dateKey === dateKey);
          if (point) {
            point.preco += entry.sellPrice;
            point.lucro += entry.profit;
            point.custo += entry.totalCost;
          } else {
            points.push({
              date: label,
              dateKey,
              preco: entry.sellPrice,
              lucro: entry.profit,
              custo: entry.totalCost,
            });
          }
          return points;
        }, [])
      : [];

  // The material chart is FDM-only because FDM grams and resin millilitres
  // cannot be combined into one truthful total.
  const materialData = isUsingDemo
    ? [
        { name: "PLA", value: 1235, color: "var(--color-accent)" },
        { name: "PETG", value: 280, color: "var(--color-positive)" },
        { name: "PLA Silk", value: 1470, color: "var(--color-info)" },
        {
          name: "Nylon (PA)",
          value: 1035,
          color: "var(--color-cost-filament)",
        },
      ]
    : [...fdmMaterialByType.entries()].map(([name, value], index) => ({
        name,
        value: Math.round(value),
        color: [
          "var(--color-accent)",
          "var(--color-info)",
          "var(--color-positive)",
          "var(--color-warning)",
          "var(--color-cost-filament)",
        ][index % 5],
      }));

  const totalMaterialWeight = materialData.reduce(
    (acc, curr) => acc + curr.value,
    0,
  );

  return (
    <div
      className={`${containerWidthClass} flex flex-col gap-3.5 sm:gap-5 pb-16 text-text-primary`}
    >
      {/* Top Notice if in Normal Mode without data */}
      {!isDemoMode && !hasRealData && (
        <div className="bg-surface-overlay border border-accent/30 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-accent-subtle border border-accent/40 flex items-center justify-center shrink-0 text-accent">
              <Info className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-text-primary">
                {entries.length === 0
                  ? t("dashboardView.waitingTitle")
                  : t("dashboardView.periodEmptyTitle")}
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {t("dashboardView.waitingDesc")}
                {entries.length === 0
                  ? t("dashboardView.waitingFirst")
                  : t("dashboardView.waitingOlder")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => onTabChange("calculator")}
              className="min-h-11 sm:min-h-9 px-3.5 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md font-display"
            >
              Ir à calculadora
            </button>
            <button
              onClick={() => useDemoModeStore.getState().enter()}
              className="min-h-11 sm:min-h-9 px-3 py-2 rounded-lg bg-surface-raised hover:bg-surface-overlay border border-accent/40 text-accent text-xs font-semibold transition-all"
            >
              Ativar Modo Demo
            </button>
          </div>
        </div>
      )}

      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-4">
        <div className="hidden sm:block">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-text-primary tracking-tight flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-accent shrink-0" />
              Painel de Gestão & Oficina 3D
            </h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-accent-subtle text-accent border border-accent/30">
              {calculationCount}{" "}
              {calculationCount === 1 ? "cálculo" : "cálculos"}
            </span>
          </div>
          <p className="text-xs text-text-secondary mt-0.5">
            {t("dashboardView.subtitle")}
          </p>
        </div>

        {/* Right action filters and buttons */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Time filters */}
          <div
            role="group"
            aria-label={t("dashboardView.periodLabel")}
            className="flex items-center bg-surface-raised border border-border-subtle rounded-lg p-0.5 text-xs font-medium max-sm:w-full"
          >
            <button
              type="button"
              aria-pressed={activeRange === "7d"}
              onClick={() => setActiveRange("7d")}
              className={`min-h-11 sm:min-h-10 max-sm:flex-1 px-2.5 py-1.5 rounded-md transition-colors ${
                activeRange === "7d"
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] font-bold"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              7 Dias
            </button>
            <button
              type="button"
              aria-pressed={activeRange === "30d"}
              onClick={() => setActiveRange("30d")}
              className={`min-h-11 sm:min-h-10 max-sm:flex-1 px-2.5 py-1.5 rounded-md transition-colors ${
                activeRange === "30d"
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] font-bold"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              30 Dias
            </button>
            <button
              type="button"
              aria-pressed={activeRange === "month"}
              onClick={() => setActiveRange("month")}
              className={`min-h-11 sm:min-h-10 max-sm:flex-1 px-2.5 py-1.5 rounded-md transition-colors ${
                activeRange === "month"
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] font-bold"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Este Mês
            </button>
            <button
              type="button"
              aria-pressed={activeRange === "all"}
              onClick={() => setActiveRange("all")}
              className={`min-h-11 sm:min-h-10 max-sm:flex-1 px-2.5 py-1.5 rounded-md transition-colors ${
                activeRange === "all"
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] font-bold"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Tudo
            </button>
          </div>

          <button
            onClick={() => onTabChange("calculator")}
            className="hidden sm:flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-colors shadow-sm font-display"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("dashboardView.newCalc")}</span>
          </button>

          <button
            onClick={() => onTabChange("history")}
            className="hidden sm:flex min-h-10 items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-raised hover:bg-surface-overlay border border-border-subtle text-text-secondary text-xs font-semibold transition-colors"
          >
            <Clock className="w-3.5 h-3.5 text-accent" />
            <span>
              {t("dashboardView.historyBtn", { count: calculationCount })}
            </span>
          </button>

          <button
            onClick={() => onTabChange("catalog")}
            className="hidden sm:flex min-h-10 items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-raised hover:bg-surface-overlay border border-border-subtle text-text-secondary text-xs font-semibold transition-colors"
          >
            <Package className="w-3.5 h-3.5 text-accent" />
            <span>{t("dashboardView.workshopBtn")}</span>
          </button>
        </div>
      </div>

      {/* A5: workspace switcher — four distinct, data-backed contents */}
      <div
        role="tablist"
        aria-label={t("dashboard.ws.label")}
        className="surface grid grid-cols-4 gap-0.5 rounded-xl border border-border-subtle p-1 sm:gap-1.5 sm:p-1.5"
      >
        {WORKSPACES.map(({ id, labelKey, icon: Icon }) => {
          const selected = workspace === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="dashboard-ws-panel"
              onClick={() => setWorkspace(id)}
              className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-0.5 py-1.5 sm:px-2 sm:py-2 text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:gap-2 sm:text-xs ${
                selected
                  ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                  : "text-text-secondary hover:bg-surface-overlay hover:text-text-primary"
              }`}
            >
              <Icon
                className="hidden h-4 w-4 shrink-0 sm:block"
                aria-hidden="true"
              />
              <span className="text-center leading-tight">{t(labelKey)}</span>
            </button>
          );
        })}
      </div>

      <div
        id="dashboard-ws-panel"
        role="tabpanel"
        aria-label={t(
          WORKSPACES.find((w) => w.id === workspace)?.labelKey ??
            "dashboard.ws.finance",
        )}
        className="flex min-w-0 flex-col gap-3.5 sm:gap-5"
      >
        {workspace === "finance" && (
          <>
            {/* Primary Financial Hero Trio */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
              {/* Faturamento */}
              <div className="bg-surface-raised border border-border-subtle rounded-2xl p-3 sm:p-5 flex flex-col justify-between shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-text-secondary">
                    {t("dashboardView.revenueLabel")}
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-subtle border border-border-accent text-accent">
                    <DollarSign className="w-4 h-4" />
                  </span>
                </div>
                <div className="my-1 sm:my-3">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-text-primary">
                    {formatCurrency(revenue)}
                  </span>
                </div>
                <div className="text-xs text-text-muted">
                  {t("dashboardView.savedInPeriod", {
                    count: calculationCount,
                  })}
                </div>
              </div>

              {/* Lucro Líquido */}
              <div className="bg-surface-raised border border-positive/30 rounded-2xl p-3 sm:p-5 flex flex-col justify-between shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-positive">
                    {t("dashboardView.profitLabel")}
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-positive-subtle border border-positive/30 text-positive">
                    <Percent className="w-4 h-4" />
                  </span>
                </div>
                <div className="my-1 sm:my-3">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-positive">
                    {formatCurrency(netProfit)}
                  </span>
                </div>
                <div className="text-xs text-positive font-semibold flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t("dashboardView.marginLiquid", {
                      pct: Math.round(marginPct),
                    })}
                  </span>
                </div>
              </div>

              {/* Custo Fabril */}
              <div className="bg-surface-raised border border-border-subtle rounded-2xl p-3 sm:p-5 flex flex-col justify-between shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-bold text-text-secondary">
                    {t("dashboardView.costLabel")}
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-sunken border border-border-subtle text-text-secondary">
                    <Layers className="w-4 h-4" />
                  </span>
                </div>
                <div className="my-1 sm:my-3">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-text-primary">
                    {formatCurrency(cost)}
                  </span>
                </div>
                <div className="text-xs text-text-muted">
                  {t("dashboardView.costSum")}
                </div>
              </div>
            </div>

            {/* Operational Telemetry Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Horas Máquina */}
              <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-semibold text-text-muted">
                    {t("dashboardView.hoursLabel")}
                  </div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums text-text-primary">
                    {splitHoursMinutes(machineHours).hours}h{" "}
                    {splitHoursMinutes(machineHours).minutes}m
                  </div>
                  <div className="text-[11px] text-text-muted truncate">
                    {t("dashboardView.hoursHint")}
                  </div>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
                  <Clock className="w-4 h-4" />
                </span>
              </div>

              {/* Consumo Total */}
              <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-semibold text-text-muted">
                    {t("dashboardView.consumptionLabel")}
                  </div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums text-text-primary">
                    {fdmGrams.toLocaleString(locale, {
                      maximumFractionDigits: 0,
                    })}{" "}
                    g
                  </div>
                  <div className="text-[11px] text-text-muted truncate">
                    {t("dashboardView.resinMl", {
                      ml: resinMillilitres.toLocaleString(locale, {
                        maximumFractionDigits: 1,
                      }),
                    })}
                  </div>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info-subtle text-info">
                  <Package className="w-4 h-4" />
                </span>
              </div>

              {/* Ticket Médio */}
              <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-semibold text-text-muted">
                    {t("dashboardView.avgTicketLabel")}
                  </div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums text-text-primary">
                    {formatCurrency(avgTicket)}
                  </div>
                  <div className="text-[11px] text-text-muted truncate">
                    {t("dashboardView.avgTicketHint")}
                  </div>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-subtle text-accent">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* Live activity counts: only history/configuration data, no inferred
          machine state or fabricated operational status. */}
            <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
              <div className="rounded-xl border border-border-subtle bg-surface-sunken/70 px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  {t("dashboardView.fdmCalcs")}
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                  {isUsingDemo ? 7 : fdmCalculations}
                </div>
                <div className="text-[11px] text-text-secondary">
                  {t("dashboardView.inPeriod")}
                </div>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-sunken/70 px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  {t("dashboardView.resinCalcs")}
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                  {isUsingDemo ? 2 : resinCalculations}
                </div>
                <div className="text-[11px] text-text-secondary">
                  {t("dashboardView.inPeriod")}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange("catalog")}
                className="rounded-lg border border-border-subtle bg-surface-sunken/70 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  {t("dashboardView.customPrinters")}
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                  {printers.filter((printer) => printer.custom).length}
                </div>
                <div className="text-[11px] text-accent font-medium">
                  {t("dashboardView.seeWorkshop")}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onTabChange("marketplace")}
                className="rounded-lg border border-border-subtle bg-surface-sunken/70 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  {t("dashboardView.customChannels")}
                </div>
                <div className="mt-0.5 text-lg font-bold tabular-nums text-text-primary">
                  {salesChannels.filter((channel) => channel.custom).length}
                </div>
                <div className="text-[11px] text-accent font-medium">
                  {t("dashboardView.seeWorkshop")}
                </div>
              </button>
            </div>

            {/* Charts Row: Financial Area Chart (Left) and Donut Material Chart (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: Financial Performance Chart */}
              <div className="lg:col-span-2 bg-surface-raised border border-border-subtle rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                      {t("dashboardView.revenueChartTitle")}
                    </h2>
                    <span className="text-[11px] text-text-secondary">
                      {t("dashboardView.revenueChartSub")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="flex items-center gap-1.5 text-accent font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-accent"></span>{" "}
                      Preço sugerido
                    </span>
                    <span className="flex items-center gap-1.5 text-positive font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-positive"></span>{" "}
                      Lucro
                    </span>
                    <span className="flex items-center gap-1.5 text-text-secondary font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-text-muted"></span>{" "}
                      Custo
                    </span>
                  </div>
                </div>

                <div className="relative h-64 w-full">
                  {!isUsingDemo && revenueChartData.length === 0 && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg border border-dashed border-border-subtle text-sm text-text-secondary">
                      {t("dashboardView.noDataInPeriod")}
                    </div>
                  )}
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={revenueChartData}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient
                          id="colorVenda"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="var(--color-accent)"
                            stopOpacity={0.4}
                          />
                          <stop
                            offset="95%"
                            stopColor="var(--color-accent)"
                            stopOpacity={0.0}
                          />
                        </linearGradient>
                        <linearGradient
                          id="colorLucro"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="var(--color-positive)"
                            stopOpacity={0.4}
                          />
                          <stop
                            offset="95%"
                            stopColor="var(--color-positive)"
                            stopOpacity={0.0}
                          />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="date"
                        stroke="var(--color-text-muted)"
                        fontSize={11}
                        tickLine={false}
                      />
                      <YAxis
                        stroke="var(--color-text-muted)"
                        fontSize={11}
                        tickLine={false}
                        width={64}
                        tickFormatter={(v) => `${currencySymbol}${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--color-bg-elevated)",
                          borderColor: "var(--color-text-secondary)",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                        formatter={(val) => [formatCurrency(Number(val)), ""]}
                      />
                      <Area
                        type="monotone"
                        dataKey="preco"
                        stroke="var(--color-accent)"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#colorVenda)"
                        isAnimationActive={!prefersReduced}
                      />
                      <Area
                        type="monotone"
                        dataKey="lucro"
                        stroke="var(--color-positive)"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#colorLucro)"
                        isAnimationActive={!prefersReduced}
                      />
                      <Area
                        type="monotone"
                        dataKey="custo"
                        stroke="var(--color-text-muted)"
                        strokeWidth={1.5}
                        fill="transparent"
                        fillOpacity={0}
                        isAnimationActive={!prefersReduced}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Right: Material Consumption Donut */}
              <div className="bg-surface-raised border border-border-subtle rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h2 className="text-base font-bold text-text-primary">
                      {t("dashboardView.materialTitle")}
                    </h2>
                    <span className="text-[11px] text-text-secondary">
                      Total: {totalMaterialWeight.toLocaleString(locale)} g no
                      histórico
                    </span>
                  </div>
                  <button
                    onClick={() => onTabChange("inventory")}
                    className="inline-flex min-h-11 sm:min-h-8 items-center rounded-lg px-2 -mr-2 text-xs text-accent hover:bg-surface-overlay font-semibold transition-colors"
                  >
                    {t("dashboardView.stockLink")}
                  </button>
                </div>

                <div className="relative flex h-48 w-full items-center justify-center">
                  {materialData.length === 0 ? (
                    <div className="text-center text-sm text-text-secondary">
                      {t("dashboardView.noFdmConsumption")}
                    </div>
                  ) : (
                    <>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={materialData}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={75}
                            paddingAngle={3}
                            dataKey="value"
                            isAnimationActive={!prefersReduced}
                          >
                            {materialData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "var(--color-bg-elevated)",
                              borderColor: "var(--color-text-secondary)",
                              borderRadius: "8px",
                              fontSize: "12px",
                            }}
                            formatter={(val) => [`${val} g`, "Consumo"]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-base font-extrabold text-text-primary">
                          {totalMaterialWeight.toLocaleString(locale)} g
                        </span>
                        <span className="text-[10px] uppercase text-text-secondary">
                          FDM
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-text-secondary mt-2">
                  {materialData.map((mat) => (
                    <div
                      key={mat.name}
                      className="flex items-center gap-1.5 truncate"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: mat.color }}
                      ></span>
                      <span className="truncate">{mat.name}</span>
                      <span className="text-text-muted tabular-nums ml-auto">
                        {mat.value.toLocaleString(locale)} g
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {workspace === "pricing" && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-surface-raised p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  Margem média no período
                </div>
                <div className="mt-1 text-xl font-bold text-positive">
                  {Math.round(marginPct)}%
                </div>
                <div className="text-[11px] text-text-secondary">
                  sobre {formatCurrency(revenue)} de venda
                </div>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-raised p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  Acima do ponto de equilíbrio
                </div>
                <div className="mt-1 text-xl font-bold text-text-primary">
                  {Math.round(aboveBreakEvenPct)}%
                </div>
                <div className="text-[11px] text-text-secondary">
                  {aboveBreakEven.length} de {visibleEntries.length} cálculos
                  com lucro
                </div>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-raised p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  Margem por material (FDM)
                </div>
                <div className="mt-1 space-y-1">
                  {marginByMaterial.length === 0 ? (
                    <div className="text-[11px] text-text-secondary">
                      Sem cálculos FDM no período.
                    </div>
                  ) : (
                    marginByMaterial.map((row) => (
                      <div
                        key={row.material}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-text-secondary">
                          {row.material}
                        </span>
                        <span className="tabular-nums font-semibold text-text-primary">
                          {Math.round(row.margin)}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-raised">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-text-primary">
                    Cálculos mais lucrativos
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Ranking do lucro por peça {t("dashboardView.inPeriod")}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange("history")}
                  className="inline-flex min-h-11 sm:min-h-9 items-center rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:bg-surface-overlay hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {t("dashboardView.openHistory")}
                </button>
              </div>
              {topEntries.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-text-secondary">
                  Nenhum cálculo salvo para exibir.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {topEntries.map((entry, index) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-5 shrink-0 text-center tabular-nums text-xs font-bold text-text-muted">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-text-primary">
                            {entry.name ||
                              entry.summary ||
                              t("dashboardView.unnamed")}
                          </div>
                          <div className="text-[11px] text-text-secondary">
                            {entry.type === "fdm" ? "FDM" : "Resina"} ·{" "}
                            {new Date(entry.timestamp).toLocaleDateString(
                              locale,
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold text-positive">
                          {formatCurrency(entry.profit)}
                        </div>
                        <div className="text-[11px] text-text-secondary">
                          margem{" "}
                          {entry.sellPrice > 0
                            ? Math.round((entry.profit / entry.sellPrice) * 100)
                            : 0}
                          %
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {hasRealData && (
              <Suspense
                fallback={
                  <div className="rounded-2xl border border-border-subtle bg-surface-raised p-8 text-center text-sm text-text-secondary">
                    {t("dashboard.loadingCharts")}
                  </div>
                }
              >
                <ProfitAnalyticsModule entries={visibleEntries} />
              </Suspense>
            )}
          </>
        )}

        {workspace === "operations" && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-surface-raised p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  Carretéis cadastrados
                </div>
                <div className="mt-1 text-xl font-bold text-text-primary">
                  {spools.length}
                </div>
                <div className="text-[11px] text-text-secondary">
                  {spools.length - lowSpools.length} com estoque saudável
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange("inventory")}
                className="rounded-lg border border-border-subtle bg-surface-raised p-3.5 text-left transition-colors hover:bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  Estoque baixo (&lt;{LOW_STOCK_GRAMS}g)
                </div>
                <div
                  className={`mt-1 text-xl font-bold ${
                    lowSpools.length > 0 ? "text-warning" : "text-positive"
                  }`}
                >
                  {lowSpools.length}
                </div>
                <div className="text-[11px] text-text-secondary">
                  {t("dashboardView.seeWorkshop")}
                </div>
              </button>
              <div className="rounded-xl border border-border-subtle bg-surface-raised p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                  Risco médio de falha (estimativa)
                </div>
                <div className="mt-1 text-xl font-bold text-text-primary">
                  {avgFailureRate !== null
                    ? `${avgFailureRate.toFixed(1)}%`
                    : "—"}
                </div>
                <div className="text-[11px] text-text-secondary">
                  taxa declarada nos {failureRates.length} cálculos do período
                </div>
              </div>
            </div>

            <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-raised">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-warning" />
                    Carretéis com estoque baixo
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Abaixo de {LOW_STOCK_GRAMS} g restantes — recomenda-se
                    reposição.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange("inventory")}
                  className="inline-flex min-h-11 sm:min-h-9 items-center rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:bg-surface-overlay hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Abrir Estoque
                </button>
              </div>
              {lowSpools.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-text-secondary">
                  Nenhum carretel em nível baixo. Estoque saudável.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {lowSpools.map((spool) => (
                    <li
                      key={spool.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="size-3 shrink-0 rounded-full border border-border-subtle"
                          style={{ backgroundColor: spool.colorHex }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-text-primary">
                            {spool.material} • {spool.color}
                          </div>
                          <div className="text-[11px] text-text-secondary">
                            {spool.brand}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right text-sm font-bold text-warning">
                        {spool.weightGrams} g restantes
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        {workspace === "engineering" && (
          <>
            <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-raised">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-text-primary">
                    Eficiência por material
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Lucro por grama dos cálculos salvos no período.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange("history")}
                  className="inline-flex min-h-11 sm:min-h-9 items-center rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:bg-surface-overlay hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {t("dashboardView.openHistory")}
                </button>
              </div>
              <div className="p-5">
                {hasRealData ? (
                  <Suspense
                    fallback={
                      <p className="py-8 text-center text-sm text-text-secondary">
                        {t("dashboard.loadingCharts")}
                      </p>
                    }
                  >
                    <MaterialEfficiencyHeatmap entries={visibleEntries} />
                  </Suspense>
                ) : (
                  <p className="py-8 text-center text-sm text-text-secondary">
                    Nenhum cálculo salvo para analisar neste período.
                  </p>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-raised">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-text-primary">
                    Tempo de máquina por material
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Horas estimadas nos cálculos FDM salvos.
                  </p>
                </div>
              </div>
              {hoursByMaterial.size === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-text-secondary">
                  Nenhum tempo registrado no período.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {[...hoursByMaterial.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([material, hours]) => (
                      <li
                        key={material}
                        className="flex items-center justify-between px-5 py-3 text-sm"
                      >
                        <span className="font-semibold text-text-primary">
                          {material}
                        </span>
                        <span className="tabular-nums text-text-secondary">
                          {splitHoursMinutes(hours).hours}h{" "}
                          {splitHoursMinutes(hours).minutes}m
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-raised">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-text-primary">
              {t("dashboardView.recentTitle")}
            </h2>
            <p className="text-[11px] text-text-secondary">
              Histórico salvo neste dispositivo, respeitando o período
              selecionado.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onTabChange("history")}
            className="inline-flex min-h-11 sm:min-h-9 items-center rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:bg-surface-overlay hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {t("dashboardView.openHistory")}
          </button>
        </div>
        {visibleEntries.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-text-secondary">
            {isUsingDemo
              ? t("dashboardView.noRecentDemo")
              : t("dashboardView.noRecent")}
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {visibleEntries.slice(0, 5).map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-text-primary">
                    {entry.name || entry.summary || t("dashboardView.unnamed")}
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    {entry.type === "fdm" ? "FDM" : "Resina"} ·{" "}
                    {new Date(entry.timestamp).toLocaleString(locale, {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-sm font-bold text-text-primary">
                    {formatCurrency(entry.sellPrice)}
                  </div>
                  <div className="text-[11px] text-text-secondary">
                    custo {formatCurrency(entry.totalCost)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
