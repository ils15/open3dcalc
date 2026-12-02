/**
 * Highest nextNumber persistence accepts; MAX_SAFE_INTEGER itself is rejected.
 * addQuote must refuse at this value because incrementing it would not persist.
 */
export const MAX_PERSISTED_QUOTE_NEXT_NUMBER = Number.MAX_SAFE_INTEGER - 1;

export interface QuoteNumberRecord {
  readonly id: string;
  readonly number: number;
}

export function isPersistableQuoteNextNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= MAX_PERSISTED_QUOTE_NEXT_NUMBER
  );
}

/**
 * Calculate the next number after an ID-based merge. Destination rows win on
 * ID conflicts, so source rows with an existing destination ID do not affect
 * the quote-number maximum. Persisted counters are separate candidates and
 * should be passed after callers validate them.
 */
export function calculateMergedQuoteNextNumber(
  destinationQuotes: readonly QuoteNumberRecord[],
  sourceQuotes: readonly QuoteNumberRecord[],
  counterCandidates: readonly number[],
): number {
  const destinationIds = new Set(destinationQuotes.map((quote) => quote.id));
  const largestQuoteNumber = sourceQuotes.reduce(
    (largest, quote) =>
      destinationIds.has(quote.id) ? largest : Math.max(largest, quote.number),
    destinationQuotes.reduce(
      (largest, quote) => Math.max(largest, quote.number),
      0,
    ),
  );
  const largestCounter = counterCandidates.reduce(
    (largest, current) => Math.max(largest, current),
    1,
  );
  return Math.max(largestQuoteNumber + 1, largestCounter);
}
