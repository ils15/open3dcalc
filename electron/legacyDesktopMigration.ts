/**
 * S2 Desktop — explicit migration of the v1.14 persisted PII stores.
 *
 * v1.14 persists the Zustand envelopes under the inherited localStorage keys;
 * Desktop mirrors those values in `storage`. The normalized SQL tables are not
 * read or written here. Source values are preserved and cleanup is out of scope.
 */

import type { IpcMain, IpcMainInvokeEvent } from "electron";
import { readStoredRow, writeStoredRow } from "./storageRows.js";
import type { MinimalStorageDb } from "./storageRows.js";
import { isBetaElectronRuntime } from "./betaRuntime.js";
import { newPiiErasureLocksPii } from "./newPiiErasure.js";
import { consentWithdrawalLocksPii } from "./consentWithdrawalGate.js";
import { PII_DOMAIN_TABLES } from "./piiDomainTables.js";
import {
  isValidCalculationResult as validCalculationResult,
  isValidHistorySnapshotForRecord as validHistorySnapshotForRecord,
} from "../src/shared/lib/historyValidation.js";
import {
  isValidCustomerSnapshot as validCustomerSnapshot,
  isValidCustomerName as validCustomerName,
  isValidNonNegativeFiniteAmount as validNonNegativeFiniteAmount,
  isValidOptionalTimestamp as validOptionalTimestamp,
  isValidQuoteItemName as validQuoteItemName,
} from "../src/shared/lib/piiMigrationValidation.js";
import { calculateMergedQuoteNextNumber } from "../src/shared/lib/quoteNumberLimits.js";

interface DatabaseHandle {
  $client: MinimalStorageDb;
}

type TrustedSenderAssertion = (event: IpcMainInvokeEvent) => void;

const LEGACY_KEYS = {
  customers: "open3dcalc_customers_v1",
  quotes: "open3dcalc_quotes_v1",
  history: "open3dcalc_history_v2",
} as const;

const PWLESS_KEYS = {
  customers: "open3dcalc_pwless_customers_v1",
  quotes: "open3dcalc_pwless_quotes_v1",
  history: "open3dcalc_pwless_history_v1",
} as const;

const FIELD_BY_TYPE = {
  customers: "customers",
  quotes: "quotes",
  history: "entries",
} as const;

const VERSION_BY_TYPE = {
  customers: 1,
  quotes: 1,
  history: 2,
} as const;

export type LegacyType = keyof typeof LEGACY_KEYS;

/** Read-time reasons that keep Apply from writing this batch. */
export type LegacyDesktopBlockReason =
  | "unmigrated_data_present"
  | "unmigrated_table_scan_failed"
  | "destination_corrupt"
  | "rejected_records"
  | "quote_number_overflow"
  | "deletion_lock_active"
  | "deletion_lock_unreadable"
  | "transactions_unavailable"
  | "immediate_transaction_unavailable";

export interface LegacyDesktopPreview {
  sources: Array<{
    type: LegacyType;
    /**
     * Potential candidates absent from destination and valid under Apply's
     * record, relation, and quote-number rules. Potential only when blocked.
     */
    candidateCount: number;
    /** Valid unique records with an ID already in the destination; excludes rejected rows. */
    duplicateCount: number;
    /** Backward-compatible alias; never includes duplicates or rejected rows. */
    records: number;
    /** Apply-equivalent row rejects: envelope/shape, source IDs, relations or quote numbers. */
    rejected: number;
    /** Whether this source envelope is malformed or unsupported. */
    corrupt: boolean;
    /** True when the destination could not be safely read and classified. */
    destinationCorrupt: boolean;
  }>;
  /** Sum of potential candidates; never treat as a write count when blocked. */
  total: number;
  /** True when candidates exist, not that Apply will write them; check `blocked`. */
  hasAny: boolean;
  /** Same data-row rejection count as `LegacyDesktopReport.rejected`. */
  rejected: number;
  /** Rejected-row counts using the same per-type accounting as Apply. */
  rejectedPerType: Record<LegacyType, number>;
  /** Nonempty PII tables are outside this migrator and block apply. */
  unmigratedTables: Array<{ table: string; records: number }>;
  /** Any known analysis/preflight condition that makes Apply refuse this batch. */
  blocked: boolean;
  /**
   * Stable non-sensitive refusal reasons. When blocked, UI must not announce
   * `candidateCount`/`total` as records that will be written. Empty means known
   * read-time checks pass; Apply still rechecks under its immediate transaction
   * and may refuse on a later lock/data change or a storage write failure.
   */
  blockReasons: LegacyDesktopBlockReason[];
}

