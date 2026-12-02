/** Main-process durable consent-withdrawal lock for Desktop PII IPC. */

import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import {
  getPolicyVersion,
  loadManifest,
  type ManifestDocument,
} from "../src/shared/lib/dataManifest.js";
import { canonicalJson } from "../src/shared/lib/canonicalJson.js";
import { isValidConsentRecordValue } from "./consentRecord.js";
import { fixtureCandidatePaths } from "./manifestSource.js";
import { readStoredRow, type MinimalStorageDb } from "./storageRows.js";

export const CONSENT_STORAGE_KEY = "open3dcalc_consent_v1";
const LOCK_FILE = "consent-withdrawal-lock.json";

interface ConsentWithdrawalLock {
  version: 1;
  profile: string;
  receiptId: string;
  withdrawnAt: string;
}

interface ConsentReceiptLike {
  receipt_id: string;
  policy_version: string;
  policy_hash: string;
  granted_at: string;
  legal_basis: "consent";
  withdrawn_at: null | string;
}

interface ConsentStateLike {
  consentGiven?: boolean;
  consentDate?: number | null;
  receipt?: ConsentReceiptLike | null;
  receiptDigest?: string | null;
  withdrawnReceipts?: ConsentReceiptLike[];
  [key: string]: unknown;
}

interface ConsentEnvelopeLike {
  state: ConsentStateLike;
  version: 1;
}

export class ConsentWithdrawalGateError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`[consentWithdrawal] refused (${reason})`);
    this.name = "ConsentWithdrawalGateError";
    this.reason = reason;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseConsentEnvelope(value: unknown): ConsentEnvelopeLike | null {
  if (!isValidConsentRecordValue(value)) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isRecord(parsed) || !isRecord(parsed.state)) return null;
    return parsed as unknown as ConsentEnvelopeLike;
  } catch {
    return null;
  }
}

function currentPolicy(): { version: string; hash: string } {
  for (const candidate of fixtureCandidatePaths()) {
    try {
      const document = JSON.parse(
        fs.readFileSync(candidate, "utf8"),
      ) as ManifestDocument;
      loadManifest(document);
      return {
        version: getPolicyVersion(document),
        hash: `sha256:${createHash("sha256")
          .update(canonicalJson(document), "utf8")
          .digest("hex")}`,
      };
    } catch {
      // Try the next known packaged/source fixture location.
    }
  }
  throw new ConsentWithdrawalGateError("manifest_unavailable");
}

function hasValidConsentReceiptDigest(
  receipt: unknown,
  digest: unknown,
): receipt is ConsentReceiptLike {
  if (!isRecord(receipt) || typeof digest !== "string") return false;
  const wrapper = JSON.stringify({
    state: { receipt, receiptDigest: digest },
    version: 1,
  });
  if (!isValidConsentRecordValue(wrapper)) return false;
  const actualDigest = `sha256:${createHash("sha256")
    .update(canonicalJson(receipt), "utf8")
    .digest("hex")}`;
  return (
    digest === actualDigest &&
    receipt.legal_basis === "consent" &&
    receipt.withdrawn_at === null &&
    Number.isFinite(Date.parse(String(receipt.granted_at))) &&
    typeof receipt.policy_version === "string" &&
    receipt.policy_version.length > 0 &&
    typeof receipt.policy_hash === "string" &&
    receipt.policy_hash.length > 0
  );
}

export function isValidCurrentConsentReceipt(
  receipt: unknown,
  digest: unknown,
): receipt is ConsentReceiptLike {
  if (!hasValidConsentReceiptDigest(receipt, digest)) return false;
  const current = currentPolicy();
  return (
    receipt.policy_version === current.version &&
    receipt.policy_hash === current.hash
  );
}

export function consentWithdrawalLockPath(dir: string): string {
  return path.join(dir, LOCK_FILE);
}

export function loadConsentWithdrawalLock(
  dir: string,
  profile: string,
): ConsentWithdrawalLock | null {
  const file = consentWithdrawalLockPath(dir);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      parsed.profile !== profile ||
      typeof parsed.receiptId !== "string" ||
      parsed.receiptId.length === 0 ||
      typeof parsed.withdrawnAt !== "string" ||
      !Number.isFinite(Date.parse(parsed.withdrawnAt))
    ) {
      throw new Error("invalid lock");
    }
    return parsed as unknown as ConsentWithdrawalLock;
  } catch {
    throw new ConsentWithdrawalGateError("withdrawal_lock_invalid");
  }
}

