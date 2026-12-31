/**
 * Phase 7m — Multi-material calculation model (M2–M7).
 *
 * Hardware-agnostic contract shared by Bambu AMS, Creality CFS, Anycubic
 * ACE 2 Pro, Prusa MMU3, and generic multi-material feeders (M7).
 * The slicer is the authoritative source of weights, transitions, and times.
 *
 * Design rules from ROADMAP.md (Phase 7m):
 * - M2: A part is modeled as a composition of N materials (single-material is
 *   the degenerate N = 1 case).
 * - M3: Aggregate cost never coerces missing/invalid entries to zero silently;
 *   invalid entries are surfaced in `validationErrors`. Per-material
 *   `costPerGram` and `unitWeight` are always exposed; when N > 1, a single
 *   homogeneous `costPerGram` is explicitly `null`.
 * - M4: Process purge/flush/tower is strictly separated from part material and
 *   diluted across `batchQuantity` on the same plate.
 * - M5: Dual print-time entry (`multiColorHours` vs `singleColorBaselineHours`)
 *   exposes the time overhead cleanly.
 * - M6: Physical spool deductions are grouped by `spoolId` across slots.
 * - M7: `system` is informational metadata only — all feeders share this exact
 *   data shape.
 */

export type MultiMaterialSystem =
  | "ams"
  | "cfs"
  | "ace2"
  | "mmu"
  | "generic";

export type WeightOrigin = "slicer" | "manual" | "estimated";

export interface MaterialCompositionItem {
  /** Unique slot/material identifier. */
  id: string;
  /** Human-readable label (e.g., "PLA Matte Black"). */
  label: string;
  /** Physical spool ID in inventory for stock deduction (M6). */
  spoolId?: string;
  /** Net model weight for ONE part attributed to this material (g). */
  partWeightGrams: number;
  /** Price per kg in active currency. */
  costPerKg: number;
  /** Optional density (g/cm³) for volume conversions. */
  densityGperCm3?: number;
  /** Origin of the weight value. */
  weightOrigin: WeightOrigin;
}

export interface PurgeTransitionRecord {
  fromMaterialId: string;
  toMaterialId: string;
  /** Number of ordered transitions of this pair. */
  count: number;
  /** Flushed volume/mass attributed to this pair for the whole plate (g). */
  flushGrams: number;
}

export interface ProcessPurgeInput {
  /** Total plate-level discarded flush/poop weight (g). */
  plateFlushGrams: number;
  /** Total plate-level prime/wipe tower weight (g). */
  plateTowerGrams: number;
  /** Total plate-level discarded support weight (g). */
  plateSupportGrams?: number;
  /** Whether purge-into-infill is enabled (already excluded from flush if slicer reported). */
  purgeIntoInfill: boolean;
  /** Total number of color/material swaps on the plate. */
  transitionCount: number;
  /** Optional ordered transition pairs reported by the slicer. */
  transitions?: readonly PurgeTransitionRecord[];
  /** Average cost per kg used to price discarded purge waste when not split per material. */
  wasteCostPerKg?: number;
}

export interface MultiColorTimeInput {
  /** Total sliced print duration with color changes (hours). */
  multiColorHours: number;
  /** Single-color baseline duration for the same model (hours). */
  singleColorBaselineHours: number;
}

export interface MultiMaterialJobInput {
  system: MultiMaterialSystem;
  /** Number of identical parts printed together on the same plate (>= 1). */
  batchQuantity: number;
  /** N materials composing the part (N = 1 is valid single-material case). */
  materials: readonly MaterialCompositionItem[];
  /** Process waste separated from part material (M4). */
  purge?: ProcessPurgeInput;
  /** Dual time inputs to compute multi-color overhead (M5). */
  time?: MultiColorTimeInput;
}

export interface MaterialBreakdownRow {
  id: string;
  label: string;
  spoolId?: string;
  weightOrigin: WeightOrigin;
  unitWeightGrams: number;
  costPerGram: number;
  unitCost: number;
}

export interface MultiMaterialTimeOverhead {
  multiColorHours: number;
  singleColorBaselineHours: number;
  overheadHours: number;
  overheadPercent: number;
}

export interface MultiSpoolDeduction {
  spoolId: string;
  totalGrams: number;
  materialIds: string[];
}

