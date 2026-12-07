/**
 * Pure Print Farm Capacity & Delivery Lead-Time Simulator (Phase 7e + #358).
 *
 * Uses local fleet data from `useCatalogStore` (`CatalogPrinter[]`) without
 * any external printer APIs. Computes plates required, parallel machine
 * allocation, office capacity vs. demand, and real business-day lead time
 * based on the configured daily shift (8h, 16h, 24h).
 */

export type FarmPrinterStatus = "idle" | "printing" | "maintenance";

export type DailyShiftHours = 8 | 16 | 24;

export interface FarmPrinterInput {
  id: string;
  name: string;
  brand: string;
  technology?: "fdm" | "resin";
  power: number;
  maintenancePerHour: number;
  status: FarmPrinterStatus;
  /** Whether this printer is enabled for the current batch job. */
  assignedToJob: boolean;
}

export interface FarmCapacityInput {
  /** Total units requested in the batch (>= 1). */
  batchQuantity: number;
  /** Units that fit on a single build plate (>= 1). */
  partsPerPlate: number;
  /** Print time for one full plate in hours (>= 0). */
  platePrintHours: number;
  /** Turnaround / bed-clearing prep time per plate in minutes (>= 0). */
  prepMinutesPerPlate: number;
  /** Daily operating shift in hours (8h, 16h, or 24h). */
  dailyShiftHours: number;
  /** Local fleet printers with their current operational status. */
  printers: readonly FarmPrinterInput[];
}

export interface FarmPrinterAllocation {
  id: string;
  name: string;
  brand: string;
  technology: "fdm" | "resin";
  status: FarmPrinterStatus;
  assignedToJob: boolean;
  assignedPlates: number;
  machineHours: number;
  energyKwh: number;
  utilizationPercent: number;
}

export interface FarmFleetSummary {
  total: number;
  idle: number;
  printing: number;
  maintenance: number;
  available: number;
  assigned: number;
}

export interface FarmCapacityResult {
  batchQuantity: number;
  partsPerPlate: number;
  totalPlates: number;
  cycleHoursPerPlate: number;
  totalMachineHours: number;
  parallelWallHours: number;
  dailyCapacityHours: number;
  estimatedBusinessDays: number | null;
  capacityUtilizationPercent: number;
  fleetSummary: FarmFleetSummary;
  allocations: FarmPrinterAllocation[];
}

function positiveInt(value: number, fallback = 1): number {
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.max(1, Math.round(value));
}

function nonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

export function computeFarmCapacity(
  input: FarmCapacityInput,
): FarmCapacityResult {
  const batchQuantity = positiveInt(input.batchQuantity, 1);
  const partsPerPlate = positiveInt(input.partsPerPlate, 1);
  const platePrintHours = nonNegative(input.platePrintHours, 0);
  const prepMinutesPerPlate = nonNegative(input.prepMinutesPerPlate, 0);
  const dailyShiftHours = Math.max(1, nonNegative(input.dailyShiftHours, 8));

  const totalPlates = Math.ceil(batchQuantity / partsPerPlate);
  const cycleHoursPerPlate = round2(platePrintHours + prepMinutesPerPlate / 60);
  const totalMachineHours = round2(totalPlates * cycleHoursPerPlate);

  let idle = 0;
  let printing = 0;
  let maintenance = 0;
  for (const p of input.printers) {
    if (p.status === "maintenance") maintenance += 1;
    else if (p.status === "printing") printing += 1;
    else idle += 1;
  }

  const eligiblePrinters = input.printers.filter(
    (p) => p.status !== "maintenance" && p.assignedToJob,
  );
  const available = idle + printing;
  const assignedCount = eligiblePrinters.length;

  const dailyCapacityHours = round2(available * dailyShiftHours);

  // Distribute totalPlates evenly across assigned, non-maintenance printers
  const platesById = new Map<string, number>();
  if (assignedCount > 0) {
    const basePlates = Math.floor(totalPlates / assignedCount);
    let remainder = totalPlates % assignedCount;
    for (const printer of eligiblePrinters) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      platesById.set(printer.id, basePlates + extra);
    }
  }

  const maxPlatesOnAnyPrinter =
    assignedCount > 0 ? Math.ceil(totalPlates / assignedCount) : 0;
  const parallelWallHours =
    assignedCount > 0 ? round2(maxPlatesOnAnyPrinter * cycleHoursPerPlate) : 0;

  const estimatedBusinessDays =
    assignedCount > 0 && dailyShiftHours > 0
      ? Math.max(1, Math.ceil(parallelWallHours / dailyShiftHours))
      : null;

  const capacityUtilizationPercent =
    dailyCapacityHours > 0
      ? Math.min(100, Math.round((totalMachineHours / dailyCapacityHours) * 100))
      : 0;

  const allocations: FarmPrinterAllocation[] = input.printers.map((p) => {
    const assignedPlates = platesById.get(p.id) ?? 0;
    const machineHours = round2(assignedPlates * cycleHoursPerPlate);
    const energyKwh = round2((nonNegative(p.power, 0) * machineHours) / 1000);
    const utilizationPercent =
      dailyShiftHours > 0
        ? Math.min(100, Math.round((machineHours / dailyShiftHours) * 100))
        : 0;
    return {
      id: p.id,
      name: p.name,
      brand: p.brand,
      technology: p.technology === "resin" ? "resin" : "fdm",
      status: p.status,
      assignedToJob: p.assignedToJob && p.status !== "maintenance",
      assignedPlates,
      machineHours,
      energyKwh,
      utilizationPercent,
    };
  });

  return {
    batchQuantity,
    partsPerPlate,
    totalPlates,
    cycleHoursPerPlate,
    totalMachineHours,
    parallelWallHours,
    dailyCapacityHours,
    estimatedBusinessDays,
    capacityUtilizationPercent,
    fleetSummary: {
      total: input.printers.length,
      idle,
      printing,
      maintenance,
      available,
      assigned: assignedCount,
    },
    allocations,
  };
}
