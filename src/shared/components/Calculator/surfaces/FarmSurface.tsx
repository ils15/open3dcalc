import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import {
  CalendarClock,
  CheckCircle2,
  Cpu,
  Factory,
  Layers,
  Play,
  Settings2,
  Wrench,
} from "lucide-react";

import { useFinancialBreakdown } from "@/shared/hooks/useFinancialBreakdown";
import {
  computeFarmCapacity,
  type DailyShiftHours,
  type FarmPrinterStatus,
} from "@/shared/lib/farmCapacity";
import { cn } from "@/shared/lib/cn";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { CalculationErrorState } from "@/shared/components/Results/CalculationErrorState";
import { ResultsPanel } from "@/shared/components/Results/ResultsPanel";

export interface FarmSurfaceProps {
  onManagePrinters?: () => void;
}

const SHIFT_OPTIONS: readonly DailyShiftHours[] = [8, 16, 24];

/**
 * Fourth calculator surface: Print Farm mode (Phase 7e + #358).
 *
 * Uses local fleet data from `useCatalogStore` to display machine status
 * (idle / printing / maintenance), assign batch plates across parallel
 * printers, compare office capacity vs. demand, and estimate real delivery
 * lead time in business days based on daily shift hours.
 */
export function FarmSurface({
  onManagePrinters,
}: FarmSurfaceProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));

  const printers = useCatalogStore((state) => state.printers);

  const {
    results,
    activeTab,
    productName,
    quantity,
    fdmPrintParams,
    resinPrintParams,
    fdmSales,
    resinSales,
    calculationIssues,
    setQuantity,
  } = useCalculatorStore(
    useShallow((state) => ({
      results: state.results,
      activeTab: state.activeTab,
      productName: state.productName,
      quantity: state.quantity,
      fdmPrintParams: state.fdmPrintParams,
      resinPrintParams: state.resinPrintParams,
      fdmSales: state.fdmSales,
      resinSales: state.resinSales,
      calculationIssues: state.calculationIssues,
      setQuantity: state.setQuantity,
    })),
  );

  const [sellOverride, setSellOverride] = useState<number | null>(null);
  const [batchQuantity, setBatchQuantity] = useState<number>(() =>
    Math.max(1, quantity || 1),
  );
  const [partsPerPlate, setPartsPerPlate] = useState<number>(1);
  const [prepMinutesPerPlate, setPrepMinutesPerPlate] = useState<number>(10);
  const [dailyShiftHours, setDailyShiftHours] = useState<DailyShiftHours>(8);
  const [printerStatuses, setPrinterStatuses] = useState<
    Record<string, FarmPrinterStatus>
  >({});
  const [assignedMap, setAssignedMap] = useState<Record<string, boolean>>({});
  const [batchApplied, setBatchApplied] = useState(false);

  const platePrintHours =
    activeTab === "resin"
      ? resinPrintParams.printTimeHours
      : fdmPrintParams.printTimeHours;

  const farmPrinters = useMemo(
    () =>
      printers.map((p, index) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        technology: p.technology,
        power: p.power,
        maintenancePerHour: p.maintenancePerHour,
        status: printerStatuses[p.id] ?? "idle",
        assignedToJob: assignedMap[p.id] ?? index < 2,
      })),
    [printers, printerStatuses, assignedMap],
  );

  const capacity = useMemo(
    () =>
      computeFarmCapacity({
        batchQuantity,
        partsPerPlate,
        platePrintHours,
        prepMinutesPerPlate,
        dailyShiftHours,
        printers: farmPrinters,
      }),
    [
      batchQuantity,
      partsPerPlate,
      platePrintHours,
      prepMinutesPerPlate,
      dailyShiftHours,
      farmPrinters,
    ],
  );

  const breakdown = useFinancialBreakdown({
    result: results,
    activeTab,
    sellOverride,
    fdmSales,
    resinSales,
  });

  const tr = (key: string, ptFallback: string, enFallback: string): string => {
    const resolved = t(key);
    if (resolved && resolved !== key) return resolved;
    return isEn ? enFallback : ptFallback;
  };

  const handleStatusChange = (id: string, status: FarmPrinterStatus) => {
    setPrinterStatuses((prev) => ({ ...prev, [id]: status }));
  };

  const handleToggleAssigned = (id: string, current: boolean) => {
    setAssignedMap((prev) => ({ ...prev, [id]: !current }));
  };

  const handleApplyBatchToCalculator = () => {
    setQuantity(batchQuantity);
    setBatchApplied(true);
    window.setTimeout(() => setBatchApplied(false), 1800);
  };

  const statusBadgeClass = (status: FarmPrinterStatus): string => {
    switch (status) {
      case "printing":
        return "bg-[var(--info-subtle)] text-[var(--info)] border-[var(--info)]/30";
      case "maintenance":
        return "bg-[var(--warning-subtle)] text-[var(--warning)] border-[var(--warning)]/30";
      case "idle":
      default:
        return "bg-[var(--positive-subtle)] text-[var(--positive)] border-[var(--positive)]/30";
    }
  };

  return (
    <div
      data-testid="farm-surface"
      className="grid grid-cols-1 gap-6 xl:grid-cols-12"
    >
      {/* Left: High-density Fleet & Batch Capacity Simulator */}
      <div className="space-y-5 xl:col-span-8">
        {/* Header Banner */}
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-raised)] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-accent)]/30 bg-[var(--accent-subtle)] text-[var(--accent)]">
                <Factory className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {tr(
                    "farm.title",
                    "Modo Farm — Frota & Prazo de Entrega",
                    "Farm Mode — Fleet & Lead Time",
                  )}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {productName.trim() ||
                    tr(
                      "farm.subtitle",
                      "Simule lotes em paralelo com as impressoras locais da oficina",
                      "Simulate parallel batches across your local workshop fleet",
                    )}
                </p>
              </div>
            </div>

            {onManagePrinters && (
              <button
                type="button"
                onClick={onManagePrinters}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--surface-sunken)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                {tr("farm.manageFleet", "Gerenciar Frota", "Manage Fleet")}
              </button>
            )}
          </div>

          {/* Fleet Status KPI Strip */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
                {tr("farm.kpi.total", "Frota Total", "Total Fleet")}
              </span>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {capacity.fleetSummary.total}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--positive-subtle)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--positive)]">
                {tr("farm.kpi.idle", "Livres", "Idle")}
              </span>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--positive)]">
                {capacity.fleetSummary.idle}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--info-subtle)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--info)]">
                {tr("farm.kpi.printing", "Imprimindo", "Printing")}
              </span>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--info)]">
                {capacity.fleetSummary.printing}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--warning-subtle)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--warning)]">
                {tr("farm.kpi.maintenance", "Manutenção", "Maintenance")}
              </span>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--warning)]">
                {capacity.fleetSummary.maintenance}
              </p>
            </div>
          </div>
        </section>

        {/* Batch & Shift Simulator */}
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-raised)] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              {tr(
                "farm.batchTitle",
                "Simulador de Lote & Capacidade",
                "Batch & Capacity Simulator",
              )}
            </h3>

            <button
              type="button"
              onClick={handleApplyBatchToCalculator}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-fill)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fill-fg)] transition-colors hover:bg-[var(--accent-fill-hover)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {batchApplied
                ? tr("farm.applied", "Lote aplicado!", "Batch applied!")
                : tr(
                    "farm.applyBatch",
                    `Aplicar ${batchQuantity} un. na Calculadora`,
                    `Apply ${batchQuantity} units to Calculator`,
                  )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--text-secondary)]">
                {tr("farm.batchQty", "Unidades no Lote", "Batch Units")}
              </span>
              <input
                type="number"
                min={1}
                value={batchQuantity}
                onChange={(e) =>
                  setBatchQuantity(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-input)] px-3 py-2 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--text-secondary)]">
                {tr("farm.partsPerPlate", "Peças / Bandeja", "Parts / Plate")}
              </span>
              <input
                type="number"
                min={1}
                value={partsPerPlate}
                onChange={(e) =>
                  setPartsPerPlate(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-input)] px-3 py-2 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--text-secondary)]">
                {tr("farm.prepMinutes", "Preparo / Bandeja (min)", "Prep / Plate (min)")}
              </span>
              <input
                type="number"
                min={0}
                value={prepMinutesPerPlate}
                onChange={(e) =>
                  setPrepMinutesPerPlate(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-input)] px-3 py-2 text-sm font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--border-accent)] focus:outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-[var(--text-secondary)]">
                {tr("farm.dailyShift", "Jornada Diária", "Daily Shift")}
              </span>
              <div
                role="group"
                aria-label={tr("farm.dailyShift", "Jornada Diária", "Daily Shift")}
                className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--surface-sunken)] p-1"
              >
                {SHIFT_OPTIONS.map((shift) => {
                  const active = dailyShiftHours === shift;
                  return (
                    <button
                      key={shift}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDailyShiftHours(shift)}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-semibold tabular-nums transition-colors",
                        active
                          ? "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {shift}h
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Capacity & Lead-Time Summary Row */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
                {tr("farm.totalPlates", "Bandejas", "Plates")}
              </span>
              <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {capacity.totalPlates}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
                {tr("farm.demandVsCap", "Demanda / Cap. Dia", "Demand / Day Cap.")}
              </span>
              <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {capacity.totalMachineHours}h / {capacity.dailyCapacityHours}h
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <span className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
                {tr("farm.parallelTime", "Tempo em Paralelo", "Parallel Wall Time")}
              </span>
              <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {capacity.parallelWallHours}h
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-accent)]/40 bg-[var(--accent-subtle)] p-3">
              <span className="flex items-center gap-1 text-[11px] font-mono uppercase text-[var(--accent)]">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                {tr("farm.leadTime", "Prazo Estimado", "Est. Lead Time")}
              </span>
              <p
                data-testid="farm-lead-time"
                className="mt-1 text-lg font-bold tabular-nums text-[var(--accent)]"
              >
                {capacity.estimatedBusinessDays !== null
                  ? isEn
                    ? `${capacity.estimatedBusinessDays} business ${capacity.estimatedBusinessDays === 1 ? "day" : "days"}`
                    : `${capacity.estimatedBusinessDays} ${capacity.estimatedBusinessDays === 1 ? "dia útil" : "dias úteis"}`
                  : "—"}
              </p>
            </div>
          </div>
        </section>

        {/* Always-visible Fleet Allocation Table */}
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-raised)] p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              {tr(
                "farm.fleetPanel",
                "Painel da Frota & Atribuição de Trabalho",
                "Fleet Panel & Job Assignment",
              )}
            </h3>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {capacity.fleetSummary.assigned}/{capacity.fleetSummary.total}{" "}
              {tr("farm.activeInJob", "no lote", "in batch")}
            </span>
          </div>

          <div className="space-y-2">
            {capacity.allocations.map((printer) => {
              const isMaintenance = printer.status === "maintenance";
              return (
                <div
                  key={printer.id}
                  data-testid={`farm-printer-${printer.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={
                        isEn
                          ? `Assign ${printer.name} to batch`
                          : `Atribuir ${printer.name} ao lote`
                      }
                      checked={printer.assignedToJob}
                      disabled={isMaintenance}
                      onChange={() =>
                        handleToggleAssigned(printer.id, printer.assignedToJob)
                      }
                      className="h-4 w-4 rounded border-[var(--border-default)] accent-[var(--accent)]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {printer.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {printer.brand} · {printer.technology.toUpperCase()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                        statusBadgeClass(printer.status),
                      )}
                    >
                      {printer.status === "printing" && (
                        <Play className="h-3 w-3" aria-hidden="true" />
                      )}
                      {printer.status === "maintenance" && (
                        <Wrench className="h-3 w-3" aria-hidden="true" />
                      )}
                      <select
                        aria-label={
                          isEn
                            ? `Status for ${printer.name}`
                            : `Status de ${printer.name}`
                        }
                        value={printer.status}
                        onChange={(e) =>
                          handleStatusChange(
                            printer.id,
                            e.target.value as FarmPrinterStatus,
                          )
                        }
                        className="bg-transparent text-[11px] font-semibold focus:outline-none"
                      >
                        <option value="idle">
                          {tr("farm.status.idle", "Livre", "Idle")}
                        </option>
                        <option value="printing">
                          {tr("farm.status.printing", "Imprimindo", "Printing")}
                        </option>
                        <option value="maintenance">
                          {tr("farm.status.maintenance", "Manutenção", "Maintenance")}
                        </option>
                      </select>
                    </div>

                    <div className="text-right min-w-24">
                      <p className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                        {printer.assignedPlates}{" "}
                        {tr("farm.platesShort", "bandejas", "plates")}
                      </p>
                      <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {printer.machineHours}h · {printer.energyKwh} kWh
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right: Shared Financial Results Panel */}
      <div className="space-y-4 xl:col-span-4 xl:sticky xl:top-[var(--calc-sticky-top,4.5rem)] xl:self-start">
        <CalculationErrorState
          issues={calculationIssues}
          hasResult={results !== null}
          additionalPaths={breakdown.invalidSegmentPaths}
        />
        <ResultsPanel
          variant="bento"
          sellOverride={sellOverride}
          onSellOverrideChange={setSellOverride}
          suppressCalculationError
        />
      </div>
    </div>
  );
}
