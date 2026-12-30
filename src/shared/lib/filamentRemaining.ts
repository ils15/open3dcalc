/**
 * Calculadora de filamento restante por carretel.
 *
 * O peso que a balança mostra é o peso BRUTO (plástico + carretel). Para saber
 * quanto plástico de fato existe — e quantos metros de filamento isso representa
 * — é preciso subtrair a TARA do peso ATUAL, nunca do peso original cheio:
 * um carretel de 1 kg já parcialmente usado não tem mais 1 kg, e a tara continua
 * sendo a mesma. Por isso `remainingNetGrams` opera sobre `weightGrams`.
 *
 * A tara vem de três fontes, em ordem de precedência:
 *   1. override manual do carretel (Wave B: campo `tareGrams` no carretel) —
 *      vence sempre, inclusive quando é 0;
 *   2. tabela estática por marca (`brandTare.lookupBrandTare`);
 *   3. 0 — marca desconhecida ou ausente.
 *
 * A densidade é resolvida por `resolveFilamentDensity` (perfil do material),
 * e o diâmetro padrão é 1.75 mm.
 */

import {
  lookupBrandTare,
  lookupBrandTareRange,
} from "@/shared/lib/brandTare";
import { resolveFilamentDensity } from "@/shared/lib/filamentProfiles";

/** Diâmetro assumido quando o carretel não informa (prática de mercado). */
export const DEFAULT_SPOOL_DIAMETER_MM = 1.75;

/**
 * Forma mínima de carretel aceita por esta lib — um `FilamentSpool` da store
 * ou qualquer objeto compatível. A tara NÃO vive aqui: é recebida como
 * argumento opcional até a Wave B persisti-la no carretel.
 */
export interface FilamentSpoolLike {
  brand?: string;
  material?: string;
  /** Peso ATUAL (bruto, incluindo o carretel), em gramas. */
  weightGrams: number;
  diameterMm?: number;
}

/**
 * Tara efetiva do carretel, em gramas: override manual vence; senão a tabela de
 * marca; senão 0. Um override precisa ser finito — NaN/Infinity são ignorados e
 * caem na tabela (dados corrompidos não devem inflar o peso líquido).
 */
export function effectiveTareGrams(
  spool: FilamentSpoolLike,
  tareGramsOverride?: number,
): number {
  if (
    typeof tareGramsOverride === "number" &&
    Number.isFinite(tareGramsOverride)
  ) {
    return tareGramsOverride;
  }
  return lookupBrandTare(spool.brand);
}

/**
 * Peso líquido de plástico no carretel, em gramas: peso ATUAL menos a tara
 * efetiva, clampado em 0 (tara maior que o peso atual não gera negativo).
 */
export function remainingNetGrams(
  spool: FilamentSpoolLike,
  tareGramsOverride?: number,
): number {
  const gross = Number.isFinite(spool.weightGrams) ? spool.weightGrams : 0;
  return Math.max(0, gross - effectiveTareGrams(spool, tareGramsOverride));
}

/**
 * Comprimento de filamento, em metros, a partir da massa.
 *
 * meters = (grams / density) / area / 100, onde area = pi * (d/20)^2 em cm²
 * (d em mm -> raio em cm). Entradas inválidas (massa/densidade/diâmetro não
 * positivos ou não finitos) devolvem 0 no lugar de NaN/Infinity.
 */
export function metersFromGrams(
  grams: number,
  densityGperCm3: number,
  diameterMm: number,
): number {
  if (!Number.isFinite(grams) || grams <= 0) return 0;
  if (!Number.isFinite(densityGperCm3) || densityGperCm3 <= 0) return 0;
  if (!Number.isFinite(diameterMm) || diameterMm <= 0) return 0;
  const radiusCm = diameterMm / 20;
  const areaCm2 = Math.PI * radiusCm * radiusCm;
  return grams / densityGperCm3 / areaCm2 / 100;
}

/**
 * Metros de filamento restantes no carretel, usando a densidade do material e
 * o diâmetro (padrão 1.75 mm) a partir do peso líquido.
 */
