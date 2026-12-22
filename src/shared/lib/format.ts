/**
 * Display-only formatting helpers for numeric inputs.
 *
 * IMPORTANT: these functions are for RENDER ONLY. Callers must keep full
 * precision in the store so downstream math is unaffected — rounding here
 * would silently corrupt calculations.
 */

/**
 * Formats a weight in grams for display, rounding to `decimals` places and
 * trimming trailing zeros (43.073033794858695 -> "43.1", 43.0 -> "43").
 *
 * Non-finite values (NaN, Infinity, null, undefined) return "" so a
 * `type="number"` input stays empty instead of rendering "NaN".
 */
export function formatWeight(grams: number, decimals = 1): string {
  if (!Number.isFinite(grams)) return "";
  return Number(grams.toFixed(decimals)).toString();
}

/**
 * Splits a decimal-hours duration into whole hours and minutes for display.
 *
 * Rounds the total to whole minutes first, so 1.999 h becomes 2 h 0 min
 * instead of the "1h 60m" you get from rounding the fractional part alone.
 * Negative and non-finite values count as zero.
 */
export function splitHoursMinutes(hours: number): {
  hours: number;
  minutes: number;
} {
  const safe = Number.isFinite(hours) ? Math.max(0, hours) : 0;
  const totalMinutes = Math.round(safe * 60);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}
