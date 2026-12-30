/**
 * Calculadora de taxa de falha e custo esperado de reimpressão.
 *
 * Mantida separada de `calculator.ts` (congelado nas Phases 7b/7m) para não
 * alterar silenciosamente orçamentos legados. Permite:
 *   1. Calcular a taxa observada a partir de tentativas registradas:
 *      `failed / (successful + failed)`.
 *   2. Estimar material desperdiçado usando gramas *realmente* consumidos por
 *      falha média (uma falha na primeira camada gasta bem menos que a peça
 *      inteira).
 *   3. Comparar o sobrecusto linear legado (`1 + p`) com o modelo geométrico
 *      de expectativa de tentativas independentes (`1 / (1 - p)`).
 */

export type FailureReviewBucket =
  | "no_data"
  | "under_5"
  | "between_5_and_10"
  | "between_10_and_20"
  | "20_or_more";

export interface FailureRateInput {
  /** Tentativas concluídas com sucesso (inteiro >= 0). */
  successfulPrints: number;
  /** Tentativas falhadas/abortadas/reimpressas (inteiro >= 0). */
  failedPrints: number;
  /** Consumo médio REAL por tentativa falhada, em gramas. */
  avgGramsPerFailure?: number;
  /** Preço do filamento por kg na moeda ativa. */
  filamentCostPerKg?: number;
}

export interface FailureRateResult {
  successfulPrints: number;
  failedPrints: number;
  totalAttempts: number;
  /** Taxa observada em % (`null` quando não há tentativas registradas). */
  failureRatePercent: number | null;
  /** Gramas desperdiçados no período (`failed * avgGramsPerFailure`). */
  wastedGrams: number;
  /** Custo de material desperdiçado no período. */
  wastedMaterialCost: number;
  /** Multiplicador geométrico esperado `1 / (1 - p)` (`null` se p >= 100%). */
  expectedAttemptsPerSuccess: number | null;
  /** Faixa descritiva para revisão (não é benchmark de mercado). */
  reviewBucket: FailureReviewBucket;
}

export interface GeometricFailureComparison {
  /** Taxa de falha em % (clampada em >= 0). */
  failureRatePercent: number;
  /** Multiplicador linear legado: `1 + p`. */
  linearMultiplier: number;
  /** Multiplicador geométrico: `1 / (1 - p)` (`null` se p >= 100%). */
  geometricMultiplier: number | null;
  /** Sobrecusto adicional em % no modelo linear. */
  linearSurchargePercent: number;
  /** Sobrecusto adicional em % no modelo geométrico (`p / (1 - p) * 100`). */
  geometricSurchargePercent: number | null;
  /** Diferença de multiplicador (geométrico - linear). */
  multiplierDelta: number | null;
}

function nonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function nonNegativeFinite(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function classifyBucket(ratePercent: number | null): FailureReviewBucket {
  if (ratePercent === null) return "no_data";
  if (ratePercent < 5) return "under_5";
  if (ratePercent < 10) return "between_5_and_10";
  if (ratePercent < 20) return "between_10_and_20";
  return "20_or_more";
}

/**
 * Calcula o multiplicador geométrico esperado `1 / (1 - p)` a partir de uma
 * taxa percentual `p` em `[0, 100)`. Retorna `null` para `p >= 100`.
 */
export function geometricFailureMultiplier(
  failureRatePercent: number,
): number | null {
  if (!Number.isFinite(failureRatePercent) || failureRatePercent < 0) {
    return 1;
  }
  if (failureRatePercent >= 100) return null;
  return 1 / (1 - failureRatePercent / 100);
}

/**
 * Compara o sobrecusto linear legado (`1 + p`) com o modelo geométrico
 * (`1 / (1 - p)`) para evidenciar subestimação em taxas maiores.
 */
export function compareFailureModels(
  failureRatePercent: number,
): GeometricFailureComparison {
  const safePercent =
    Number.isFinite(failureRatePercent) && failureRatePercent > 0
      ? failureRatePercent
      : 0;
  const linearMultiplier = 1 + safePercent / 100;
  const geometric = geometricFailureMultiplier(safePercent);
  return {
    failureRatePercent: round2(safePercent),
    linearMultiplier: Number(linearMultiplier.toFixed(4)),
    geometricMultiplier:
      geometric !== null ? Number(geometric.toFixed(4)) : null,
    linearSurchargePercent: round2(safePercent),
    geometricSurchargePercent:
      geometric !== null ? round2((geometric - 1) * 100) : null,
    multiplierDelta:
      geometric !== null
        ? Number((geometric - linearMultiplier).toFixed(4))
        : null,
  };
}

/**
 * Calcula taxa de falha observada, desperdício de material e multiplicador
 * esperado de tentativas por sucesso.
 */
export function calculateFailureRate(
  input: FailureRateInput,
): FailureRateResult {
  const successfulPrints = nonNegativeInt(input.successfulPrints);
  const failedPrints = nonNegativeInt(input.failedPrints);
  const totalAttempts = successfulPrints + failedPrints;
  const avgGramsPerFailure = nonNegativeFinite(input.avgGramsPerFailure);
  const filamentCostPerKg = nonNegativeFinite(input.filamentCostPerKg);

  const failureRatePercent =
    totalAttempts > 0
      ? round2((failedPrints / totalAttempts) * 100)
      : null;

  const wastedGrams = round2(failedPrints * avgGramsPerFailure);
  const wastedMaterialCost = round2((wastedGrams / 1000) * filamentCostPerKg);

  const rawRate = totalAttempts > 0 ? (failedPrints / totalAttempts) * 100 : 0;
  const expected =
    totalAttempts > 0 ? geometricFailureMultiplier(rawRate) : null;

  return {
    successfulPrints,
    failedPrints,
    totalAttempts,
    failureRatePercent,
    wastedGrams,
    wastedMaterialCost,
    expectedAttemptsPerSuccess:
      expected !== null ? Number(expected.toFixed(4)) : null,
    reviewBucket: classifyBucket(failureRatePercent),
  };
}