export interface MultiMaterialResult {
  system: MultiMaterialSystem;
  valid: boolean;
  validationErrors: string[];
  batchQuantity: number;
  /** Per-material breakdown (M2/M3). */
  materials: MaterialBreakdownRow[];
  /** Total net part weight per unit (excluding process purge). */
  partWeightPerUnitGrams: number;
  /** Homogeneous costPerGram when N === 1; explicitly `null` when N > 1 (M3). */
  homogeneousCostPerGram: number | null;
  /** Net part material cost per unit (excluding purge). */
  partMaterialCostPerUnit: number;
  /** Process waste diluted per unit (M4). */
  plateWasteGrams: number;
  wastePerUnitGrams: number;
  wasteCostPerUnit: number;
  /** Total material cost per unit (part + diluted process waste) (M3). */
  totalMaterialCostPerUnit: number;
  /** Total consumed filament per unit (part + diluted waste). */
  totalFilamentPerUnitGrams: number;
  /** Time overhead analysis (M5), if both time entries provided. */
  timeOverhead: MultiMaterialTimeOverhead | null;
  /** Per-physical-spool deductions for the whole plate (M6). */
  spoolDeductions: MultiSpoolDeduction[];
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function round4(value: number): number {
  return Number(value.toFixed(4));
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Pure Phase 7m (M2–M7) multi-material calculation.
 * Never coerces missing/invalid material entries to zero silently.
 */
export function computeMultiMaterialBreakdown(
  input: MultiMaterialJobInput,
): MultiMaterialResult {
  const validationErrors: string[] = [];
  const batchQuantity =
    typeof input.batchQuantity === "number" &&
    Number.isFinite(input.batchQuantity) &&
    input.batchQuantity >= 1
      ? Math.floor(input.batchQuantity)
      : 1;

  if (!Array.isArray(input.materials) || input.materials.length === 0) {
    validationErrors.push("materials must contain at least one entry");
  }

  const rows: MaterialBreakdownRow[] = [];
  let partWeightPerUnitGrams = 0;
  let partMaterialCostPerUnit = 0;

  for (const item of input.materials ?? []) {
    if (!item.id?.trim()) {
      validationErrors.push("material entry missing id");
      continue;
    }
    if (!isFiniteNonNegative(item.partWeightGrams)) {
      validationErrors.push(`invalid partWeightGrams for ${item.id}`);
      continue;
    }
    if (!isFiniteNonNegative(item.costPerKg)) {
      validationErrors.push(`invalid costPerKg for ${item.id}`);
      continue;
    }

    const costPerGram = item.costPerKg / 1000;
    const unitCost = item.partWeightGrams * costPerGram;
    partWeightPerUnitGrams += item.partWeightGrams;
    partMaterialCostPerUnit += unitCost;

    rows.push({
      id: item.id,
      label: item.label || item.id,
      spoolId: item.spoolId?.trim() || undefined,
      weightOrigin: item.weightOrigin,
      unitWeightGrams: round2(item.partWeightGrams),
      costPerGram: round4(costPerGram),
      unitCost: round2(unitCost),
    });
  }

  // M4: Process purge separated from part material
  let plateWasteGrams = 0;
  let wasteCostPerUnit = 0;
  if (input.purge) {
    const flush = isFiniteNonNegative(input.purge.plateFlushGrams)
      ? input.purge.plateFlushGrams
      : 0;
    const tower = isFiniteNonNegative(input.purge.plateTowerGrams)
      ? input.purge.plateTowerGrams
      : 0;
    const support = isFiniteNonNegative(input.purge.plateSupportGrams)
      ? input.purge.plateSupportGrams
      : 0;
    plateWasteGrams = flush + tower + support;

    const avgCostPerKg =
      isFiniteNonNegative(input.purge.wasteCostPerKg) &&
      input.purge.wasteCostPerKg > 0
        ? input.purge.wasteCostPerKg
        : rows.length > 0 && partWeightPerUnitGrams > 0
          ? (partMaterialCostPerUnit / partWeightPerUnitGrams) * 1000
          : 0;
    wasteCostPerUnit = (plateWasteGrams / batchQuantity) * (avgCostPerKg / 1000);
  }

  const wastePerUnitGrams = plateWasteGrams / batchQuantity;
  const totalFilamentPerUnitGrams = partWeightPerUnitGrams + wastePerUnitGrams;
  const totalMaterialCostPerUnit = partMaterialCostPerUnit + wasteCostPerUnit;

  // M5: Dual print-time overhead
  let timeOverhead: MultiMaterialTimeOverhead | null = null;
  if (input.time) {
    const mc = isFiniteNonNegative(input.time.multiColorHours)
      ? input.time.multiColorHours
      : null;
    const sc = isFiniteNonNegative(input.time.singleColorBaselineHours)
      ? input.time.singleColorBaselineHours
      : null;
    if (mc !== null && sc !== null) {
      const overheadHours = Math.max(0, mc - sc);
      timeOverhead = {
        multiColorHours: round2(mc),
        singleColorBaselineHours: round2(sc),
        overheadHours: round2(overheadHours),
        overheadPercent: sc > 0 ? round2((overheadHours / sc) * 100) : 0,
      };
    } else {
      validationErrors.push("invalid dual print-time inputs");
    }
  }

  // M6: Group deductions per physical spool across the full plate
  const spoolMap = new Map<string, { totalGrams: number; materialIds: Set<string> }>();
  for (const row of rows) {
    if (!row.spoolId) continue;
    const existing = spoolMap.get(row.spoolId);
    const plateGrams = row.unitWeightGrams * batchQuantity;
    if (existing) {
      existing.totalGrams += plateGrams;
      existing.materialIds.add(row.id);
    } else {
      spoolMap.set(row.spoolId, {
        totalGrams: plateGrams,
        materialIds: new Set([row.id]),
      });
    }
  }
  const spoolDeductions: MultiSpoolDeduction[] = Array.from(
    spoolMap.entries(),
  ).map(([spoolId, data]) => ({
    spoolId,
    totalGrams: round2(data.totalGrams),
    materialIds: Array.from(data.materialIds),
  }));

  return {
    system: input.system,
    valid: validationErrors.length === 0,
    validationErrors,
    batchQuantity,
    materials: rows,
    partWeightPerUnitGrams: round2(partWeightPerUnitGrams),
    homogeneousCostPerGram:
      rows.length === 1 ? rows[0].costPerGram : null,
    partMaterialCostPerUnit: round2(partMaterialCostPerUnit),
    plateWasteGrams: round2(plateWasteGrams),
    wastePerUnitGrams: round2(wastePerUnitGrams),
    wasteCostPerUnit: round2(wasteCostPerUnit),
    totalMaterialCostPerUnit: round2(totalMaterialCostPerUnit),
    totalFilamentPerUnitGrams: round2(totalFilamentPerUnitGrams),
    timeOverhead,
    spoolDeductions,
  };
}
