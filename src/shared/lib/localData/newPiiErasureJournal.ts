/**
 * Durable, PII-free journal contract for the exact Desktop PII delete-all —
 * the pure half of `electron/newPiiErasure.ts`.
 *
 * ## Why a second journal and not the consent-withdrawal one
 *
 * `src/shared/lib/consent/withdrawal.ts` is RECEIPT-SCOPED: it carries a
 * `receipt_id` and its operation is the literal `withdraw_consent`. Delete-all
 * is a different request with a different authorisation — no receipt, a fixed
 * exact target set — so reusing that journal would either force a synthetic
 * receipt onto a delete-all or widen the withdrawal contract. Both are worse
 * than one small, dedicated contract.
 *
 * This module carries NO PII and NO key material: every field is an opaque
 * identifier, an exact target, a timestamp, or a state. It is pure (no
 * `electron`, no DOM) so the main process, a future renderer confirmation, and
 * standalone test drivers all build on the same validation.
 *
 * ## Fail-closed
 *
 * The plan is the exact approved Desktop matrix. It deliberately excludes
 * browser stores, user-selected exports/backups, and arbitrary appdata.
 * There is no "close enough" path.
 */

import { NEW_PII_STORAGE_KEYS, isNewPiiStorageKey } from "./newPiiNamespace.js";

/** The only operation this journal authorises. */
export const NEW_PII_ERASURE_OPERATION = "delete_all_desktop_pii" as const;
/** Bump only when the durable journal contract changes incompatibly. */
export const NEW_PII_ERASURE_JOURNAL_VERSION = 1 as const;

export type NewPiiErasureState =
  | "pending"
  | "incomplete"
  | "erase_pending_renderer_clear"
  | "erase_finalizing"
  | "completed";

/** The exact storage surface the new-namespace rows live on. */
export const NEW_PII_ERASURE_SURFACE = "sqlite_storage_table" as const;
export const NEW_PII_ERASURE_TABLE_SURFACE = "sqlite_domain_table" as const;
export const NEW_PII_ERASURE_FILE_SURFACE = "app_owned_file_pattern" as const;

/** Exact legacy storage keys that may still contain Desktop PII. */
export const DESKTOP_LEGACY_PII_STORAGE_KEYS = [
  "open3dcalc_customers_v1",
  "open3dcalc_quotes_v1",
  "open3dcalc_history_v2",
  // The migration bridge retained a raw serialized pre-migration history here.
  "open3dcalc_migration_done_v2",
] as const;

/** The consent receipt is included and removed only after the other targets. */
export const DESKTOP_CONSENT_STORAGE_KEY = "open3dcalc_consent_v1" as const;

/** Exact active and historical Desktop SQLite PII tables. */
export const DESKTOP_PII_TABLES = [
  "customers",
  "quotes",
  "quote_items",
  "history_entries",
  "pii_stage",
  "legacy_residue",
] as const;

/** Approved direct-file grammars; no other userData paths are in scope. */
export const DESKTOP_PII_FILE_TARGET_IDS = [
  "userData/new-pii-erasure-snapshot.json",
  "userData/new-pii-erasure-snapshot.json.tmp-<pid>",
  "userData/erasure/erasure-snapshots/snapshot-<uuid>.bin",
  "userData/erasure/erasure-snapshots/snapshot-<uuid>.meta.json",
  "userData/.open3dcalc-import-<timestamp>.tmp",
] as const;

const DESKTOP_ERASURE_STORAGE_KEYS = [
  ...NEW_PII_STORAGE_KEYS,
  ...DESKTOP_LEGACY_PII_STORAGE_KEYS,
  DESKTOP_CONSENT_STORAGE_KEY,
] as const;

/** One exact target the delete-all may touch. No prefixes, no wildcards. */
export interface NewPiiErasureTarget {
  surface: string;
  id: string;
}

/**
 * The exact, ordered target plan: one row per authorised new-PII key, on the
 * one storage surface the route writes to.
 */
export function newPiiErasureTargets(): NewPiiErasureTarget[] {
  return [
    ...DESKTOP_ERASURE_STORAGE_KEYS.map((id) => ({
      surface: NEW_PII_ERASURE_SURFACE,
      id,
    })),
    ...DESKTOP_PII_TABLES.map((id) => ({
      surface: NEW_PII_ERASURE_TABLE_SURFACE,
      id,
    })),
    ...DESKTOP_PII_FILE_TARGET_IDS.map((id) => ({
      surface: NEW_PII_ERASURE_FILE_SURFACE,
      id,
    })),
  ];
}

/**
 * The authorised key a target names, or `null` when it names anything else.
 *
 * A legacy key, a domain table, a prefix-only invented name and a foreign
 * surface all resolve to `null` — which is what makes a mixed/legacy plan fail
 * closed rather than being silently dropped from the purge.
 */
export function newPiiErasureKeyForTarget(
  target: NewPiiErasureTarget,
): string | null {
  return target.surface === NEW_PII_ERASURE_SURFACE &&
    isNewPiiStorageKey(target.id)
    ? target.id
    : null;
}