function fsyncDirectory(dir: string): void {
  if (process.platform === "win32") return;
  const descriptor = fs.openSync(dir, "r");
  try {
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

export function persistConsentWithdrawalLock(
  dir: string,
  profile: string,
  receiptId: string,
  withdrawnAt: string,
): ConsentWithdrawalLock {
  if (!/^[a-f0-9]{64}$/.test(profile)) {
    throw new ConsentWithdrawalGateError("profile_binding_unavailable");
  }
  const existing = loadConsentWithdrawalLock(dir, profile);
  if (existing) {
    if (existing.receiptId !== receiptId) {
      throw new ConsentWithdrawalGateError("withdrawal_in_progress");
    }
    return existing;
  }
  if (!receiptId || !Number.isFinite(Date.parse(withdrawnAt))) {
    throw new ConsentWithdrawalGateError("invalid_withdrawal");
  }
  fs.mkdirSync(dir, { recursive: true });
  const lock: ConsentWithdrawalLock = {
    version: 1,
    profile,
    receiptId,
    withdrawnAt,
  };
  const file = consentWithdrawalLockPath(dir);
  const temporary = `${file}.tmp-${process.pid}-${randomUUID()}`;
  const descriptor = fs.openSync(temporary, "wx", 0o600);
  try {
    fs.writeFileSync(descriptor, JSON.stringify(lock), "utf8");
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  fs.renameSync(temporary, file);
  fsyncDirectory(dir);
  return lock;
}

export function clearConsentWithdrawalLock(
  dir: string,
  profile: string,
  expectedReceiptId: string,
): void {
  const lock = loadConsentWithdrawalLock(dir, profile);
  if (!lock || lock.receiptId !== expectedReceiptId) {
    throw new ConsentWithdrawalGateError("withdrawal_binding_mismatch");
  }
  fs.unlinkSync(consentWithdrawalLockPath(dir));
  fsyncDirectory(dir);
}

function stateHasUnresolvedWithdrawal(state: ConsentStateLike): boolean {
  const withdrawals = state.withdrawnReceipts ?? [];
  if (withdrawals.length === 0) return false;
  const receipt = state.receipt;
  if (!receipt) return true;
  if (
    receipt.withdrawn_at !== null ||
    !hasValidConsentReceiptDigest(receipt, state.receiptDigest)
  ) {
    return true;
  }
  const latestWithdrawal = withdrawals.reduce((latest, item) => {
    if (typeof item.withdrawn_at !== "string") return Number.POSITIVE_INFINITY;
    const timestamp = Date.parse(item.withdrawn_at);
    return Number.isFinite(timestamp)
      ? Math.max(latest, timestamp)
      : Number.POSITIVE_INFINITY;
  }, Number.NEGATIVE_INFINITY);
  return Date.parse(receipt.granted_at) <= latestWithdrawal;
}

/** Lock read/write access if a durable withdrawal or malformed state is present. */
export function consentWithdrawalLocksPii(
  db: MinimalStorageDb,
  dir: string,
  profile: string,
): boolean {
  try {
    if (loadConsentWithdrawalLock(dir, profile)) return true;
    const value = readStoredRow(db, CONSENT_STORAGE_KEY);
    if (value === null) return false;
    const envelope = parseConsentEnvelope(value);
    if (!envelope) return true;
    return stateHasUnresolvedWithdrawal(envelope.state);
  } catch {
    return true;
  }
}

/** Return the unresolved withdrawn receipt in a well-formed persisted value. */
export function withdrawnReceiptToLock(value: unknown): {
  receiptId: string;
  withdrawnAt: string;
} | null {
  const envelope = parseConsentEnvelope(value);
  if (!envelope || !stateHasUnresolvedWithdrawal(envelope.state)) return null;
  const receipts = envelope.state.withdrawnReceipts ?? [];
  const latest = [...receipts].sort((left, right) =>
    String(right.withdrawn_at).localeCompare(String(left.withdrawn_at)),
  )[0];
  if (!latest || typeof latest.withdrawn_at !== "string") return null;
  return { receiptId: latest.receipt_id, withdrawnAt: latest.withdrawn_at };
}

export function readValidConsentEnvelope(
  db: MinimalStorageDb,
): { value: string; envelope: ConsentEnvelopeLike } | null {
  const value = readStoredRow(db, CONSENT_STORAGE_KEY);
  if (value === null) return null;
  const envelope = parseConsentEnvelope(value);
  if (!envelope) throw new ConsentWithdrawalGateError("consent_record_invalid");
  return { value, envelope };
}