export function remainingMeters(
  spool: FilamentSpoolLike,
  tareGramsOverride?: number,
): number {
  const diameterMm = spool.diameterMm;
  const effectiveDiameterMm =
    typeof diameterMm === "number" &&
    Number.isFinite(diameterMm) &&
    diameterMm > 0
      ? diameterMm
      : DEFAULT_SPOOL_DIAMETER_MM;
  return metersFromGrams(
    remainingNetGrams(spool, tareGramsOverride),
    resolveFilamentDensity(spool.material),
    effectiveDiameterMm,
  );
}

/** Resultado de `coversPrint`. */
export interface PrintCoverage {
  /** A bobina cobre a necessidade? */
  ok: boolean;
  /** Margem em gramas: líquido menos o necessário. Pode ser negativa. */
  marginGrams: number;
  /** O que sobra no carretel após a impressão, clampado em 0. */
  remainingAfter: number;
}

/**
 * A bobina cobre a quantidade de plástico que a peça precisa?
 *
 * `marginGrams` é a margem bruta (negativa = não cobre); `remainingAfter` é o
 * que efetivamente sobra (nunca negativo). Uma necessidade ausente/inválida
 * conta como 0 — não há o que cobrir.
 */
export function coversPrint(
  spool: FilamentSpoolLike,
  requiredGrams: number,
  tareGramsOverride?: number,
): PrintCoverage {
  const remaining = remainingNetGrams(spool, tareGramsOverride);
  const required =
    Number.isFinite(requiredGrams) && requiredGrams > 0 ? requiredGrams : 0;
  const marginGrams = remaining - required;
  return {
    ok: marginGrams >= 0,
    marginGrams,
    remainingAfter: Math.max(0, marginGrams),
  };
}

/** Regra padrão de margem de segurança para planejamento de rolo único. */
export const DEFAULT_CAUTION_MARGIN_MIN_GRAMS = 10;
export const DEFAULT_CAUTION_MARGIN_PERCENT = 8;

export interface PrintCoverageWithMarginOptions {
  /** Override manual de tara para o rolo principal (g). */
  tareGramsOverride?: number;
  /** Usa o pior caso da faixa da marca (`maxGrams`) quando não há override. */
  useWorstCaseTare?: boolean;
  /** Percentual extra de desperdício ainda não incluído no `requiredGrams`. */
  extraWastePercent?: number;
  /** Purga separada ainda não incluída no `requiredGrams` (g). */
  separatePurgeGrams?: number;
  /** Filamento utilizável em um carretel reserva (g). */
  usableBackupGrams?: number;
  /** Mínimo fixo da margem de segurança (g). Padrão: 10 g. */
  cautionMinGrams?: number;
  /** Percentual da margem de segurança (%). Padrão: 8%. */
  cautionPercent?: number;
}

export type CoverageStatus = "fits" | "tight" | "short" | "check_tare";

export interface PrintCoverageWithMargin {
  status: CoverageStatus;
  /** Peso líquido de planejamento (g). Com faixa de tara usa o pior caso. */
  planningNetGrams: number;
  /** Peso líquido otimista (g), usando a menor tara da faixa (ou override). */
  optimisticNetGrams: number;
  /** Total necessário já com desperdício extra e purga separada (g). */
  neededGrams: number;
  /** Margem de segurança aplicada: `max(min, needed * pct)`. */
  cautionMarginGrams: number;
  /** Sobra considerando o rolo principal + backup (g). */
  spareGrams: number;
  /** Quanto falta para cobrir o print + margem de segurança (g, >= 0). */
  shortByWithMarginGrams: number;
}

