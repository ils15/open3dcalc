/** Pure predicates shared by PII migration validators across Web and Desktop. */
export interface CustomerSnapshotValue {
  name: string;
  company?: string;
  email?: string;
  phone?: string;
}

export function isValidCustomerName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 2;
}

export function isValidCustomerSnapshot(
  value: unknown,
): value is CustomerSnapshotValue {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    return false;
  }

  const snapshot = value as Record<string, unknown>;
  return (
    isValidCustomerName(snapshot.name) &&
    ["company", "email", "phone"].every(
      (field) =>
        snapshot[field] === undefined || typeof snapshot[field] === "string",
    )
  );
}

/** `Quote.exportedAt` is optional; when supplied it is a safe epoch timestamp. */
export function isValidOptionalTimestamp(
  value: unknown,
): value is number | undefined {
  return (
    value === undefined ||
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
  );
}

export function isValidQuoteItemName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Required history monetary amount: finite and nonnegative. */
export function isValidNonNegativeFiniteAmount(
  value: unknown,
): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
