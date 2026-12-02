/**
 * PII-free Web erasure journal contract. The record is deliberately stored
 * outside the IndexedDB stores being cleared, and contains only exact target
 * identifiers, an opaque request id, timestamps, and a state.
 */

export const WEB_PII_ERASURE_JOURNAL_KEY =
  "open3dcalc_web_pii_erasure_journal_v1" as const;
export const WEB_PII_ERASURE_GATE_KEY =
  "open3dcalc_web_pii_erasure_gate_v1" as const;
export const WEB_PII_ERASURE_TAB_LOCK = "open3dcalc:web-pii-tab:v1" as const;
export const WEB_PII_ERASURE_JOURNAL_LOCK =
  "open3dcalc:web-pii-erasure-journal:v1" as const;
export const WEB_PII_ERASURE_VERSION = 1 as const;
export const WEB_PII_ERASURE_VAULT_DATABASE = "open3dcalc_pii_vault" as const;
export const WEB_PII_ERASURE_VAULT_STORE = "envelopes" as const;
export const WEB_PII_ERASURE_CONSENT_KEY = "open3dcalc_consent_v1" as const;

export const WEB_PII_ERASURE_LOCAL_STORAGE_KEYS = [
  "open3dcalc_customers_v1",
  "open3dcalc_quotes_v1",
  "open3dcalc_history_v2",
  "open3dcalc_beta_test_customers_v1",
  "open3dcalc_beta_test_quotes_v1",
  "open3dcalc_beta_test_history_v1",
] as const;

export const WEB_PII_ERASURE_TARGETS = [
  "idb:open3dcalc-web-pii-v1/customers",
  "idb:open3dcalc-web-pii-v1/quotes",
  "idb:open3dcalc-web-pii-v1/history",
  "idb:open3dcalc-web-pii-v1/metadata:state:customers",
  "idb:open3dcalc-web-pii-v1/metadata:state:quotes",
  "idb:open3dcalc-web-pii-v1/metadata:state:history",
  "idb:open3dcalc-web-pii-v1/snapshots",
  ...WEB_PII_ERASURE_LOCAL_STORAGE_KEYS.map((key) => `localStorage:${key}`),
  `idb:${WEB_PII_ERASURE_VAULT_DATABASE}/${WEB_PII_ERASURE_VAULT_STORE}`,
  "localStorage:open3dcalc_consent_v1",
] as const;

export type WebPiiErasureState =
  "pending" | "clearing" | "finalizing" | "completed";

export interface WebPiiErasureJournal {
  readonly version: typeof WEB_PII_ERASURE_VERSION;
  readonly request_id: string;
  readonly state: WebPiiErasureState;
  readonly targets: readonly string[];
  readonly created_at: string;
  readonly updated_at: string;
  readonly attempts: number;
}

const JOURNAL_FIELDS = new Set([
  "version",
  "request_id",
  "state",
  "targets",
  "created_at",
  "updated_at",
  "attempts",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactTargets(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.length === WEB_PII_ERASURE_TARGETS.length &&
    WEB_PII_ERASURE_TARGETS.every((target, index) => value[index] === target)
  );
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

export function createWebPiiErasureJournal(
  requestId: string,
  now: Date,
): WebPiiErasureJournal {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(requestId)) {
    throw new Error("Web erasure request id is invalid");
  }
  const timestamp = now.toISOString();
  return {
    version: WEB_PII_ERASURE_VERSION,
    request_id: requestId,
    state: "pending",
    targets: [...WEB_PII_ERASURE_TARGETS],
    created_at: timestamp,
    updated_at: timestamp,
    attempts: 0,
  };
}

export function isValidWebPiiErasureJournal(
  value: unknown,
): value is WebPiiErasureJournal {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== JOURNAL_FIELDS.size ||
    !Object.keys(value).every((key) => JOURNAL_FIELDS.has(key))
  ) {
    return false;
  }
  return (
    value.version === WEB_PII_ERASURE_VERSION &&
    typeof value.request_id === "string" &&
    /^[a-zA-Z0-9_-]{8,128}$/.test(value.request_id) &&
    (value.state === "pending" ||
      value.state === "clearing" ||
      value.state === "finalizing" ||
      value.state === "completed") &&
    exactTargets(value.targets) &&
    isTimestamp(value.created_at) &&
    isTimestamp(value.updated_at) &&
    Number.isSafeInteger(value.attempts) &&
    (value.attempts as number) >= 0
  );
}

/** Unreadable or malformed durable state is treated as locked. */
export function readWebPiiErasureJournal(
  storage: Pick<Storage, "getItem"> = window.localStorage,
): WebPiiErasureJournal | null {
  let raw: string | null;
  try {
    raw = storage.getItem(WEB_PII_ERASURE_JOURNAL_KEY);
  } catch {
    throw new Error("Web erasure journal is unreadable");
  }
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidWebPiiErasureJournal(parsed)) {
      throw new Error("Web erasure journal is invalid");
    }
    return parsed;
  } catch {
    throw new Error("Web erasure journal is invalid");
  }
}

export function isWebPiiErasureLocked(
  storage?: Pick<Storage, "getItem">,
): boolean {
  try {
    const target = storage ?? window.localStorage;
    if (target.getItem(WEB_PII_ERASURE_GATE_KEY) !== null) return true;
    const journal = readWebPiiErasureJournal(target);
    if (journal === null) return false;
    return (
      journal.state !== "completed" ||
      target.getItem(WEB_PII_ERASURE_CONSENT_KEY) !== null
    );
  } catch {
    return true;
  }
}

export function transitionWebPiiErasureJournal(
  journal: WebPiiErasureJournal,
  state: WebPiiErasureState,
  now: Date,
): WebPiiErasureJournal {
  if (journal.state === "completed" && state !== "completed") return journal;
  return {
    ...journal,
    state,
    updated_at: now.toISOString(),
    attempts: journal.attempts + (state === "clearing" ? 1 : 0),
  };
}
