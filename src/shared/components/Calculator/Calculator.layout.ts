/**
 * Minimum effective content width for three useful tracks:
 * 9.75rem rail + 30rem form + 17.5rem results + 2.5rem of gaps (59.75rem <= 60rem).
 */
export const CALCULATOR_THREE_REGION_MIN_REM = 60;

export function hasCalculatorRailSpace(
  availableWidthPx: number,
  rootFontSizePx: number,
): boolean {
  return (
    Number.isFinite(availableWidthPx) &&
    Number.isFinite(rootFontSizePx) &&
    rootFontSizePx > 0 &&
    availableWidthPx >= CALCULATOR_THREE_REGION_MIN_REM * rootFontSizePx
  );
}
