/**
 * Calculadora de Fluxo Volumétrico vs. Velocidade — modelo Slic3r/PrusaSlicer.
 *
 * Para uma linha depositada sobre uma superfície com largura `w` e altura `h`
 * (exige `w >= h`), a seção transversal é modelada como um retângulo com duas
 * pontas semicirculares:
 *
 *   A = h * (w - h) + π * h² / 4
 *
 * A partir da área `A` (em mm²):
 *   - fluxo volumétrico (mm³/s) = A * velocidade (mm/s)
 *   - velocidade limite (mm/s) = limite_mm3_s / A
 *
 * Módulo puro, sem efeitos colaterais ou I/O. Aplicável a linhas apoiadas em
 * camada (pontes usam um modelo próprio).
 */

export interface ExtrusionLineInput {
  /** Largura de extrusão da linha (mm). Deve ser >= `layerHeightMm`. */
  lineWidthMm: number;
  /** Altura de camada (mm). */
  layerHeightMm: number;
  /** Velocidade desejada da linha (mm/s). */
  speedMmPerSec: number;
  /** Limite máximo de fluxo volumétrico do hotend/perfil (mm³/s). */
  maxVolumetricFlowMm3PerSec?: number;
}

export interface ExtrusionLineResult {
  /** Área da seção transversal da linha (mm²). */
  crossSectionAreaMm2: number;
  /** Fluxo volumétrico exigido na velocidade informada (mm³/s). */
  requiredFlowMm3PerSec: number;
  /** Velocidade máxima permitida pelo limite de fluxo (mm/s), se informado. */
  speedCeilingMmPerSec: number | null;
  /** Velocidade efetiva considerando o teto de fluxo (mm/s). */
  effectiveSpeedMmPerSec: number;
  /** Verdadeiro quando a velocidade pedida excede o limite de fluxo. */
  isFlowLimited: boolean;
  /** Fração do limite de fluxo consumida (%), se limite informado. */
  flowUtilizationPercent: number | null;
}

export interface VolumetricFlowComparison {
  baseline: ExtrusionLineResult;
  candidate: ExtrusionLineResult;
  /** Diferença de fluxo (candidate - baseline) em mm³/s. */
  flowDeltaMm3PerSec: number;
  /** Diferença percentual de fluxo em relação ao baseline. */
  flowDeltaPercent: number;
  /** Diferença de velocidade efetiva (candidate - baseline) em mm/s. */
  effectiveSpeedDeltaMmPerSec: number;
}

function isPositiveFinite(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Área da seção transversal da linha (mm²) pelo modelo Slic3r/PrusaSlicer.
 * Retorna 0 para entradas inválidas ou quando `lineWidthMm < layerHeightMm`.
 */
export function extrusionCrossSectionAreaMm2(
  lineWidthMm: number,
  layerHeightMm: number,
): number {
  if (!isPositiveFinite(lineWidthMm) || !isPositiveFinite(layerHeightMm)) {
    return 0;
  }
  if (lineWidthMm < layerHeightMm) return 0;
  return (
    layerHeightMm * (lineWidthMm - layerHeightMm) +
    (Math.PI * layerHeightMm * layerHeightMm) / 4
  );
}

/**
 * Calcula fluxo volumétrico exigido e velocidade limite para uma linha.
 */
export function calculateVolumetricFlow(
  input: ExtrusionLineInput,
): ExtrusionLineResult {
  const area = extrusionCrossSectionAreaMm2(
    input.lineWidthMm,
    input.layerHeightMm,
  );
  const speed = isPositiveFinite(input.speedMmPerSec) ? input.speedMmPerSec : 0;
  const maxFlow = isPositiveFinite(input.maxVolumetricFlowMm3PerSec)
    ? input.maxVolumetricFlowMm3PerSec
    : null;

  if (area <= 0) {
    return {
      crossSectionAreaMm2: 0,
      requiredFlowMm3PerSec: 0,
      speedCeilingMmPerSec: null,
      effectiveSpeedMmPerSec: 0,
      isFlowLimited: false,
      flowUtilizationPercent: null,
    };
  }

  const requiredFlow = area * speed;
  const speedCeiling = maxFlow !== null ? maxFlow / area : null;
  const isFlowLimited = maxFlow !== null && requiredFlow > maxFlow + 1e-9;
  const effectiveSpeed =
    speedCeiling !== null ? Math.min(speed, speedCeiling) : speed;
  const flowUtilizationPercent =
    maxFlow !== null ? round2((requiredFlow / maxFlow) * 100) : null;

  return {
    crossSectionAreaMm2: Number(area.toFixed(4)),
    requiredFlowMm3PerSec: round2(requiredFlow),
    speedCeilingMmPerSec: speedCeiling !== null ? round2(speedCeiling) : null,
    effectiveSpeedMmPerSec: round2(effectiveSpeed),
    isFlowLimited,
    flowUtilizationPercent,
  };
}

/**
 * Compara dois setups de extrusão lado a lado (ex.: bico 0.4 mm vs 0.6 mm).
 */
export function compareVolumetricFlows(
  baselineInput: ExtrusionLineInput,
  candidateInput: ExtrusionLineInput,
): VolumetricFlowComparison {
  const baseline = calculateVolumetricFlow(baselineInput);
  const candidate = calculateVolumetricFlow(candidateInput);
  const flowDeltaMm3PerSec = round2(
    candidate.requiredFlowMm3PerSec - baseline.requiredFlowMm3PerSec,
  );
  const flowDeltaPercent =
    baseline.requiredFlowMm3PerSec > 0
      ? round2(
          (flowDeltaMm3PerSec / baseline.requiredFlowMm3PerSec) * 100,
        )
      : 0;
  const effectiveSpeedDeltaMmPerSec = round2(
    candidate.effectiveSpeedMmPerSec - baseline.effectiveSpeedMmPerSec,
  );

  return {
    baseline,
    candidate,
    flowDeltaMm3PerSec,
    flowDeltaPercent,
    effectiveSpeedDeltaMmPerSec,
  };
}
