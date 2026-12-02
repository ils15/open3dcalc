/**
 * Exact Desktop-local PII delete-all — main process only.
 *
 * ## What this is, and what it deliberately is NOT
 *
 * It erases only the approved Desktop matrix: the exact three active and four
 * legacy storage keys, consent receipt last, six exact SQLite PII tables, and
 * exact current/legacy app-owned snapshot/import file patterns. It never
 * touches browser stores, the database file, user-selected exports/backups,
 * preferences or arbitrary appdata.
 *
 * ## The durable, one-use protocol
 *
 * `request` is exposed only after native main-process confirmation. It persists
 * a PII-free journal and issues a one-use nonce bound to operation, profile,
 * scope hash and exact target plan. `start` transactionally deletes exact
 * SQLite targets and approved owned files, then keeps the write lock while all
 * live renderers clear their in-memory stores. The consent receipt is removed
 * only after every renderer acknowledges; main then rescans every target and
 * records completion.
 *
 * ## Fail-closed
 *
 * Any unknown target, active legacy saga, unreadable target or failed rescan
 * refuses and keeps the lock. Completed-token replays are revalidated and
 * rescanned; data appearing after completion is stale and is never deleted by
 * the old authorization. No physical-overwrite guarantee is made.
 */

import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { IpcMain, IpcMainInvokeEvent } from "electron";
import {
  applyNewPiiErasureOutcome,
  createNewPiiErasureJournal,
  isExactNewPiiErasurePlan,
  isNewPiiErasureExpired,
  isValidNewPiiErasureJournal,
  NEW_PII_ERASURE_OPERATION,
  NEW_PII_ERASURE_JOURNAL_VERSION,
  newPiiErasureBlocksPiiWrites,
  newPiiErasureTargets,
  NEW_PII_ERASURE_TABLE_SURFACE,
  DESKTOP_CONSENT_STORAGE_KEY,
  DESKTOP_PII_TABLES,
  DESKTOP_PII_FILE_TARGET_IDS,
  NEW_PII_ERASURE_FILE_SURFACE,
  NEW_PII_ERASURE_SURFACE,
  verifyNewPiiErasureClaim,
  type NewPiiErasureClaim,
  type NewPiiErasureJournal,
  type NewPiiErasureTarget,
} from "../src/shared/lib/localData/newPiiErasureJournal.js";
import type { MinimalStorageDb } from "./storageRows.js";
import {
  ELECTRON_LOCALSTORAGE_PII_KEYS,
  getDesktopErasurePolicy,
  validateDesktopPiiTargetPlan,
  type DesktopErasurePolicy,
  type DesktopPiiTarget,
} from "./erasurePolicy.js";
import {
  betaElectronPiiRefusal,
  isBetaElectronRuntime,
} from "./betaRuntime.js";
import {
  isValidSagaJournal,
  PLATFORM_STORES,
} from "../src/shared/lib/erasureSaga/types.js";

const STORAGE_PII_KEYS = [
  ...newPiiErasureTargets()
    .filter((target) => target.surface === NEW_PII_ERASURE_SURFACE)
    .map((target) => target.id),
] as const;
const ADDITIONAL_DELETE_ALL_STORAGE_KEYS = [
  "open3dcalc_workshop_profile_v1",
] as const;
const LEGACY_V20_ERASURE_OPERATION = "delete_all_new_pii";
const LEGACY_V20_JOURNAL_KEYS = new Set([
  "request_id",
  "operation",
  "profile",
  "targets",
  "issued_at",
  "expires_at",
  "nonce",
  "claimed_nonce",
  "state",
  "attempts",
  "completed_at",
]);
const CONSENT_KEY = DESKTOP_CONSENT_STORAGE_KEY;
const CONTENT_TABLE_DELETE_ORDER = [
  "quote_items",
  "quotes",
  "customers",
  "history_entries",
  "pii_stage",
  "legacy_residue",
] as const;
const SNAPSHOT_BASENAME = "new-pii-erasure-snapshot.json";
const DIAGNOSTIC_PATH_REGISTRY = "diagnostic-export-paths.json";
const IMPORT_STAGE_NAME = /^\.open3dcalc-import-\d+\.tmp$/;
const CURRENT_SNAPSHOT_TMP_NAME = /^new-pii-erasure-snapshot\.json\.tmp-\d+$/;
const OLD_SNAPSHOT_NAME =
  /^snapshot-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:bin|meta\.json)$/;

type FullErasureDatabase = MinimalStorageDb & {
  transaction?: (work: () => void) => (() => void) & { immediate?: () => void };
};

/** The default lifetime of an issued nonce. */
export const NEW_PII_ERASURE_TTL_MS = 10 * 60 * 1000;

export function newPiiErasureJournalPath(dir: string): string {
  return path.join(dir, "new-pii-erasure-journal.json");
}

export function newPiiErasureSnapshotPath(dir: string): string {
  return path.join(dir, "new-pii-erasure-snapshot.json");
}

/**
 * Derive a stable, profile-specific, non-PII binding for durable erasure
 * journals. The canonical profile path is hashed and never written to disk.
 */
export function createNewPiiErasureProfileBinding(
  userDataDir: string,
  appIdentity: string,
): string {
  if (typeof appIdentity !== "string" || appIdentity.trim().length === 0) {
    throw new NewPiiErasureRefusedError("profile_binding_unavailable");
  }
  let canonicalUserData: string;
  try {
    const resolvedUserData = path.resolve(userDataDir);
    fs.mkdirSync(resolvedUserData, { recursive: true });
    canonicalUserData = fs.realpathSync.native(resolvedUserData);
  } catch {
    throw new NewPiiErasureRefusedError("profile_binding_unavailable");
  }
  return createHash("sha256")
    .update("open3dcalc-desktop-erasure-profile-v1\0", "utf8")
    .update(appIdentity.trim(), "utf8")
    .update("\0", "utf8")
    .update(canonicalUserData, "utf8")
    .digest("hex");
}

/** Raised for anything this operation refuses. `reason` is a compile-time code. */
export class NewPiiErasureRefusedError extends Error {
  readonly code = "new_pii_erasure_refused";
  readonly reason: string;
  constructor(reason: string) {
    super(`[newPiiErasure] refused (${reason})`);
    this.name = "NewPiiErasureRefusedError";
    this.reason = reason;
  }
}

/**
 * Compare the exact Desktop delete plan to the current manifest-derived
 * inventory. Manifest blockers are preserved: this route never converts Web
 * destinations or unverified PII surfaces into Desktop deletion targets.
 */