/**
 * True only for the COMPLETE exact plan: all three authorised keys, on the
 * exact surface, with no duplicate and no extra.
 */
export function isExactNewPiiErasurePlan(
  targets: readonly NewPiiErasureTarget[],
): boolean {
  if (!Array.isArray(targets)) return false;
  const expected = newPiiErasureTargets();
  if (targets.length !== expected.length) return false;
  const keys = new Set<string>();
  for (const target of targets) {
    if (!isTarget(target)) return false;
    const key = targetKey(target);
    if (!expected.some((item) => targetKey(item) === key)) return false;
    if (keys.has(key)) return false;
    keys.add(key);
  }
  return expected.every((target) => keys.has(targetKey(target)));
}

export interface NewPiiErasureJournal {
  version: typeof NEW_PII_ERASURE_JOURNAL_VERSION;
  request_id: string;
  operation: typeof NEW_PII_ERASURE_OPERATION;
  /** Opaque profile identifier — never a name, email or device identifier. */
  profile: string;
  /** Exact, sorted, de-duplicated targets. */
  targets: NewPiiErasureTarget[];
  /** SHA-256 binding of the exact scope, including target-pattern identifiers. */
  scope_hash: string;
  /** Main-process confirmation timestamp; renderer confirmation is not authority. */
  confirmed_at: string;
  issued_at: string;
  expires_at: string;
  /** One-use nonce, presented by a trusted verification. */
  nonce: string;
  /** Set once the nonce is consumed; makes the claim one-use. */
  claimed_nonce: string | null;
  state: NewPiiErasureState;
  attempts: number;
  /** Set when the erase reaches `completed`; makes the retry receipt stable. */
  completed_at: string | null;
}

export interface NewPiiErasureClaim {
  nonce: string;
  operation: typeof NEW_PII_ERASURE_OPERATION;
  profile: string;
  targets: NewPiiErasureTarget[];
  scope_hash: string;
}

export type NewPiiErasureClaimRejection =
  "expired" | "already_claimed" | "binding_mismatch";

export type NewPiiErasureClaimResult =
  { ok: true } | { ok: false; reason: NewPiiErasureClaimRejection };

