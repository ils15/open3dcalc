/**
 * Legacy pure receipt-scoped purge helpers. No Electron IPC route exposes this
 * module: consent withdrawal is non-destructive and uses `consentIpc.ts`.
 */

import type { WithdrawalClaim } from "../src/shared/lib/consent/withdrawal.js";
import {
  NEW_PII_ERASURE_SURFACE,
  newPiiErasureKeyForTarget,
  type NewPiiErasureTarget,
} from "../src/shared/lib/localData/newPiiErasureJournal.js";
import {
  NEW_PII_DOMAIN_KEYS,
  type NewPiiDomain,
  type NewPiiStorageKey,
} from "../src/shared/lib/localData/newPiiNamespace.js";
import type { MinimalStorageDb } from "./storageRows.js";
import { deleteNewPiiRow, remainingNewPiiRows } from "./newPiiStore.js";
import {
  claimWithdrawalVerification,
  completeWithdrawal,
  loadWithdrawalJournal,
  markWithdrawalIncomplete,
} from "./withdrawalJournal.js";

export type WithdrawalPurgeResult =
  { ok: true; purged: string[] } | { ok: false; reason: string };

/**
 * The exact new-PII targets a receipt scope authorises.
 *
 * The logical domains the local route owns are mapped through
 * `NEW_PII_DOMAIN_KEYS`; a domain outside the scope contributes no target, so
 * the purge can never widen beyond what the receipt granted.
 */
export function newPiiWithdrawalTargets(
  scope: readonly string[],
): NewPiiErasureTarget[] {
  const domains: NewPiiDomain[] = ["customers", "quotes", "history"];
  const targets: NewPiiErasureTarget[] = [];
  for (const domain of domains) {
    if (scope.includes(domain)) {
      targets.push({
        surface: NEW_PII_ERASURE_SURFACE,
        id: NEW_PII_DOMAIN_KEYS[domain],
      });
    }
  }
  return targets;
}

export interface WithdrawalPurgeInput {
  dir: string;
  db: MinimalStorageDb;
  claim: WithdrawalClaim;
  now: Date;
}

/**
 * Verify (or resume) the withdrawal, purge the exact scoped new-PII rows, and
 * complete only on a verified postcondition.
 */
export function runWithdrawalPurge(
  input: WithdrawalPurgeInput,
): WithdrawalPurgeResult {
  const { dir, db, claim, now } = input;
  const journal = loadWithdrawalJournal(dir);
  if (!journal) return { ok: false, reason: "no_request" };
  // Completed is terminal: an idempotent re-run reports no work, but ONLY for
  // the exact nonce that settled it. A foreign/stale token must never receive a
  // free success — that is the reuse that let a new receipt see `ok: true` with
  // rows remaining.
  if (journal.state === "completed") {
    if (
      journal.claimed_nonce === null ||
      journal.claimed_nonce !== claim.nonce
    ) {
      return { ok: false, reason: "binding_mismatch" };
    }
    return { ok: true, purged: [] };
  }

  let current = journal;
  if (current.claimed_nonce === null) {
    const verdict = claimWithdrawalVerification(dir, claim, now);
    if (!verdict.ok) return { ok: false, reason: verdict.reason };
    current = verdict.journal;
  } else if (current.claimed_nonce !== claim.nonce) {
    return { ok: false, reason: "binding_mismatch" };
  }

  // Exact new-PII targets only. A legacy/mixed target fails closed BEFORE any
  // delete and keeps the lock engaged.
  const keys: NewPiiStorageKey[] = [];
  for (const target of current.targets) {
    const key = newPiiErasureKeyForTarget(target);
    if (key === null) {
      markWithdrawalIncomplete(dir, current.request_id);
      return { ok: false, reason: "plan_refused" };
    }
    keys.push(key as NewPiiStorageKey);
  }
  if (keys.length === 0) {
    markWithdrawalIncomplete(dir, current.request_id);
    return { ok: false, reason: "plan_refused" };
  }

  for (const key of keys) deleteNewPiiRow(db, key);

  const remaining = remainingNewPiiRows(db, keys);
  if (remaining.length > 0) {
    markWithdrawalIncomplete(dir, current.request_id);
    return { ok: false, reason: "purge_unverified" };
  }

  completeWithdrawal(dir, current.request_id);
  return { ok: true, purged: keys };
}