function nonNegativeFinite(value: number | undefined, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

/**
 * Checagem conservadora "tem filamento suficiente?" com faixa de tara,
 * margem de precaução (`max(10 g, 8% do necessário)`) e carretel reserva.
 */
export function coversPrintWithMargin(
  spool: FilamentSpoolLike,
  requiredGrams: number,
  options: PrintCoverageWithMarginOptions = {},
): PrintCoverageWithMargin {
  const gross = Number.isFinite(spool.weightGrams) && spool.weightGrams > 0
    ? spool.weightGrams
    : 0;
  const hasOverride =
    typeof options.tareGramsOverride === "number" &&
    Number.isFinite(options.tareGramsOverride);
  const useWorstCase = options.useWorstCaseTare ?? true;

  let planningTare: number;
  let optimisticTare: number;
  if (hasOverride) {
    planningTare = options.tareGramsOverride as number;
    optimisticTare = options.tareGramsOverride as number;
  } else {
    const range = lookupBrandTareRange(spool.brand);
    planningTare = useWorstCase ? range.maxGrams : range.nominalGrams;
    optimisticTare = useWorstCase ? range.minGrams : range.nominalGrams;
  }

  const planningNetGrams = Math.max(0, gross - planningTare);
  const optimisticNetGrams = Math.max(0, gross - optimisticTare);

  const baseRequired = nonNegativeFinite(requiredGrams, 0);
  const extraWastePercent = nonNegativeFinite(options.extraWastePercent, 0);
  const separatePurgeGrams = nonNegativeFinite(options.separatePurgeGrams, 0);
  const usableBackupGrams = nonNegativeFinite(options.usableBackupGrams, 0);
  const cautionMin = nonNegativeFinite(
    options.cautionMinGrams,
    DEFAULT_CAUTION_MARGIN_MIN_GRAMS,
  );
  const cautionPct = nonNegativeFinite(
    options.cautionPercent,
    DEFAULT_CAUTION_MARGIN_PERCENT,
  );

  const neededGrams =
    baseRequired * (1 + extraWastePercent / 100) + separatePurgeGrams;
  const cautionMarginGrams =
    neededGrams > 0 ? Math.max(cautionMin, neededGrams * (cautionPct / 100)) : 0;

  const totalPlanning = planningNetGrams + usableBackupGrams;
  const totalOptimistic = optimisticNetGrams + usableBackupGrams;
  const spareGrams = totalPlanning - neededGrams;
  const shortByWithMarginGrams = Math.max(
    0,
    neededGrams + cautionMarginGrams - totalPlanning,
  );

  let status: CoverageStatus;
  if (totalOptimistic < neededGrams) {
    status = "short";
  } else if (totalPlanning < neededGrams) {
    status = "check_tare";
  } else if (spareGrams < cautionMarginGrams) {
    status = "tight";
  } else {
    status = "fits";
  }

  return {
    status,
    planningNetGrams: Number(planningNetGrams.toFixed(2)),
    optimisticNetGrams: Number(optimisticNetGrams.toFixed(2)),
    neededGrams: Number(neededGrams.toFixed(2)),
    cautionMarginGrams: Number(cautionMarginGrams.toFixed(2)),
    spareGrams: Number(spareGrams.toFixed(2)),
    shortByWithMarginGrams: Number(shortByWithMarginGrams.toFixed(2)),
  };
}

export interface MulticolorSpoolSlot {
  /** Identificador do rolo físico (slots com o mesmo ID são somados). */
  spoolId: string;
  /** Rótulo legível (ex.: "Preto PLA #1"). */
  label: string;
  /** Gramas líquidos disponíveis no rolo físico. */
  availableGrams: number;
  /** Gramas exigidos por este slot (incluindo sua parte de purga/torre/suporte). */
  requiredGrams: number;
}

export interface MulticolorSpoolCheckRow {
  spoolId: string;
  label: string;
  availableGrams: number;
  requiredGrams: number;
  marginGrams: number;
  ok: boolean;
}

export interface MulticolorSpoolCheckResult {
  allFit: boolean;
  totalAvailableGrams: number;
  totalRequiredGrams: number;
  rows: MulticolorSpoolCheckRow[];
  shortSpools: MulticolorSpoolCheckRow[];
}

/**
 * Valida cada rolo físico separadamente em impressões multicor, somando
 * múltiplos slots que apontam para o mesmo `spoolId`.
 */
export function checkMulticolorSpools(
  slots: readonly MulticolorSpoolSlot[],
): MulticolorSpoolCheckResult {
  const grouped = new Map<
    string,
    { label: string; availableGrams: number; requiredGrams: number }
  >();

  for (const slot of slots) {
    const id = slot.spoolId.trim();
    if (!id) continue;
    const avail = nonNegativeFinite(slot.availableGrams, 0);
    const req = nonNegativeFinite(slot.requiredGrams, 0);
    const existing = grouped.get(id);
    if (existing) {
      existing.requiredGrams += req;
    } else {
      grouped.set(id, {
        label: slot.label || id,
        availableGrams: avail,
        requiredGrams: req,
      });
    }
  }

  const rows: MulticolorSpoolCheckRow[] = [];
  let totalAvailableGrams = 0;
  let totalRequiredGrams = 0;

  for (const [spoolId, g] of grouped.entries()) {
    const marginGrams = Number((g.availableGrams - g.requiredGrams).toFixed(2));
    totalAvailableGrams += g.availableGrams;
    totalRequiredGrams += g.requiredGrams;
    rows.push({
      spoolId,
      label: g.label,
      availableGrams: Number(g.availableGrams.toFixed(2)),
      requiredGrams: Number(g.requiredGrams.toFixed(2)),
      marginGrams,
      ok: marginGrams >= 0,
    });
  }

  const shortSpools = rows.filter((r) => !r.ok);
  return {
    allFit: shortSpools.length === 0,
    totalAvailableGrams: Number(totalAvailableGrams.toFixed(2)),
    totalRequiredGrams: Number(totalRequiredGrams.toFixed(2)),
    rows,
    shortSpools,
  };
}

export interface BatchSpoolsInput {
  /** Peso líquido de cada carretel (g), ex.: 1000 g. */
  spoolNetGrams: number;
  /** Gramas consumidos por peça/job completo. */
  gramsPerJob: number;
  /** Quantidade total de jobs/peças a produzir. */
  jobsNeeded: number;
  /** Preço entregue por carretel (opcional). */
  pricePerSpool?: number;
}

export interface BatchSpoolsResult {
  /** Peças inteiras que cabem em 1 carretel sem troca no meio. */
  wholeJobsPerSpool: number;
  /** Quantidade de carretéis necessária para o lote inteiro. */
  spoolsRequired: number;
  /** Custo total de compra dos carretéis (se `pricePerSpool` informado). */
  totalSpoolCost: number | null;
}

/**
 * Calcula quantas peças inteiras cabem em um carretel e quantos rolos são
 * necessários para produzir um lote idêntico (sem troca no meio da peça).
 */
export function calculateSpoolsForBatch(
  input: BatchSpoolsInput,
): BatchSpoolsResult {
  const spoolNet = nonNegativeFinite(input.spoolNetGrams, 0);
  const gramsPerJob = nonNegativeFinite(input.gramsPerJob, 0);
  const jobsNeeded = Math.max(0, Math.floor(nonNegativeFinite(input.jobsNeeded, 0)));
  const hasPrice =
    typeof input.pricePerSpool === "number" &&
    Number.isFinite(input.pricePerSpool) &&
    input.pricePerSpool >= 0;

  if (spoolNet <= 0 || gramsPerJob <= 0 || jobsNeeded <= 0) {
    return {
      wholeJobsPerSpool: 0,
      spoolsRequired: 0,
      totalSpoolCost: hasPrice ? 0 : null,
    };
  }

  const wholeJobsPerSpool = Math.floor(spoolNet / gramsPerJob);
  if (wholeJobsPerSpool <= 0) {
    return {
      wholeJobsPerSpool: 0,
      spoolsRequired: 0,
      totalSpoolCost: null,
    };
  }

  const spoolsRequired = Math.ceil(jobsNeeded / wholeJobsPerSpool);
  return {
    wholeJobsPerSpool,
    spoolsRequired,
    totalSpoolCost: hasPrice
      ? Number((spoolsRequired * (input.pricePerSpool as number)).toFixed(2))
      : null,
  };
}