export function validateNewPiiErasureManifestCoverage(
  plan: readonly NewPiiErasureTarget[],
  policy?: DesktopErasurePolicy,
): { available: boolean; blockerCodes: string[] } {
  if (!isExactNewPiiErasurePlan(plan)) {
    return { available: false, blockerCodes: ["plan_refused"] };
  }
  let currentPolicy = policy;
  try {
    currentPolicy ??= getDesktopErasurePolicy();
  } catch {
    return {
      available: false,
      blockerCodes: ["manifest_unavailable", "manifest_coverage_incomplete"],
    };
  }
  if (!currentPolicy.available) {
    return {
      available: false,
      blockerCodes: [
        "manifest_coverage_incomplete",
        ...currentPolicy.blockerCodes,
      ].sort(),
    };
  }
  const expectedDesktopTargets = [
    ...currentPolicy.targets,
    ...currentPolicy.approvedProtocolTargets,
  ];
  if (
    !validateDesktopPiiTargetPlan(
      expectedDesktopTargets,
      expectedDesktopTargets,
    )
  ) {
    return { available: false, blockerCodes: ["manifest_policy_invalid"] };
  }
  const desktopPlan: DesktopPiiTarget[] = [];
  for (const target of plan) {
    if (target.surface === NEW_PII_ERASURE_SURFACE) {
      desktopPlan.push({ surface: "sqlite_storage_table", id: target.id });
      if (ELECTRON_LOCALSTORAGE_PII_KEYS.includes(target.id)) {
        desktopPlan.push({ surface: "localStorage", id: target.id });
      }
    } else if (target.surface === NEW_PII_ERASURE_TABLE_SURFACE) {
      desktopPlan.push({ surface: "sqlite_domain_tables", id: target.id });
    } else if (
      target.surface === NEW_PII_ERASURE_FILE_SURFACE &&
      (DESKTOP_PII_FILE_TARGET_IDS as readonly string[]).includes(target.id)
    ) {
      desktopPlan.push({ surface: "app_owned_file_pattern", id: target.id });
    }
  }
  if (!validateDesktopPiiTargetPlan(desktopPlan, expectedDesktopTargets)) {
    return { available: false, blockerCodes: ["manifest_target_mismatch"] };
  }
  return { available: true, blockerCodes: [] };
}

function assertCurrentManifestCoverage(
  plan: readonly NewPiiErasureTarget[],
): void {
  const coverage = validateNewPiiErasureManifestCoverage(plan);
  if (!coverage.available) {
    throw new NewPiiErasureRefusedError(
      `manifest_coverage_incomplete:${coverage.blockerCodes.join(",")}`,
    );
  }
}

function scopeHash(targets: readonly NewPiiErasureTarget[]): string {
  const canonical = [...targets]
    .map(({ surface, id }) => `${surface}\0${id}`)
    .sort()
    .join("\n");
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

function throwIfActiveLegacyErasureJournal(dir: string): void {
  const oldJournalPath = path.join(dir, "erasure", "erasure-journal.json");
  if (fs.existsSync(oldJournalPath)) {
    let oldJournal: unknown;
    try {
      oldJournal = JSON.parse(fs.readFileSync(oldJournalPath, "utf8"));
    } catch {
      throw new NewPiiErasureRefusedError("legacy_journal_recovery_required");
    }
    if (!isValidSagaJournal(oldJournal, PLATFORM_STORES.electron)) {
      throw new NewPiiErasureRefusedError("legacy_journal_recovery_required");
    }
    if (
      oldJournal.state !== "committed" &&
      oldJournal.state !== "rolled_back"
    ) {
      throw new NewPiiErasureRefusedError("legacy_journal_recovery_required");
    }
  }
}

function existsWithoutFollowingLinks(file: string): boolean {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw new NewPiiErasureRefusedError("target_enumeration_failed");
  }
  if (!stat.isFile()) {
    throw new NewPiiErasureRefusedError("target_enumeration_failed");
  }
  return true;
}

/** Recognize a user-selected diagnostic export by its app-written sidecar. */
function diagnosticPathHash(file: string): string {
  return createHash("sha256").update(path.resolve(file), "utf8").digest("hex");
}

function registeredDiagnosticPath(dir: string, file: string): boolean {
  const registryPath = path.join(dir, DIAGNOSTIC_PATH_REGISTRY);
  if (!existsWithoutFollowingLinks(registryPath)) return false;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(registryPath, "utf8"));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      Object.keys(parsed as Record<string, unknown>)
        .sort()
        .join(",") !== "path_hashes,version" ||
      (parsed as Record<string, unknown>).version !== 1 ||
      !Array.isArray((parsed as Record<string, unknown>).path_hashes) ||
      !((parsed as Record<string, unknown>).path_hashes as unknown[]).every(
        (hash) => typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash),
      )
    ) {
      throw new Error("invalid registry");
    }
    return (parsed as { path_hashes: string[] }).path_hashes.includes(
      diagnosticPathHash(file),
    );
  } catch {
    throw new NewPiiErasureRefusedError("target_ownership_ambiguous");
  }
}