export interface LegacyDesktopReport {
  imported: number;
  /** Every record not imported: duplicates plus rejected records. */
  skipped: number;
  /** Subset of skipped records rejected for invalid shape, version or relation. */
  rejected: number;
  perType: Record<LegacyType, number>;
  rejectedPerType: Record<LegacyType, number>;
}

type Row = Record<string, unknown>;

interface ParsedEnvelope {
  state: Row;
  records: unknown[];
  corrupt: boolean;
  rejected: number;
  present: boolean;
  nextNumber?: number;
  invalidNextNumber?: boolean;
}

export class LegacyDesktopMigrationRefusedError extends Error {
  readonly code = "legacy_desktop_migration_refused";
  readonly reason: string;

  constructor(reason: string) {
    super(`[legacyMigration] refused (${reason})`);
    this.name = "LegacyDesktopMigrationRefusedError";
    this.reason = reason;
  }
}

function isRecord(value: unknown): value is Row {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSafeTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isFiniteNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isPercentage(value: unknown): value is number {
  return isFiniteNonNegativeNumber(value) && value <= 100;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && typeof value === "number" && value > 0;
}

function isUsableNextQuoteNumber(value: unknown): value is number {
  return isPositiveSafeInteger(value) && value < Number.MAX_SAFE_INTEGER;
}

function validOptionalStrings(row: Row, fields: readonly string[]): boolean {
  return fields.every(
    (field) => row[field] === undefined || typeof row[field] === "string",
  );
}

const VALIDATORS: Record<LegacyType, (row: unknown) => row is Row> = {
  customers: (value): value is Row => {
    if (!isRecord(value)) return false;
    return (
      typeof value.id === "string" &&
      value.id.trim().length > 0 &&
      validCustomerName(value.name) &&
      isSafeTimestamp(value.createdAt) &&
      isSafeTimestamp(value.updatedAt) &&
      Number.isSafeInteger(value.quoteCount) &&
      typeof value.quoteCount === "number" &&
      value.quoteCount >= 0 &&
      validOptionalStrings(value, [
        "company",
        "email",
        "phone",
        "address",
        "notes",
      ])
    );
  },
  quotes: (value): value is Row => {
    if (!isRecord(value) || !Array.isArray(value.items)) return false;
    const validSnapshot =
      value.customerSnapshot === undefined ||
      validCustomerSnapshot(value.customerSnapshot);
    return (
      typeof value.id === "string" &&
      value.id.trim().length > 0 &&
      isPositiveSafeInteger(value.number) &&
      value.number < Number.MAX_SAFE_INTEGER &&
      typeof value.title === "string" &&
      value.title.trim().length > 0 &&
      (value.customerId === undefined ||
        (typeof value.customerId === "string" &&
          value.customerId.trim().length > 0)) &&
      validSnapshot &&
      value.items.every(
        (item) =>
          isRecord(item) &&
          typeof item.historyEntryId === "string" &&
          item.historyEntryId.trim().length > 0 &&
          validQuoteItemName(item.name) &&
          isFiniteNumber(item.quantity) &&
          item.quantity > 0 &&
          isFiniteNonNegativeNumber(item.unitPrice) &&
          isFiniteNonNegativeNumber(item.totalPrice) &&
          isPercentage(item.discountPercent),
      ) &&
      isPercentage(value.globalDiscountPercent) &&
      isFiniteNonNegativeNumber(value.subtotal) &&
      isFiniteNonNegativeNumber(value.discountAmount) &&
      isFiniteNonNegativeNumber(value.total) &&
      (value.status === "draft" ||
        value.status === "sent" ||
        value.status === "approved" ||
        value.status === "rejected") &&
      typeof value.validUntil === "string" &&
      typeof value.paymentTerms === "string" &&
      typeof value.deliveryEstimate === "string" &&
      validOptionalStrings(value, ["footerNote"]) &&
      isSafeTimestamp(value.createdAt) &&
      isSafeTimestamp(value.updatedAt) &&
      validOptionalTimestamp(value.exportedAt)
    );
  },
  history: (value): value is Row => {
    if (!isRecord(value)) return false;
    return (
      typeof value.id === "string" &&
      value.id.trim().length > 0 &&
      isSafeTimestamp(value.timestamp) &&
      (value.type === "fdm" || value.type === "resin") &&
      typeof value.name === "string" &&
      typeof value.summary === "string" &&
      validNonNegativeFiniteAmount(value.totalCost) &&
      validNonNegativeFiniteAmount(value.sellPrice) &&
      isFiniteNumber(value.profit) &&
      validCalculationResult(value.result) &&
      (value.snapshot === null ||
        validHistorySnapshotForRecord(value.snapshot, value.id, value.type))
    );
  },
};

function parseEnvelope(
  raw: string | null,
  type: LegacyType,
  destination = false,
): ParsedEnvelope {
  if (raw === null) {
    return {
      state: {},
      records: [],
      corrupt: false,
      rejected: 0,
      present: false,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      state: {},
      records: [],
      corrupt: true,
      rejected: 1,
      present: true,
    };
  }

  if (!isRecord(parsed) || !isRecord(parsed.state)) {
    return {
      state: {},
      records: [],
      corrupt: true,
      rejected: 1,
      present: true,
    };
  }

  const state = parsed.state;
  const rawRecords = state[FIELD_BY_TYPE[type]];
  if (!Array.isArray(rawRecords)) {
    return {
      state: {},
      records: [],
      corrupt: true,
      rejected: 1,
      present: true,
    };
  }
  if (parsed.version !== VERSION_BY_TYPE[type]) {
    return {
      state: {},
      records: [],
      corrupt: true,
      rejected: rawRecords.length || 1,
      present: true,
    };
  }

  const records = rawRecords as unknown[];
  const nextNumber = state.nextNumber;
  if (type === "quotes" && nextNumber !== undefined) {
    if (!isUsableNextQuoteNumber(nextNumber)) {
      if (destination) {
        return {
          state: {},
          records: [],
          corrupt: true,
          rejected: 0,
          present: true,
        };
      }
      return {
        state,
        records,
        corrupt: false,
        rejected: 0,
        present: true,
        invalidNextNumber: true,
      };
    }
    return {
      state,
      records,
      corrupt: false,
      rejected: 0,
      present: true,
      nextNumber,
    };
  }
  return {
    state,
    records,
    corrupt: false,
    rejected: 0,
    present: true,
  };
}

function readUnmigratedTableCounts(
  db: MinimalStorageDb,
): Array<{ table: string; records: number }> {
  const counts: Array<{ table: string; records: number }> = [];
  for (const table of PII_DOMAIN_TABLES) {
    try {
      const row = db
        .prepare(`SELECT COUNT(*) AS records FROM ${table}`)
        .get() as { records: number } | undefined;
      if (!row || !Number.isSafeInteger(row.records) || row.records < 0) {
        throw new Error("invalid row count");
      }
      if (row.records > 0) counts.push({ table, records: row.records });
    } catch (error) {
      if (error instanceof Error && /no such table/i.test(error.message)) {
        continue;
      }
      throw new LegacyDesktopMigrationRefusedError(
        "unmigrated_table_scan_failed",
      );
    }
  }
  return counts;
}

type EnvelopesByType = Record<LegacyType, ParsedEnvelope>;

interface LegacyDesktopAnalysisInput {
  sources: EnvelopesByType;
  destinations: EnvelopesByType;
  unmigratedTables: Array<{ table: string; records: number }>;
  preflightBlockReasons?: LegacyDesktopBlockReason[];
}

interface AnalyzedSource {
  candidateCount: number;
  duplicateCount: number;
  rejected: number;
  corrupt: boolean;
  destinationCorrupt: boolean;
}

interface LegacyDesktopAnalysis {
  sources: Record<LegacyType, AnalyzedSource>;
  sourceEnvelopes: EnvelopesByType;
  destinations: EnvelopesByType;
  freshByType: Record<LegacyType, Row[]>;
  report: LegacyDesktopReport;
  blockReasons: LegacyDesktopBlockReason[];
  nextQuoteNumber: number;
  invalidSourceQuoteCounter: boolean;
  quoteNumberOverflow: boolean;
}

function prepareImmediateTransaction<T>(
  db: MinimalStorageDb,
  work: () => T,
): () => T {
  const transactional = db as MinimalStorageDb & {
    transaction?: (callback: () => T) => (() => T) & { immediate?: () => T };
  };
  if (typeof transactional.transaction !== "function") {
    throw new LegacyDesktopMigrationRefusedError("transactions_unavailable");
  }
  const transaction = transactional.transaction.call(db, work);
  if (typeof transaction.immediate !== "function") {
    throw new LegacyDesktopMigrationRefusedError(
      "immediate_transaction_unavailable",
    );
  }
  return () => transaction.immediate!();
}

function immediateTransactionBlockReason(
  db: MinimalStorageDb,
): LegacyDesktopBlockReason | undefined {
  try {
    prepareImmediateTransaction(db, () => undefined);
    return undefined;
  } catch (error) {
    if (
      error instanceof LegacyDesktopMigrationRefusedError &&
      (error.reason === "transactions_unavailable" ||
        error.reason === "immediate_transaction_unavailable")
    ) {
      return error.reason;
    }
    return "transactions_unavailable";
  }
}

function destinationIsCorrupt(
  type: LegacyType,
  parsed: ParsedEnvelope,
): boolean {
  if (parsed.corrupt) {
    return true;
  }

  const ids = new Set<string>();
  for (const row of parsed.records) {
    if (!VALIDATORS[type](row) || ids.has(row.id as string)) {
      return true;
    }
    ids.add(row.id as string);
  }
  return false;
}

function analyzeSourceRecords(
  type: LegacyType,
  source: ParsedEnvelope,
): { records: Row[]; rejected: number } {
  let rejected = source.rejected;
  if (source.corrupt) return { records: [], rejected };

  const seen = new Set<string>();
  const records: Row[] = [];
  for (const candidate of source.records) {
    if (!VALIDATORS[type](candidate)) {
      rejected += 1;
      continue;
    }
    if (seen.has(candidate.id as string)) {
      rejected += 1;
      continue;
    }
    seen.add(candidate.id as string);
    records.push(candidate);
  }
  return { records, rejected };
}

function createReport(): LegacyDesktopReport {
  return {
    imported: 0,
    skipped: 0,
    rejected: 0,
    perType: { customers: 0, quotes: 0, history: 0 },
    rejectedPerType: { customers: 0, quotes: 0, history: 0 },
  };
}

function readEnvelopes(db: MinimalStorageDb): {
  sources: EnvelopesByType;
  destinations: EnvelopesByType;
} {
  const sources = {} as EnvelopesByType;
  const destinations = {} as EnvelopesByType;
  for (const type of Object.keys(LEGACY_KEYS) as LegacyType[]) {
    sources[type] = parseEnvelope(readStoredRow(db, LEGACY_KEYS[type]), type);
    destinations[type] = parseEnvelope(
      readStoredRow(db, PWLESS_KEYS[type]),
      type,
      true,
    );
  }
  return { sources, destinations };
}

/** Pure classification shared by the read-only preview and transactional Apply. */
function analyzeLegacyDesktopMigration(
  input: LegacyDesktopAnalysisInput,
): LegacyDesktopAnalysis {
  const report = createReport();
  const sourceAnalyses = {} as Record<LegacyType, AnalyzedSource>;
  const destinationCorrupt = {} as Record<LegacyType, boolean>;
  const uniqueRecords = {} as Record<LegacyType, Row[]>;
  const rejectionCounts = {} as Record<LegacyType, number>;
  const duplicateCounts: Record<LegacyType, number> = {
    customers: 0,
    quotes: 0,
    history: 0,
  };

  for (const type of Object.keys(LEGACY_KEYS) as LegacyType[]) {
    destinationCorrupt[type] = destinationIsCorrupt(
      type,
      input.destinations[type],
    );
    const source = analyzeSourceRecords(type, input.sources[type]);
    uniqueRecords[type] = source.records;
    rejectionCounts[type] = source.rejected;
  }

  const freshByType: Record<LegacyType, Row[]> = {
    customers: [],
    quotes: [],
    history: [],
  };

  for (const type of ["customers", "history"] as const) {
    if (destinationCorrupt[type]) continue;
    const existingIds = new Set(
      input.destinations[type].records.map((row) => (row as Row).id as string),
    );
    for (const incoming of uniqueRecords[type]) {
      if (existingIds.has(incoming.id as string)) {
        duplicateCounts[type] += 1;
      } else {
        existingIds.add(incoming.id as string);
        freshByType[type].push(incoming);
      }
    }
  }

  if (!destinationCorrupt.quotes) {
    const existingQuoteIds = new Set(
      input.destinations.quotes.records.map((row) => (row as Row).id as string),
    );
    const currentQuoteNumbers = new Set(
      input.destinations.quotes.records.map(
        (row) => (row as Row).number as number,
      ),
    );
    const seenSourceQuoteNumbers = new Set<number>();
    for (const incoming of uniqueRecords.quotes) {
      if (existingQuoteIds.has(incoming.id as string)) {
        duplicateCounts.quotes += 1;
        continue;
      }
      if (
        currentQuoteNumbers.has(incoming.number as number) ||
        seenSourceQuoteNumbers.has(incoming.number as number)
      ) {
        rejectionCounts.quotes += 1;
        continue;
      }
      seenSourceQuoteNumbers.add(incoming.number as number);
      freshByType.quotes.push(incoming);
    }
  }

  for (const type of Object.keys(LEGACY_KEYS) as LegacyType[]) {
    const duplicateCount = duplicateCounts[type];
    const candidateRecords = freshByType[type];
    const rejected = rejectionCounts[type];
    sourceAnalyses[type] = {
      candidateCount: candidateRecords.length,
      duplicateCount,
      rejected,
      corrupt: input.sources[type].corrupt,
      destinationCorrupt: destinationCorrupt[type],
    };
    report.perType[type] = candidateRecords.length;
    report.rejectedPerType[type] = rejected;
    report.imported += candidateRecords.length;
    report.rejected += rejected;
    report.skipped += duplicateCount + rejected;
  }

  const targetQuoteRecords = destinationCorrupt.quotes
    ? []
    : (input.destinations.quotes.records as Row[]);
  const currentNextNumber = input.destinations.quotes.nextNumber ?? 1;
  const sourceQuoteEnvelope = input.sources.quotes;
  const sourceNextNumber = sourceQuoteEnvelope.corrupt
    ? 1
    : (sourceQuoteEnvelope.nextNumber ?? 1);
  const sourceQuoteRecords = sourceQuoteEnvelope.corrupt
    ? []
    : uniqueRecords.quotes;
  const nextQuoteNumber = calculateMergedQuoteNextNumber(
    targetQuoteRecords.map((row) => ({
      id: row.id as string,
      number: row.number as number,
    })),
    sourceQuoteRecords.map((row) => ({
      id: row.id as string,
      number: row.number as number,
    })),
    [currentNextNumber, sourceNextNumber],
  );
  const quoteNumberOverflow =
    sourceQuoteEnvelope.invalidNextNumber === true ||
    !isUsableNextQuoteNumber(nextQuoteNumber);

  const blockReasons = [...(input.preflightBlockReasons ?? [])];
  const addBlockReason = (reason: LegacyDesktopBlockReason) => {
    if (!blockReasons.includes(reason)) blockReasons.push(reason);
  };
  if (input.unmigratedTables.length > 0) {
    addBlockReason("unmigrated_data_present");
  }
  if (Object.values(destinationCorrupt).some(Boolean)) {
    addBlockReason("destination_corrupt");
  }
  if (quoteNumberOverflow) addBlockReason("quote_number_overflow");
  if (report.rejected > 0) addBlockReason("rejected_records");

  return {
    sources: sourceAnalyses,
    sourceEnvelopes: input.sources,
    destinations: input.destinations,
    freshByType,
    report,
    blockReasons,
    nextQuoteNumber,
    invalidSourceQuoteCounter: input.sources.quotes.invalidNextNumber === true,
    quoteNumberOverflow,
  };
}

/** Read-only preview. Candidate counts remain potential when `blocked` is true. */
export function detectLegacyDesktopData(
  db: MinimalStorageDb,
  profileDir?: string,
  profile?: string,
): LegacyDesktopPreview {
  if (profileDir !== undefined) {
    try {
      assertNoPiiDeletionLock(profileDir, db, profile);
    } catch (error) {
      if (!(error instanceof LegacyDesktopMigrationRefusedError)) throw error;
      if (
        error.reason === "deletion_lock_active" ||
        error.reason === "deletion_lock_unreadable"
      ) {
        const sources = (Object.keys(LEGACY_KEYS) as LegacyType[]).map(
          (type) => ({
            type,
            candidateCount: 0,
            duplicateCount: 0,
            records: 0,
            rejected: 0,
            corrupt: false,
            destinationCorrupt: false,
          }),
        );
        return {
          sources,
          total: 0,
          hasAny: false,
          rejected: 0,
          rejectedPerType: { customers: 0, quotes: 0, history: 0 },
          unmigratedTables: [],
          blocked: true,
          blockReasons: [error.reason],
        };
      }
      throw error;
    }
  }
  const preflightBlockReasons: LegacyDesktopBlockReason[] = [];
  const transactionBlockReason = immediateTransactionBlockReason(db);
  if (transactionBlockReason) {
    preflightBlockReasons.push(transactionBlockReason);
  }
  let unmigratedTables: Array<{ table: string; records: number }> = [];
  try {
    unmigratedTables = readUnmigratedTableCounts(db);
  } catch (error) {
    if (!(error instanceof LegacyDesktopMigrationRefusedError)) throw error;
    preflightBlockReasons.push("unmigrated_table_scan_failed");
  }

  const envelopes = readEnvelopes(db);
  const analysis = analyzeLegacyDesktopMigration({
    ...envelopes,
    unmigratedTables,
    preflightBlockReasons,
  });
  const sources = (Object.keys(LEGACY_KEYS) as LegacyType[]).map((type) => ({
    type,
    candidateCount: analysis.sources[type].candidateCount,
    duplicateCount: analysis.sources[type].duplicateCount,
    records: analysis.sources[type].candidateCount,
    rejected: analysis.sources[type].rejected,
    corrupt: analysis.sources[type].corrupt,
    destinationCorrupt: analysis.sources[type].destinationCorrupt,
  }));

  return {
    sources,
    total: analysis.report.imported,
    hasAny: analysis.report.imported > 0,
    rejected: analysis.report.rejected,
    rejectedPerType: analysis.report.rejectedPerType,
    unmigratedTables,
    blocked: analysis.blockReasons.length > 0,
    blockReasons: analysis.blockReasons,
  };
}

function runInImmediateTransaction<T>(db: MinimalStorageDb, work: () => T): T {
  return prepareImmediateTransaction(db, work)();
}

/**
 * Apply all three storage-row writes atomically. Any rejected source row
 * aborts the operation before writes, with per-type counts in the refusal;
 * malformed/unsupported destinations also abort before any write.
 */
export function applyLegacyDesktopMigration(
  db: MinimalStorageDb,
  profileDir: string,
  profile?: string,
): LegacyDesktopReport {
  assertNoPiiDeletionLock(profileDir, db, profile);
  return runInImmediateTransaction(db, () => {
    const unmigratedTables = readUnmigratedTableCounts(db);
    if (unmigratedTables.length > 0) {
      const counts = unmigratedTables
        .map(({ table, records }) => `${table}=${records}`)
        .join(",");
      throw new LegacyDesktopMigrationRefusedError(
        `unmigrated_data_present:${counts}`,
      );
    }

    const analysis = analyzeLegacyDesktopMigration({
      ...readEnvelopes(db),
      unmigratedTables,
    });

    if (
      Object.values(analysis.sources).some(
        (source) => source.destinationCorrupt,
      )
    ) {
      throw new LegacyDesktopMigrationRefusedError("destination_corrupt");
    }
    if (analysis.invalidSourceQuoteCounter) {
      throw new LegacyDesktopMigrationRefusedError("quote_number_overflow");
    }

    if (analysis.report.rejected > 0) {
      throw new LegacyDesktopMigrationRefusedError(
        `rejected_records:customers=${analysis.report.rejectedPerType.customers},quotes=${analysis.report.rejectedPerType.quotes},history=${analysis.report.rejectedPerType.history}`,
      );
    }

    if (analysis.quoteNumberOverflow) {
      throw new LegacyDesktopMigrationRefusedError("quote_number_overflow");
    }

    const destinations = analysis.destinations;
    const sources = analysis.sourceEnvelopes;
    const freshByType = analysis.freshByType;
    const currentNextNumber = destinations.quotes.nextNumber ?? 1;
    const shouldWrite: Record<LegacyType, boolean> = {
      customers: freshByType.customers.length > 0,
      quotes:
        freshByType.quotes.length > 0 ||
        (destinations.quotes.present &&
          destinations.quotes.nextNumber !== analysis.nextQuoteNumber) ||
        (sources.quotes.present &&
          analysis.nextQuoteNumber > currentNextNumber),
      history: freshByType.history.length > 0,
    };

    for (const type of Object.keys(LEGACY_KEYS) as LegacyType[]) {
      if (!shouldWrite[type]) continue;
      const currentState = destinations[type].state;
      const merged = [...destinations[type].records, ...freshByType[type]];
      const state: Row = { ...currentState, [FIELD_BY_TYPE[type]]: merged };
      if (type === "quotes") state.nextNumber = analysis.nextQuoteNumber;
      const envelope: Row = {
        state,
        version: VERSION_BY_TYPE[type],
      };
      writeStoredRow(db, PWLESS_KEYS[type], JSON.stringify(envelope));
    }

    return analysis.report;
  });
}

function assertNoPiiDeletionLock(
  profileDir: string,
  db?: MinimalStorageDb,
  profile?: string,
): void {
  try {
    if (
      newPiiErasureLocksPii(profileDir, profile) ||
      (db !== undefined &&
        profile !== undefined &&
        consentWithdrawalLocksPii(db, profileDir, profile))
    ) {
      throw new LegacyDesktopMigrationRefusedError("deletion_lock_active");
    }
  } catch (error) {
    if (error instanceof LegacyDesktopMigrationRefusedError) throw error;
    throw new LegacyDesktopMigrationRefusedError("deletion_lock_unreadable");
  }
}

/** IPC channel names for the explicit v1.14 desktop migration. */
export const LEGACY_MIGRATION_CHANNELS = {
  detect: "pii:legacy:detect",
  apply: "pii:legacy:apply",
} as const;

/** Register routes; migration refuses while current PII deletion locks are active. */
export function registerLegacyDesktopMigrationHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  database: DatabaseHandle,
  assertTrustedSender: TrustedSenderAssertion,
  profileDir: string,
  profile?: string,
): void {
  if (isBetaElectronRuntime()) return;

  ipcMain.handle(
    LEGACY_MIGRATION_CHANNELS.detect,
    (event): LegacyDesktopPreview => {
      assertTrustedSender(event);
      return detectLegacyDesktopData(database.$client, profileDir, profile);
    },
  );

  ipcMain.handle(
    LEGACY_MIGRATION_CHANNELS.apply,
    (event): LegacyDesktopReport => {
      assertTrustedSender(event);
      return applyLegacyDesktopMigration(database.$client, profileDir, profile);
    },
  );
}