const STATES: readonly NewPiiErasureState[] = [
  "pending",
  "incomplete",
  "erase_pending_renderer_clear",
  "erase_finalizing",
  "completed",
];
const ALLOWED_KEYS = new Set([
  "version",
  "request_id",
  "operation",
  "profile",
  "targets",
  "scope_hash",
  "confirmed_at",
  "issued_at",
  "expires_at",
  "nonce",
  "claimed_nonce",
  "state",
  "attempts",
  "completed_at",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isProfileBinding(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

function isTarget(value: unknown): value is NewPiiErasureTarget {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    isNonEmptyString(value.surface) &&
    isNonEmptyString(value.id)
  );
}

function targetKey(target: NewPiiErasureTarget): string {
  return `${target.surface}\0${target.id}`;
}

function normalizeTargets(
  targets: readonly NewPiiErasureTarget[],
): NewPiiErasureTarget[] {
  return [...targets]
    .map((target) => ({ surface: target.surface, id: target.id }))
    .sort(
      (a, b) => a.surface.localeCompare(b.surface) || a.id.localeCompare(b.id),
    );
}

function targetsMatch(
  a: readonly NewPiiErasureTarget[],
  b: readonly NewPiiErasureTarget[],
): boolean {
  const left = normalizeTargets(a);
  const right = normalizeTargets(b);
  return (
    left.length === right.length &&
    left.every((target, index) => targetKey(target) === targetKey(right[index]))
  );
}

export interface CreateNewPiiErasureJournalInput {
  requestId: string;
  profile: string;
  targets: readonly NewPiiErasureTarget[];
  scopeHash: string;
  confirmedAt: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
}

/**
 * Build a pending journal. Throws on an invalid input or a plan that is not the
 * exact Desktop matrix: a malformed request must never become a durable record.
 */
export function createNewPiiErasureJournal(
  input: CreateNewPiiErasureJournalInput,
): NewPiiErasureJournal {
  if (!isNonEmptyString(input.requestId)) {
    throw new Error("new-PII erasure requestId must be a non-empty string");
  }
  if (!isProfileBinding(input.profile)) {
    throw new Error("new-PII erasure profile must be a SHA-256 binding");
  }
  if (!isNonEmptyString(input.nonce)) {
    throw new Error("new-PII erasure nonce must be a non-empty string");
  }
  if (!Array.isArray(input.targets) || !input.targets.every(isTarget)) {
    throw new Error("new-PII erasure targets must be a non-empty target list");
  }
  if (!/^[a-f0-9]{64}$/.test(input.scopeHash)) {
    throw new Error("Desktop erasure scopeHash must be a SHA-256 hex digest");
  }
  if (!isExactNewPiiErasurePlan(input.targets)) {
    throw new Error(
      "new-PII erasure targets must be exactly the authorised new-PII keys",
    );
  }
  const normalized = [
    ...new Map(
      normalizeTargets(input.targets).map((target) => [
        targetKey(target),
        target,
      ]),
    ).values(),
  ];
  if (
    !isIsoTimestamp(input.issuedAt) ||
    !isIsoTimestamp(input.expiresAt) ||
    !isIsoTimestamp(input.confirmedAt) ||
    Date.parse(input.expiresAt) <= Date.parse(input.issuedAt)
  ) {
    throw new Error(
      "new-PII erasure timestamps must be an increasing ISO interval",
    );
  }
  return {
    version: NEW_PII_ERASURE_JOURNAL_VERSION,
    request_id: input.requestId,
    operation: NEW_PII_ERASURE_OPERATION,
    profile: input.profile,
    targets: normalized,
    scope_hash: input.scopeHash,
    confirmed_at: input.confirmedAt,
    issued_at: input.issuedAt,
    expires_at: input.expiresAt,
    nonce: input.nonce,
    claimed_nonce: null,
    state: "pending",
    attempts: 0,
    completed_at: null,
  };
}

/** Strict structural validation of a persisted journal. */
export function isValidNewPiiErasureJournal(
  value: unknown,
): value is NewPiiErasureJournal {
  if (!isRecord(value)) return false;
  if (
    Object.keys(value).length !== ALLOWED_KEYS.size ||
    !Object.keys(value).every((key) => ALLOWED_KEYS.has(key))
  )
    return false;
  if (value.version !== NEW_PII_ERASURE_JOURNAL_VERSION) return false;
  if (!isNonEmptyString(value.request_id)) return false;
  if (value.operation !== NEW_PII_ERASURE_OPERATION) return false;
  if (!isProfileBinding(value.profile)) return false;
  if (!isNonEmptyString(value.nonce)) return false;
  if (
    typeof value.scope_hash !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.scope_hash)
  )
    return false;
  if (!isIsoTimestamp(value.confirmed_at)) return false;
  if (value.claimed_nonce !== null && !isNonEmptyString(value.claimed_nonce)) {
    return false;
  }
  if (!isIsoTimestamp(value.issued_at) || !isIsoTimestamp(value.expires_at)) {
    return false;
  }
  if (Date.parse(value.expires_at) <= Date.parse(value.issued_at)) return false;
  if (!STATES.includes(value.state as NewPiiErasureState)) return false;
  if (!Number.isSafeInteger(value.attempts) || (value.attempts as number) < 0) {
    return false;
  }
  if (value.completed_at !== null && !isIsoTimestamp(value.completed_at)) {
    return false;
  }
  if (!Array.isArray(value.targets) || value.targets.length === 0) return false;
  if (!value.targets.every(isTarget)) return false;
  const keys = value.targets.map((target) => targetKey(target));
  if (new Set(keys).size !== keys.length) return false;
  return true;
}

/** True when `now` is at or after `expires_at`. */
export function isNewPiiErasureExpired(
  journal: NewPiiErasureJournal,
  now: Date,
): boolean {
  return now.getTime() >= Date.parse(journal.expires_at);
}

/**
 * Verify a trusted claim against the journal WITHOUT mutating it.
 *
 * Order matters: expiry and replay are checked before the binding comparison,
 * so a replayed claim on an expired request reports the more specific
 * `already_claimed` only when it was actually claimed.
 */
export function verifyNewPiiErasureClaim(
  journal: NewPiiErasureJournal,
  claim: NewPiiErasureClaim,
  now: Date,
): NewPiiErasureClaimResult {
  if (isNewPiiErasureExpired(journal, now)) {
    return { ok: false, reason: "expired" };
  }
  if (journal.claimed_nonce !== null) {
    return { ok: false, reason: "already_claimed" };
  }
  if (
    claim.operation !== journal.operation ||
    claim.profile !== journal.profile ||
    claim.nonce !== journal.nonce ||
    claim.scope_hash !== journal.scope_hash ||
    !targetsMatch(claim.targets, journal.targets)
  ) {
    return { ok: false, reason: "binding_mismatch" };
  }
  return { ok: true };
}

/**
 * Apply an outcome idempotently. `completed` is terminal: a late `incomplete`
 * result (a retry that raced the completion) can never reopen it.
 */
export function applyNewPiiErasureOutcome(
  journal: NewPiiErasureJournal,
  outcome:
    | "incomplete"
    | "erase_pending_renderer_clear"
    | "erase_finalizing"
    | "completed",
  completedAt?: string,
): NewPiiErasureJournal {
  if (journal.state === "completed") return journal;
  if (journal.state === outcome) return journal;
  return {
    ...journal,
    state: outcome,
    attempts: journal.attempts + 1,
    completed_at:
      outcome === "completed"
        ? (completedAt ?? journal.completed_at)
        : journal.completed_at,
  };
}

/**
 * Whether new PII writes must be blocked while this journal exists. Only a
 * verifiably COMPLETED journal releases the lock; `pending` and `incomplete`
 * both block.
 */
export function newPiiErasureBlocksPiiWrites(
  journal: NewPiiErasureJournal,
): boolean {
  return journal.state !== "completed";
}