/** Register a user-chosen export path before any asynchronous backup write. */
export function protectDiagnosticExportPath(
  dir: string,
  targetPath: string,
): void {
  const root = path.resolve(dir);
  const target = path.resolve(targetPath);
  const relative = path.relative(root, target);
  if (
    relative === "" ||
    relative === "." ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    return;
  }

  const registryPath = path.join(root, DIAGNOSTIC_PATH_REGISTRY);
  let hashes: string[] = [];
  if (existsWithoutFollowingLinks(registryPath)) {
    const parsed: unknown = JSON.parse(fs.readFileSync(registryPath, "utf8"));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      Object.keys(parsed as Record<string, unknown>)
        .sort()
        .join(",") !== "path_hashes,version" ||
      (parsed as Record<string, unknown>).version !== 1 ||
      !Array.isArray((parsed as Record<string, unknown>).path_hashes) ||
      !((parsed as Record<string, unknown>).path_hashes as unknown[]).every(
        (hash) => typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash),
      )
    ) {
      throw new NewPiiErasureRefusedError("target_ownership_ambiguous");
    }
    hashes = (parsed as { path_hashes: string[] }).path_hashes;
  }
  const hash = diagnosticPathHash(target);
  if (!hashes.includes(hash)) hashes.push(hash);
  const tmp = `${registryPath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, path_hashes: hashes }), {
    encoding: "utf8",
    mode: 0o600,
  });
  fs.renameSync(tmp, registryPath);
}

function isDiagnosticExportPath(dir: string, file: string): boolean {
  if (registeredDiagnosticPath(dir, file)) return true;
  const metaPath = `${file}.meta.json`;
  if (!existsWithoutFollowingLinks(metaPath)) return false;
  try {
    const value: unknown = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    if (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      Object.keys(value as Record<string, unknown>)
        .sort()
        .join(",") === "createdAt,redacted,retentionDays,strip_failures" &&
      typeof (value as Record<string, unknown>).createdAt === "string" &&
      Number.isFinite(
        Date.parse((value as Record<string, unknown>).createdAt as string),
      ) &&
      typeof (value as Record<string, unknown>).redacted === "boolean" &&
      (value as Record<string, unknown>).retentionDays === 14 &&
      Array.isArray((value as Record<string, unknown>).strip_failures) &&
      ((value as Record<string, unknown>).strip_failures as unknown[]).every(
        (entry) => typeof entry === "string",
      )
    ) {
      return true;
    }
  } catch {
    // A same-name sidecar that cannot prove the app-owned export shape makes
    // ownership ambiguous; fail closed rather than deleting a user file.
  }
  throw new NewPiiErasureRefusedError("target_ownership_ambiguous");
}

/** Enumerate only the verified app-owned direct-file names in the approved scope. */
function ownedPiiArtifactPaths(dir: string): string[] {
  const paths: string[] = [];
  const currentSnapshot = path.join(dir, SNAPSHOT_BASENAME);
  if (
    existsWithoutFollowingLinks(currentSnapshot) &&
    !isDiagnosticExportPath(dir, currentSnapshot)
  ) {
    paths.push(currentSnapshot);
  }

  let directEntries: string[];
  try {
    directEntries = fs.readdirSync(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
    directEntries = [];
  }
  for (const entry of directEntries) {
    const isImportStageNamespace = entry.startsWith(".open3dcalc-import-");
    const isSnapshotTempNamespace = entry.startsWith(
      "new-pii-erasure-snapshot.json.tmp-",
    );
    const isImportStage = IMPORT_STAGE_NAME.test(entry);
    const isSnapshotTemp = CURRENT_SNAPSHOT_TMP_NAME.test(entry);
    const isImportStageSidecar =
      entry.endsWith(".meta.json") &&
      IMPORT_STAGE_NAME.test(entry.slice(0, -".meta.json".length));
    if (
      (isImportStageNamespace && !isImportStage && !isImportStageSidecar) ||
      (isSnapshotTempNamespace && !isSnapshotTemp)
    ) {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
    if (isSnapshotTemp || isImportStage) {
      const candidate = path.join(dir, entry);
      if (
        existsWithoutFollowingLinks(candidate) &&
        !isDiagnosticExportPath(dir, candidate)
      ) {
        paths.push(candidate);
      }
    }
  }

  const oldSnapshotDir = path.join(dir, "erasure", "erasure-snapshots");
  let dirStat: fs.Stats | null = null;
  const oldSagaDir = path.join(dir, "erasure");
  try {
    const sagaDirStat = fs.lstatSync(oldSagaDir);
    if (!sagaDirStat.isDirectory()) {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
  } catch (error) {
    if (error instanceof NewPiiErasureRefusedError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
  }
  try {
    dirStat = fs.lstatSync(oldSnapshotDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
  }
  if (dirStat) {
    if (!dirStat.isDirectory()) {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
    let entries: string[];
    try {
      entries = fs.readdirSync(oldSnapshotDir);
    } catch {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
    for (const entry of entries) {
      if (!OLD_SNAPSHOT_NAME.test(entry)) {
        throw new NewPiiErasureRefusedError("target_enumeration_failed");
      }
      const candidate = path.join(oldSnapshotDir, entry);
      if (
        existsWithoutFollowingLinks(candidate) &&
        !isDiagnosticExportPath(dir, candidate)
      ) {
        paths.push(candidate);
      }
    }
  }
  return paths;
}

function tableExists(db: MinimalStorageDb, table: string): boolean {
  const result = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name?: unknown } | undefined;
  return result?.name === table;
}

/** Rescan every approved SQLite category without reading stored PII values. */
function remainingSqlitePii(
  db: MinimalStorageDb,
  includeConsent = true,
): string[] {
  if (!tableExists(db, "storage")) {
    throw new NewPiiErasureRefusedError("target_enumeration_failed");
  }
  const remaining: string[] = [];
  for (const key of STORAGE_PII_KEYS) {
    if (!includeConsent && key === CONSENT_KEY) continue;
    const row = db.prepare("SELECT key FROM storage WHERE key = ?").get(key) as
      { key?: unknown } | undefined;
    if (row?.key === key) remaining.push(`storage:${key}`);
  }
  for (const table of DESKTOP_PII_TABLES) {
    if (!tableExists(db, table)) continue;
    const count = db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as
      { c?: unknown } | undefined;
    if (!count || !Number.isSafeInteger(count.c) || (count.c as number) < 0) {
      throw new NewPiiErasureRefusedError("target_enumeration_failed");
    }
    if ((count.c as number) > 0) remaining.push(`table:${table}`);
  }
  return remaining;
}

function eraseSqlitePii(db: MinimalStorageDb): void {
  const erase = (): void => {
    for (const key of STORAGE_PII_KEYS) {
      if (key === CONSENT_KEY) continue;
      db.prepare("DELETE FROM storage WHERE key = ?").run(key);
    }
    for (const key of ADDITIONAL_DELETE_ALL_STORAGE_KEYS) {
      db.prepare("DELETE FROM storage WHERE key = ?").run(key);
    }
    for (const table of CONTENT_TABLE_DELETE_ORDER) {
      if (tableExists(db, table)) db.prepare(`DELETE FROM ${table}`).run();
    }
  };
  const fullDb = db as FullErasureDatabase;
  if (fullDb.transaction) {
    const transaction = fullDb.transaction(erase);
    if (transaction.immediate) transaction.immediate();
    else transaction();
    return;
  }
  if (db.exec) {
    db.exec("BEGIN IMMEDIATE");
    try {
      erase();
      db.exec("COMMIT");
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Preserve the original failure; the operation remains locked.
      }
      throw error;
    }
    return;
  }
  // Narrow test/embedded handles may not expose transaction support. The exact
  // deletes remain ordered and the durable journal keeps the operation locked.
  erase();
}

function runInImmediateTransaction(
  db: MinimalStorageDb,
  work: () => void,
): void {
  const fullDb = db as FullErasureDatabase;
  if (fullDb.transaction) {
    const transaction = fullDb.transaction(work);
    if (transaction.immediate) transaction.immediate();
    else transaction();
    return;
  }
  if (db.exec) {
    db.exec("BEGIN IMMEDIATE");
    try {
      work();
      db.exec("COMMIT");
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Keep the original failure; the durable journal remains locked.
      }
      throw error;
    }
    return;
  }
  // Narrow test/embedded adapters may lack transaction support. The durable
  // journal remains locked if any step fails.
  work();
}

function removeOwnedPiiArtifacts(files: readonly string[]): void {
  for (const file of files) {
    fs.unlinkSync(file);
    syncDirectoryIfSupported(path.dirname(file));
  }
}

function rescanApprovedTargets(db: MinimalStorageDb, dir: string): string[] {
  const remaining = remainingSqlitePii(db);
  const artifacts = ownedPiiArtifactPaths(dir);
  return [
    ...remaining,
    ...artifacts.map((file) => `file:${path.relative(dir, file)}`),
  ];
}

function isCompletedLegacyV20Journal(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (!Object.keys(record).every((key) => LEGACY_V20_JOURNAL_KEYS.has(key))) {
    return false;
  }
  if (record.operation !== LEGACY_V20_ERASURE_OPERATION) return false;
  if (record.state !== "completed" && record.state !== "idle") return false;
  if (typeof record.profile !== "string" || record.profile.length === 0) {
    return false;
  }
  if (typeof record.request_id !== "string" || record.request_id.length === 0) {
    return false;
  }
  if (
    record.nonce !== undefined &&
    (typeof record.nonce !== "string" || record.nonce.length === 0)
  ) {
    return false;
  }
  if (
    record.claimed_nonce !== undefined &&
    record.claimed_nonce !== null &&
    (typeof record.claimed_nonce !== "string" ||
      record.claimed_nonce.length === 0)
  ) {
    return false;
  }
  if (
    record.issued_at !== undefined &&
    (typeof record.issued_at !== "string" ||
      !Number.isFinite(Date.parse(record.issued_at)))
  ) {
    return false;
  }
  if (
    record.expires_at !== undefined &&
    (typeof record.expires_at !== "string" ||
      !Number.isFinite(Date.parse(record.expires_at)))
  ) {
    return false;
  }
  if (
    record.attempts !== undefined &&
    (!Number.isSafeInteger(record.attempts) || (record.attempts as number) < 0)
  ) {
    return false;
  }
  if (
    record.completed_at !== undefined &&
    record.completed_at !== null &&
    (typeof record.completed_at !== "string" ||
      !Number.isFinite(Date.parse(record.completed_at)))
  ) {
    return false;
  }
  if (!Array.isArray(record.targets) || record.targets.length === 0) {
    return false;
  }
  return record.targets.every(
    (target) =>
      typeof target === "object" &&
      target !== null &&
      !Array.isArray(target) &&
      Object.keys(target).length === 2 &&
      typeof (target as Record<string, unknown>).surface === "string" &&
      ((target as Record<string, unknown>).surface as string).length > 0 &&
      typeof (target as Record<string, unknown>).id === "string" &&
      ((target as Record<string, unknown>).id as string).length > 0,
  );
}

/** Load the journal, or null when none exists. Throws on invalid bytes. */
export function loadNewPiiErasureJournal(
  dir: string,
): NewPiiErasureJournal | null {
  const file = newPiiErasureJournalPath(dir);
  if (!fs.existsSync(file)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    if (isValidNewPiiErasureJournal(parsed)) return parsed;
    if (isCompletedLegacyV20Journal(parsed)) return null;
    throw new Error("invalid journal");
  } catch {
    // Do not echo untrusted bytes. The caller preserves the file.
    throw new NewPiiErasureRefusedError("journal_invalid");
  }
}

function saveNewPiiErasureJournal(
  dir: string,
  journal: NewPiiErasureJournal,
): void {
  fs.mkdirSync(dir, { recursive: true });
  const file = newPiiErasureJournalPath(dir);
  const tmp = `${file}.tmp-${process.pid}`;
  const contents = JSON.stringify(journal, null, 2);
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeFileSync(fd, contents, "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
  syncDirectoryIfSupported(dir);
  let persisted: string;
  try {
    persisted = fs.readFileSync(file, "utf8");
  } catch {
    throw new NewPiiErasureRefusedError("journal_persistence_unverified");
  }
  if (persisted !== contents) {
    throw new NewPiiErasureRefusedError("journal_persistence_unverified");
  }
}

/** Fsync a directory, refusing platforms/filesystems without that guarantee. */
function syncDirectoryIfSupported(dir: string): void {
  if (process.platform === "win32") {
    throw new NewPiiErasureRefusedError("journal_durability_unavailable");
  }
  let fd: number;
  try {
    fd = fs.openSync(dir, fs.constants.O_RDONLY);
  } catch {
    throw new NewPiiErasureRefusedError("journal_durability_unavailable");
  }
  let syncFailed = false;
  try {
    fs.fsyncSync(fd);
  } catch {
    syncFailed = true;
  } finally {
    try {
      fs.closeSync(fd);
    } catch {
      syncFailed = true;
    }
  }
  if (syncFailed) {
    throw new NewPiiErasureRefusedError("journal_durability_unavailable");
  }
}

/**
 * Prove directory-fsync support for the journal and every existing owned-file
 * parent before authorization, journal mutation, or deletion. Return the exact
 * artifact inventory checked so deletion cannot discover a new parent late.
 */
function preflightDirectoryDurability(dir: string): string[] {
  let rootStat: fs.Stats;
  try {
    rootStat = fs.statSync(dir);
  } catch {
    throw new NewPiiErasureRefusedError("journal_durability_unavailable");
  }
  if (!rootStat.isDirectory()) {
    throw new NewPiiErasureRefusedError("journal_durability_unavailable");
  }

  const artifacts = ownedPiiArtifactPaths(dir);
  const parents = new Set<string>([path.resolve(dir)]);
  for (const artifact of artifacts) parents.add(path.dirname(artifact));
  for (const parent of parents) syncDirectoryIfSupported(parent);
  return artifacts;
}

/** Re-read and bind the durable finalization marker before removing consent. */
function verifyDurableFinalizingJournal(
  dir: string,
  expected: NewPiiErasureJournal,
  expectedProfile: string,
  token: string,
): void {
  let persisted: NewPiiErasureJournal | null;
  try {
    persisted = loadNewPiiErasureJournal(dir);
  } catch {
    throw new NewPiiErasureRefusedError("journal_persistence_unverified");
  }
  if (
    !persisted ||
    persisted.state !== "erase_finalizing" ||
    persisted.profile !== expectedProfile ||
    persisted.nonce !== token ||
    persisted.claimed_nonce !== token ||
    !isExactNewPiiErasurePlan(persisted.targets) ||
    persisted.scope_hash !== scopeHash(persisted.targets) ||
    JSON.stringify(persisted) !== JSON.stringify(expected)
  ) {
    throw new NewPiiErasureRefusedError("journal_persistence_unverified");
  }
}

export interface NewPiiErasureAuthorization {
  token: string;
  expiresAt: string;
  targets: NewPiiErasureTarget[];
}

/**
 * Persist a pending request and return its one-use nonce.
 *
 * Idempotent while a request is live (pending or incomplete) and unexpired: the
 * same profile gets the SAME nonce and the durable file is not rewritten. A
 * completed journal is replaced — the previous erase is terminal and the user
 * may erase again after writing new data.
 *
 * An EXPIRED live request is RENEWED rather than returned verbatim: its nonce
 * can never be claimed again (`verifyNewPiiErasureClaim` refuses it as
 * `expired`), so handing it back would deadlock the caller on a token that
 * always refuses. Renewal keeps the same durable request (and its snapshot
 * binding) but issues a FRESH one-use nonce and a FRESH expiry interval, which
 * also invalidates the superseded nonce.
 */
export function requestNewPiiErasure(
  dir: string,
  profile: string,
  now: Date = new Date(),
  confirmedAt: Date = now,
): NewPiiErasureAuthorization {
  if (!/^[a-f0-9]{64}$/.test(profile)) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  const targets = newPiiErasureTargets();
  assertCurrentManifestCoverage(targets);
  throwIfActiveLegacyErasureJournal(dir);
  preflightDirectoryDurability(dir);
  const existing = loadNewPiiErasureJournal(dir);
  if (existing && existing.state !== "completed") {
    if (existing.profile !== profile) {
      throw new NewPiiErasureRefusedError("request_in_progress");
    }
    if (isNewPiiErasureExpired(existing, now)) {
      const issuedAt = now.toISOString();
      const expiresAt = new Date(
        now.getTime() + NEW_PII_ERASURE_TTL_MS,
      ).toISOString();
      const renewed: NewPiiErasureJournal = {
        ...existing,
        nonce: randomUUID(),
        issued_at: issuedAt,
        expires_at: expiresAt,
        // The prior nonce is dead; a fresh claim must start from null.
        claimed_nonce: null,
      };
      saveNewPiiErasureJournal(dir, renewed);
      return {
        token: renewed.nonce,
        expiresAt,
        targets: renewed.targets,
      };
    }
    return {
      token: existing.nonce,
      expiresAt: existing.expires_at,
      targets: existing.targets,
    };
  }
  const issuedAt = now.toISOString();
  const expiresAt = new Date(
    now.getTime() + NEW_PII_ERASURE_TTL_MS,
  ).toISOString();
  const journal = createNewPiiErasureJournal({
    requestId: randomUUID(),
    profile,
    targets,
    scopeHash: scopeHash(targets),
    confirmedAt: confirmedAt.toISOString(),
    nonce: randomUUID(),
    issuedAt,
    expiresAt,
  });
  saveNewPiiErasureJournal(dir, journal);
  return { token: journal.nonce, expiresAt, targets: journal.targets };
}

/**
 * Verify and consume a one-use nonce, returning the exact plan.
 *
 * A failed verification NEVER rewrites the journal, so a replay or a mis-bound
 * claim cannot advance the operation.
 */
export function claimNewPiiErasure(
  dir: string,
  token: unknown,
  now: Date = new Date(),
  expectedProfile?: string,
): { targets: NewPiiErasureTarget[] } {
  const journal = loadNewPiiErasureJournal(dir);
  if (!journal) throw new NewPiiErasureRefusedError("no_request");
  if (typeof token !== "string" || token.length === 0) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  if (!expectedProfile || journal.profile !== expectedProfile) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  if (
    !isExactNewPiiErasurePlan(journal.targets) ||
    journal.scope_hash !== scopeHash(journal.targets)
  ) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  assertCurrentManifestCoverage(journal.targets);
  if (
    journal.claimed_nonce === token &&
    journal.state !== "completed" &&
    !isNewPiiErasureExpired(journal, now)
  ) {
    return { targets: journal.targets };
  }
  const claim: NewPiiErasureClaim = {
    nonce: token,
    operation: NEW_PII_ERASURE_OPERATION,
    profile: journal.profile,
    targets: journal.targets,
    scope_hash: journal.scope_hash,
  };
  const verdict = verifyNewPiiErasureClaim(journal, claim, now);
  if (!verdict.ok) throw new NewPiiErasureRefusedError(verdict.reason);
  preflightDirectoryDurability(dir);
  saveNewPiiErasureJournal(dir, { ...journal, claimed_nonce: token });
  return { targets: journal.targets };
}

export interface NewPiiErasureReceipt {
  request_id: string;
  completed_at: string;
  purged: string[];
}

export interface NewPiiErasureRendererClearPending {
  state: "erase_pending_renderer_clear";
  request_id: string;
  targets: NewPiiErasureTarget[];
}

export type NewPiiErasureRunResult =
  | NewPiiErasureRendererClearPending
  | { state: "completed"; receipt: NewPiiErasureReceipt };

/**
 * Run (or resume) the exact delete-all.
 *
 * The nonce is verified/consumed here when it was not already claimed, so a
 * crash between `claim` and `start` resumes with the same token. No PII backup
 * is created: the durable PII-free journal and exact idempotent deletes are
 * sufficient to recover. Completion is impossible here; every renderer must
 * clear its in-memory stores and acknowledge in a separate main-process call.
 */
export function runNewPiiErasure(
  dir: string,
  db: MinimalStorageDb,
  token: unknown,
  now: Date = new Date(),
  expectedProfile?: string,
): NewPiiErasureRunResult {
  const journal = loadNewPiiErasureJournal(dir);
  if (!journal) throw new NewPiiErasureRefusedError("no_request");
  if (typeof token !== "string" || token.length === 0) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  if (expectedProfile === undefined || journal.profile !== expectedProfile) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }

  const planValid =
    isExactNewPiiErasurePlan(journal.targets) &&
    journal.scope_hash === scopeHash(journal.targets);
  const manifestCoverage = planValid
    ? validateNewPiiErasureManifestCoverage(journal.targets)
    : { available: true, blockerCodes: [] };
  if (!manifestCoverage.available) {
    throw new NewPiiErasureRefusedError(
      `manifest_coverage_incomplete:${manifestCoverage.blockerCodes.join(",")}`,
    );
  }

  // This check precedes claim persistence and every SQLite/file mutation.
  const ownedArtifacts = preflightDirectoryDurability(dir);

  // Completed tokens are still bound, time-limited authorizations. A retry
  // rescans all targets; any later write is stale and is never deleted by the
  // old authorization.
  if (journal.state === "completed") {
    if (
      !planValid ||
      journal.nonce !== token ||
      journal.claimed_nonce !== token
    ) {
      throw new NewPiiErasureRefusedError("binding_mismatch");
    }
    if (isNewPiiErasureExpired(journal, now)) {
      throw new NewPiiErasureRefusedError("expired");
    }
    throwIfActiveLegacyErasureJournal(dir);
    const remaining = rescanApprovedTargets(db, dir);
    if (remaining.length > 0) {
      throw new NewPiiErasureRefusedError("stale_authorization");
    }
    return {
      state: "completed",
      receipt: {
        request_id: journal.request_id,
        completed_at: journal.completed_at ?? journal.expires_at,
        purged: [],
      },
    };
  }

  // Verify/consume the nonce unless a prior claim already consumed THIS token.
  if (journal.claimed_nonce === null) {
    const claim: NewPiiErasureClaim = {
      nonce: token,
      operation: NEW_PII_ERASURE_OPERATION,
      profile: journal.profile,
      targets: journal.targets,
      scope_hash: journal.scope_hash,
    };
    const verdict = verifyNewPiiErasureClaim(journal, claim, now);
    if (!verdict.ok) throw new NewPiiErasureRefusedError(verdict.reason);
    journal.claimed_nonce = token;
    saveNewPiiErasureJournal(dir, journal);
  } else if (journal.claimed_nonce !== token) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }

  // Fail closed on any plan that is not the exact approved Desktop matrix.
  if (!planValid) {
    markIncomplete(dir, journal);
    throw new NewPiiErasureRefusedError("plan_refused");
  }
  throwIfActiveLegacyErasureJournal(dir);

  try {
    // A repeated start is safe and intentionally deletes only the same exact
    // allowlist. The journal is the sole recovery state; no raw PII snapshot is
    // created or retained.
    eraseSqlitePii(db);
    removeOwnedPiiArtifacts(ownedArtifacts);
    const beforeRendererClear = [
      ...remainingSqlitePii(db, false),
      ...ownedPiiArtifactPaths(dir).map(
        (file) => `file:${path.relative(dir, file)}`,
      ),
    ];
    if (beforeRendererClear.length > 0) {
      throw new NewPiiErasureRefusedError("purge_unverified");
    }
    const pending = applyNewPiiErasureOutcome(
      journal,
      "erase_pending_renderer_clear",
    );
    saveNewPiiErasureJournal(dir, pending);
    return {
      state: "erase_pending_renderer_clear",
      request_id: pending.request_id,
      targets: pending.targets,
    };
  } catch (error) {
    markIncomplete(dir, journal);
    if (error instanceof NewPiiErasureRefusedError) throw error;
    throw new NewPiiErasureRefusedError("purge_unverified");
  }
}

export type NewPiiErasureResumeResult =
  | { state: "pending"; request_id: string; waitingRenderers: number }
  | { state: "blocked"; reason: string }
  | { state: "completed"; receipt: NewPiiErasureReceipt };

/**
 * Reacquire the durable lock for the one already-confirmed operation and rerun
 * only its current exact allowlist. The nonce remains main-owned; the renderer
 * receives it only in the clear request needed for its acknowledgement.
 */
export function resumeNewPiiErasure(
  dir: string,
  db: MinimalStorageDb,
  expectedProfile: string,
  now: Date = new Date(),
  reauthorizedAt?: Date,
): NewPiiErasureRunResult {
  const journal = loadNewPiiErasureJournal(dir);
  if (!journal) throw new NewPiiErasureRefusedError("no_request");
  if (!expectedProfile || journal.profile !== expectedProfile) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  if (journal.version !== NEW_PII_ERASURE_JOURNAL_VERSION) {
    throw new NewPiiErasureRefusedError("journal_version_unsupported");
  }
  if (journal.state === "completed") {
    throw new NewPiiErasureRefusedError("completed_not_resumable");
  }
  if (
    ![
      "pending",
      "incomplete",
      "erase_pending_renderer_clear",
      "erase_finalizing",
    ].includes(journal.state)
  ) {
    throw new NewPiiErasureRefusedError("journal_state_unsupported");
  }

  const currentTargets = newPiiErasureTargets();
  if (
    journal.operation !== NEW_PII_ERASURE_OPERATION ||
    !isExactNewPiiErasurePlan(journal.targets) ||
    !isExactNewPiiErasurePlan(currentTargets) ||
    scopeHash(journal.targets) !== scopeHash(currentTargets) ||
    journal.scope_hash !== scopeHash(currentTargets) ||
    journal.request_id.length === 0 ||
    journal.nonce.length === 0 ||
    (journal.claimed_nonce !== null && journal.claimed_nonce !== journal.nonce)
  ) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }

  const coverage = validateNewPiiErasureManifestCoverage(currentTargets);
  if (!coverage.available) {
    throw new NewPiiErasureRefusedError(
      `manifest_coverage_incomplete:${coverage.blockerCodes.join(",")}`,
    );
  }
  throwIfActiveLegacyErasureJournal(dir);
  preflightDirectoryDurability(dir);

  let confirmed = journal;
  if (Date.parse(journal.confirmed_at) > now.getTime()) {
    if (!reauthorizedAt || reauthorizedAt.getTime() > now.getTime()) {
      throw new NewPiiErasureRefusedError("confirmation_required");
    }
    confirmed = { ...journal, confirmed_at: reauthorizedAt.toISOString() };
  }

  // Persist a lock-bearing, claimed state and read it back before any target
  // deletion. A failed write/readback leaves the pre-existing lock untouched.
  const locked = applyNewPiiErasureOutcome(
    { ...confirmed, claimed_nonce: confirmed.nonce },
    "incomplete",
  );
  saveNewPiiErasureJournal(dir, locked);
  const persisted = loadNewPiiErasureJournal(dir);
  if (
    !persisted ||
    persisted.version !== NEW_PII_ERASURE_JOURNAL_VERSION ||
    persisted.profile !== expectedProfile ||
    persisted.request_id !== journal.request_id ||
    persisted.operation !== NEW_PII_ERASURE_OPERATION ||
    persisted.nonce !== journal.nonce ||
    persisted.claimed_nonce !== journal.nonce ||
    persisted.scope_hash !== scopeHash(currentTargets) ||
    !isExactNewPiiErasurePlan(persisted.targets) ||
    JSON.stringify(persisted) !== JSON.stringify(locked)
  ) {
    throw new NewPiiErasureRefusedError("journal_persistence_unverified");
  }

  return runNewPiiErasure(dir, db, journal.nonce, now, expectedProfile);
}

/**
 * Complete only after every live profile renderer has acknowledged its memory
 * reset. This is called only by the authenticated main-process IPC coordinator.
 */
export function finalizeNewPiiErasure(
  dir: string,
  db: MinimalStorageDb,
  token: unknown,
  expectedProfile: string,
  completedAt: Date = new Date(),
): NewPiiErasureReceipt {
  const journal = loadNewPiiErasureJournal(dir);
  if (
    !journal ||
    !expectedProfile ||
    journal.profile !== expectedProfile ||
    typeof token !== "string" ||
    journal.nonce !== token ||
    journal.claimed_nonce !== token ||
    journal.state !== "erase_pending_renderer_clear" ||
    !isExactNewPiiErasurePlan(journal.targets) ||
    journal.scope_hash !== scopeHash(journal.targets)
  ) {
    throw new NewPiiErasureRefusedError("binding_mismatch");
  }
  const manifestCoverage = validateNewPiiErasureManifestCoverage(
    journal.targets,
  );
  if (!manifestCoverage.available) {
    markIncomplete(dir, journal);
    throw new NewPiiErasureRefusedError(
      `manifest_coverage_incomplete:${manifestCoverage.blockerCodes.join(",")}`,
    );
  }
  throwIfActiveLegacyErasureJournal(dir);
  preflightDirectoryDurability(dir);

  let consentSnapshot: { value: string; updated_at: number } | null = null;
  let consentWasDeleted = false;
  let durableJournal = journal;
  try {
    // Scan the complete Desktop matrix after renderer acknowledgements. The
    // receipt may be the sole remaining target; it is intentionally retained
    // through this verification and removed only after the lock marker lands.
    const beforeReceiptRemoval = rescanApprovedTargets(db, dir);
    if (
      beforeReceiptRemoval.some((target) => target !== `storage:${CONSENT_KEY}`)
    ) {
      throw new NewPiiErasureRefusedError("purge_unverified");
    }
    const receiptRow = db
      .prepare("SELECT value, updated_at FROM storage WHERE key = ?")
      .get(CONSENT_KEY) as
      { value?: unknown; updated_at?: unknown } | undefined;
    if (receiptRow) {
      if (
        typeof receiptRow.value !== "string" ||
        !Number.isSafeInteger(receiptRow.updated_at)
      ) {
        throw new NewPiiErasureRefusedError("target_enumeration_failed");
      }
      consentSnapshot = {
        value: receiptRow.value,
        updated_at: receiptRow.updated_at as number,
      };
    }

    // Persist the recovery lock before the last target mutation. A crash here
    // leaves the consent receipt intact; a crash after its deletion still has
    // this durable marker and therefore cannot report success prematurely.
    durableJournal = applyNewPiiErasureOutcome(journal, "erase_finalizing");
    saveNewPiiErasureJournal(dir, durableJournal);
    verifyDurableFinalizingJournal(dir, durableJournal, expectedProfile, token);

    runInImmediateTransaction(db, () => {
      db.prepare("DELETE FROM storage WHERE key = ?").run(CONSENT_KEY);
      consentWasDeleted = true;
      if (rescanApprovedTargets(db, dir).length > 0) {
        throw new NewPiiErasureRefusedError("purge_unverified");
      }
    });
    if (rescanApprovedTargets(db, dir).length > 0) {
      throw new NewPiiErasureRefusedError("purge_unverified");
    }

    const completed = applyNewPiiErasureOutcome(
      durableJournal,
      "completed",
      completedAt.toISOString(),
    );
    saveNewPiiErasureJournal(dir, completed);
    return {
      request_id: completed.request_id,
      completed_at: completed.completed_at ?? completedAt.toISOString(),
      purged: journal.targets.map((target) => target.id),
    };
  } catch (error) {
    let receiptRestoreFailed = false;
    if (consentWasDeleted && consentSnapshot !== null) {
      try {
        db.prepare(
          "INSERT INTO storage (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        ).run(CONSENT_KEY, consentSnapshot.value, consentSnapshot.updated_at);
      } catch {
        receiptRestoreFailed = true;
      }
    }
    markIncomplete(dir, durableJournal);
    if (receiptRestoreFailed) {
      throw new NewPiiErasureRefusedError("receipt_restore_failed");
    }
    if (error instanceof NewPiiErasureRefusedError) throw error;
    throw new NewPiiErasureRefusedError("purge_unverified");
  }
}

function markIncomplete(dir: string, journal: NewPiiErasureJournal): void {
  const next = applyNewPiiErasureOutcome(journal, "incomplete");
  if (next !== journal) saveNewPiiErasureJournal(dir, next);
}

/**
 * True while a pending/incomplete new-PII erase must block new PII writes.
 * Fail-closed: an unreadable/corrupt journal cannot PROVE completion.
 */
export function newPiiErasureLocksPii(
  dir: string,
  expectedProfile?: string,
): boolean {
  try {
    const journal = loadNewPiiErasureJournal(dir);
    if (
      journal !== null &&
      ((expectedProfile !== undefined && journal.profile !== expectedProfile) ||
        newPiiErasureBlocksPiiWrites(journal) ||
        !validateNewPiiErasureManifestCoverage(journal.targets).available)
    ) {
      return true;
    }
    throwIfActiveLegacyErasureJournal(dir);
    return false;
  } catch {
    return true;
  }
}

export interface NewPiiErasureStatus {
  active: boolean;
  available: boolean;
  blockerCodes: string[];
  state?: string;
  targets: NewPiiErasureTarget[];
}

/** Metadata-only status for the privacy screen. Never a value. */
export function newPiiErasureStatus(
  dir: string,
  expectedProfile?: string,
): NewPiiErasureStatus {
  let journal: NewPiiErasureJournal | null;
  try {
    journal = loadNewPiiErasureJournal(dir);
  } catch {
    return {
      active: true,
      available: false,
      blockerCodes: ["journal_invalid"],
      state: "invalid",
      targets: [],
    };
  }
  try {
    throwIfActiveLegacyErasureJournal(dir);
    preflightDirectoryDurability(dir);
  } catch (error) {
    const reason =
      error instanceof NewPiiErasureRefusedError
        ? error.reason
        : "legacy_journal_recovery_required";
    return {
      active: journal !== null && journal.state !== "completed",
      available: false,
      blockerCodes: [reason],
      state: journal?.state ?? "recovery_required",
      targets: journal?.targets ?? newPiiErasureTargets(),
    };
  }
  if (!journal) {
    const coverage = validateNewPiiErasureManifestCoverage(
      newPiiErasureTargets(),
    );
    return {
      active: false,
      available: coverage.available,
      blockerCodes: coverage.blockerCodes,
      targets: newPiiErasureTargets(),
    };
  }
  if (!expectedProfile || journal.profile !== expectedProfile) {
    return {
      active: true,
      available: false,
      blockerCodes: ["binding_mismatch"],
      state: journal.state,
      targets: journal.targets,
    };
  }
  const planOk = isExactNewPiiErasurePlan(journal.targets);
  const coverage = validateNewPiiErasureManifestCoverage(journal.targets);
  const terminal = journal.state === "completed";
  return {
    active: !terminal || !coverage.available,
    available: planOk && coverage.available,
    blockerCodes: [
      ...new Set([
        ...(planOk ? [] : ["plan_refused"]),
        ...coverage.blockerCodes,
      ]),
    ].sort(),
    state: journal.state,
    targets: journal.targets,
  };
}

/* ------------------------------------------------------------------ */
/*  IPC registration (main process)                                    */
/* ------------------------------------------------------------------ */

/** The exact channels this operation owns. */
export const NEW_PII_ERASURE_CHANNELS = {
  authorize: "erasure:new-pii:authorize",
  claim: "erasure:new-pii:claim",
  start: "erasure:new-pii:start",
  ackRendererCleared: "erasure:new-pii:ack-renderer-cleared",
  resume: "erasure:new-pii:resume",
  status: "erasure:new-pii:status",
  rendererClearRequested: "erasure:new-pii:renderer-clear-requested",
} as const;

interface DatabaseHandle {
  $client: MinimalStorageDb;
}

type TrustedSenderAssertion = (event: IpcMainInvokeEvent) => void;
type ExplicitConfirmation = () => Promise<boolean>;

export interface NewPiiRendererClearRequest {
  requestId: string;
  token: string;
}

export interface NewPiiErasureRendererCoordinator {
  /** Current, live BrowserWindow webContents ids for this profile. */
  getRendererIds: () => number[];
  /** Main-process-only send to each selected, live webContents. */
  notifyRendererClear: (
    rendererIds: readonly number[],
    request: NewPiiRendererClearRequest,
  ) => void;
}

interface RendererClearBarrier {
  requestId: string;
  token: string;
  expected: Set<number>;
  acknowledged: Set<number>;
}

function normalizeRendererIds(ids: readonly number[]): Set<number> {
  return new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0));
}

function sameRendererSet(
  left: ReadonlySet<number>,
  right: ReadonlySet<number>,
): boolean {
  return left.size === right.size && [...left].every((id) => right.has(id));
}

function rendererPendingResult(
  requestId: string,
  waitingRenderers: number,
): {
  state: "erase_pending_renderer_clear";
  request_id: string;
  waitingRenderers: number;
} {
  return {
    state: "erase_pending_renderer_clear",
    request_id: requestId,
    waitingRenderers,
  };
}

function blockedResumeResult(error: unknown): NewPiiErasureResumeResult {
  const reason =
    error instanceof NewPiiErasureRefusedError
      ? error.reason
      : "recovery_unavailable";
  return { state: "blocked", reason };
}

/**
 * Register the exact new-namespace delete-all route.
 *
 * `profile` is a deterministic SHA-256 binding of canonical userData and app
 * identity, never the raw path. Renderer acknowledgements are bound to the
 * current journal, nonce, trusted sender and all live BrowserWindow webContents.
 */
export function registerNewPiiErasureHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  database: DatabaseHandle,
  assertTrustedSender: TrustedSenderAssertion,
  profileDir: string,
  profile: string,
  confirmExplicitErasure: ExplicitConfirmation,
  rendererCoordinator: NewPiiErasureRendererCoordinator = {
    getRendererIds: () => [],
    notifyRendererClear: () => undefined,
  },
): void {
  if (!/^[a-f0-9]{64}$/.test(profile)) {
    throw new NewPiiErasureRefusedError("profile_binding_unavailable");
  }
  let clearBarrier: RendererClearBarrier | null = null;

  ipcMain.handle(NEW_PII_ERASURE_CHANNELS.authorize, async (event) => {
    // Beta is Web-only: refuse before the sender check, the journal read and
    // any nonce minting. Per call, never cached.
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(NEW_PII_ERASURE_CHANNELS.authorize);
    }
    assertTrustedSender(event);
    preflightDirectoryDurability(profileDir);
    throwIfActiveLegacyErasureJournal(profileDir);
    if (!(await confirmExplicitErasure())) {
      throw new NewPiiErasureRefusedError("user_cancelled");
    }
    const confirmedAt = new Date();
    return requestNewPiiErasure(profileDir, profile, confirmedAt, confirmedAt);
  });

  ipcMain.handle(NEW_PII_ERASURE_CHANNELS.claim, (event, token: unknown) => {
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(NEW_PII_ERASURE_CHANNELS.claim);
    }
    assertTrustedSender(event);
    return claimNewPiiErasure(profileDir, token, new Date(), profile);
  });

  ipcMain.handle(NEW_PII_ERASURE_CHANNELS.start, (event, token: unknown) => {
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(NEW_PII_ERASURE_CHANNELS.start);
    }
    assertTrustedSender(event);
    const result = runNewPiiErasure(
      profileDir,
      database.$client,
      token,
      new Date(),
      profile,
    );
    if (result.state === "completed") return result;

    const expected = normalizeRendererIds(rendererCoordinator.getRendererIds());
    clearBarrier = {
      requestId: result.request_id,
      token: typeof token === "string" ? token : "",
      expected,
      acknowledged: new Set(),
    };
    try {
      rendererCoordinator.notifyRendererClear([...expected], {
        requestId: result.request_id,
        token: clearBarrier.token,
      });
    } catch {
      // A failed broadcast leaves the durable lock in place; retrying start
      // rebroadcasts to the current renderer set.
    }
    // The previous UI treated every resolved `start()` as success. Rejecting
    // here is fail-closed until it handles the reset event and final ack.
    throw new NewPiiErasureRefusedError("renderer_clear_required");
  });

  ipcMain.handle(NEW_PII_ERASURE_CHANNELS.resume, async (event) => {
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(NEW_PII_ERASURE_CHANNELS.resume);
    }
    assertTrustedSender(event);

    let result: NewPiiErasureRunResult;
    try {
      result = resumeNewPiiErasure(
        profileDir,
        database.$client,
        profile,
        new Date(),
      );
    } catch (error) {
      if (
        !(error instanceof NewPiiErasureRefusedError) ||
        error.reason !== "confirmation_required"
      ) {
        return blockedResumeResult(error);
      }
      try {
        if (!(await confirmExplicitErasure())) {
          return { state: "blocked" as const, reason: "user_cancelled" };
        }
        const confirmedAt = new Date();
        result = resumeNewPiiErasure(
          profileDir,
          database.$client,
          profile,
          confirmedAt,
          confirmedAt,
        );
      } catch (confirmationError) {
        return blockedResumeResult(confirmationError);
      }
    }

    if (result.state === "completed") {
      return { state: "completed" as const, receipt: result.receipt };
    }

    const journal = loadNewPiiErasureJournal(profileDir);
    if (
      !journal ||
      journal.profile !== profile ||
      journal.request_id !== result.request_id ||
      journal.nonce !== journal.claimed_nonce
    ) {
      return { state: "blocked" as const, reason: "binding_mismatch" };
    }
    const expected = normalizeRendererIds(rendererCoordinator.getRendererIds());
    clearBarrier = {
      requestId: journal.request_id,
      token: journal.nonce,
      expected,
      acknowledged: new Set(),
    };
    try {
      rendererCoordinator.notifyRendererClear([...expected], {
        requestId: journal.request_id,
        token: journal.nonce,
      });
    } catch {
      // Keep the lock and report pending; the explicit resume call may rebroadcast.
    }
    return {
      state: "pending" as const,
      request_id: journal.request_id,
      waitingRenderers: expected.size,
    };
  });

  ipcMain.handle(
    NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
    (event, input: unknown) => {
      if (isBetaElectronRuntime()) {
        throw betaElectronPiiRefusal(
          NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
        );
      }
      assertTrustedSender(event);
      const request = input as Partial<NewPiiRendererClearRequest> | null;
      const journal = loadNewPiiErasureJournal(profileDir);
      const barrier = clearBarrier;
      const senderId = event.sender.id;
      if (
        !journal ||
        !barrier ||
        !request ||
        request.requestId !== barrier.requestId ||
        request.token !== barrier.token ||
        journal.profile !== profile ||
        journal.request_id !== barrier.requestId ||
        journal.nonce !== barrier.token ||
        journal.claimed_nonce !== barrier.token ||
        journal.state !== "erase_pending_renderer_clear" ||
        !isExactNewPiiErasurePlan(journal.targets) ||
        journal.scope_hash !== scopeHash(journal.targets)
      ) {
        throw new NewPiiErasureRefusedError("renderer_ack_binding_mismatch");
      }

      const live = normalizeRendererIds(rendererCoordinator.getRendererIds());
      if (!live.has(senderId)) {
        throw new NewPiiErasureRefusedError("untrusted_renderer_ack");
      }
      if (!sameRendererSet(live, barrier.expected)) {
        // A window appeared or disappeared during the reset. Re-barrier every
        // remaining live renderer instead of treating a partial set as complete.
        barrier.expected = live;
        barrier.acknowledged.clear();
        try {
          rendererCoordinator.notifyRendererClear([...live], {
            requestId: barrier.requestId,
            token: barrier.token,
          });
        } catch {
          // Still pending; a later explicit retry re-broadcasts.
        }
        return rendererPendingResult(barrier.requestId, barrier.expected.size);
      }

      barrier.acknowledged.add(senderId);
      if (
        barrier.expected.size === 0 ||
        !sameRendererSet(barrier.expected, barrier.acknowledged)
      ) {
        return rendererPendingResult(
          barrier.requestId,
          barrier.expected.size - barrier.acknowledged.size,
        );
      }

      const receipt = finalizeNewPiiErasure(
        profileDir,
        database.$client,
        barrier.token,
        profile,
      );
      clearBarrier = null;
      return { state: "completed" as const, receipt };
    },
  );

  ipcMain.handle(NEW_PII_ERASURE_CHANNELS.status, (event) => {
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(NEW_PII_ERASURE_CHANNELS.status);
    }
    assertTrustedSender(event);
    return newPiiErasureStatus(profileDir, profile);
  });
}
