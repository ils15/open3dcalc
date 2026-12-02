import type { StorageValue } from "zustand/middleware";
import { isWithdrawalPending } from "./localDataLifecycle";
import {
  isValidCalculationResult,
  isValidHistorySnapshotForRecord,
} from "./historyValidation";
import {
  calculateMergedQuoteNextNumber,
  isPersistableQuoteNextNumber,
} from "./quoteNumberLimits";
import {
  isValidCustomerSnapshot,
  isValidCustomerName,
  isValidOptionalTimestamp,
  isValidQuoteItemName,
  isValidNonNegativeFiniteAmount,
} from "./piiMigrationValidation";

export type WebPiiStore = "customers" | "quotes" | "history";
export type WebPiiFailurePhase = WebPiiStore | "snapshot" | "marker";
export type WebPiiImportReason =
  | "invalid_source"
  | "destination_corrupt"
  | "deletion_lock_active"
  | "deletion_lock_unreadable"
  | "quote_number_overflow"
  | "source_changed"
  | "transaction_aborted"
  | "quota_exceeded";
export type WebPiiRejectionCategory =
  | "corrupt_envelope"
  | "invalid_record"
  | "duplicate_source_id"
  | "invalid_relation"
  | "duplicate_quote_number";

export interface WebPiiSourceReport {
  readonly type: WebPiiStore;
  readonly storageKey: string;
  /** New, valid records that would be written if the full batch is accepted. */
  readonly records: number;
  /** Valid source records whose identifiers already exist in this destination. */
  readonly duplicates: number;
  readonly rejected: number;
  readonly corrupt: boolean;
}

export interface WebPiiImportPreview {
  readonly sources: WebPiiSourceReport[];
  /** New records only; does not include destination duplicates or rejected rows. */
  readonly total: number;
  readonly duplicates: number;
  readonly rejected: number;
  /** True only when at least one new record is a candidate for import. */
  readonly hasAny: boolean;
  readonly blockedReason?: WebPiiImportReason;
  readonly categories: Partial<Record<WebPiiRejectionCategory, number>>;
}

export interface WebPiiImportOutcome extends WebPiiImportPreview {
  readonly outcome: "committed" | "noop" | "aborted";
  readonly reason?: WebPiiImportReason;
  readonly imported: number;
  readonly duplicates: number;
  readonly perType: Record<WebPiiStore, number>;
  readonly rejectedPerType: Record<WebPiiStore, number>;
  readonly nothingWritten: boolean;
}

export interface WebPiiLegacyReader {
  (key: string): string | null;
}

export interface WebPiiDatabaseOptions {
  readonly databaseName?: string;
  readonly indexedDBFactory?: IDBFactory;
  readonly beforeWrite?: (phase: WebPiiFailurePhase) => void;
}

export type WebPiiPersistedSnapshot = Record<
  WebPiiStore,
  StorageValue<Record<string, unknown>>
>;

export class WebPiiDatabaseError extends Error {
  constructor(readonly code: string) {
    super(`[webPiiDatabase] ${code}`);
    this.name = "WebPiiDatabaseError";
  }
}

interface StoreSchema {
  readonly field: "customers" | "quotes" | "entries";
  readonly key: string;
  readonly legacyVersion: number;
  readonly betaKey: string;
  readonly betaVersion: number;
}

const STORE_SCHEMA: Record<WebPiiStore, StoreSchema> = {
  customers: {
    field: "customers",
    key: "open3dcalc_customers_v1",
    legacyVersion: 1,
    betaKey: "open3dcalc_beta_test_customers_v1",
    betaVersion: 1,
  },
  quotes: {
    field: "quotes",
    key: "open3dcalc_quotes_v1",
    legacyVersion: 1,
    betaKey: "open3dcalc_beta_test_quotes_v1",
    betaVersion: 1,
  },
  history: {
    field: "entries",
    key: "open3dcalc_history_v2",
    legacyVersion: 2,
    betaKey: "open3dcalc_beta_test_history_v1",
    betaVersion: 1,
  },
};

const STORES = [
  "customers",
  "quotes",
  "history",
  "metadata",
  "snapshots",
] as const;
const DATA_STORES = ["customers", "quotes", "history"] as const;
const DB_VERSION = 1;
const SCHEMA_MARKER = "web-pii-schema";
const LEGACY_MARKER = "legacy-localstorage-migration";
const LEGACY_MARKER_VERSION = 2;
const BETA_MARKER = "beta-import-v1";
const DELETION_LOCK = "pii-deletion-lock";
const ERASURE_LOCK = "web-pii-erasure-lock";
const LEGACY_SOURCE_KEYS = [
  STORE_SCHEMA.customers.key,
  STORE_SCHEMA.quotes.key,
  STORE_SCHEMA.history.key,
] as const;

type DataRow = Record<string, unknown> & { id: string };
type MetadataRow = Record<string, unknown> & { key: string };
type SnapshotRow = {
  key: string;
  version: 1;
  raw: string | null;
  integrity: string;
};

interface DatabaseSnapshot {
  readonly rows: Record<WebPiiStore, DataRow[]>;
  readonly metadata: Map<string, MetadataRow>;
  readonly snapshots: Map<string, SnapshotRow>;
}

interface ParsedSource {
  readonly rows: unknown[];
  readonly state: Record<string, unknown>;
  readonly raw: string | null;
}

interface StoreState {
  readonly rows: DataRow[];
  readonly preferences: Record<string, unknown>;
  readonly nextNumber?: number;
}

interface BatchAnalysis {
  readonly preview: WebPiiImportPreview;
  readonly validRows: Record<WebPiiStore, DataRow[]>;
  readonly duplicatesPerType: Record<WebPiiStore, number>;
  readonly nextNumber: number;
}

interface WebPiiCommitSummary {
  readonly preview: WebPiiImportPreview;
  readonly imported: number;
  readonly duplicates: number;
  readonly perType: Record<WebPiiStore, number>;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function snapshotIntegrity(
  key: string,
  raw: string | null,
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new WebPiiDatabaseError("snapshot_integrity_unavailable");
  const context = `open3dcalc-web-pii-snapshot:v1:${key.length}:${key}:`;
  const content =
    raw === null ? `${context}null` : `${context}string:${raw.length}:${raw}`;
  const digest = await subtle.digest(
    "SHA-256",
    new TextEncoder().encode(content),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `sha256:${hex}`;
}

async function snapshotIntegrityByType(
  rawByType: Record<WebPiiStore, string | null>,
  beta = false,
): Promise<Record<WebPiiStore, string>> {
  const [customers, quotes, history] = await Promise.all(
    DATA_STORES.map((type) =>
      snapshotIntegrity(
        beta ? STORE_SCHEMA[type].betaKey : STORE_SCHEMA[type].key,
        rawByType[type],
      ),
    ),
  );
  return { customers, quotes, history };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function finiteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function safeTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validCustomer(value: unknown): value is DataRow {
  if (!isObject(value)) return false;
  const optionalStrings = ["company", "email", "phone", "address", "notes"];
  return (
    isNonEmptyString(value.id) &&
    isValidCustomerName(value.name) &&
    safeTimestamp(value.createdAt) &&
    safeTimestamp(value.updatedAt) &&
    typeof value.quoteCount === "number" &&
    Number.isSafeInteger(value.quoteCount) &&
    value.quoteCount >= 0 &&
    optionalStrings.every(
      (field) => value[field] === undefined || typeof value[field] === "string",
    )
  );
}

function validQuoteItem(value: unknown): boolean {
  if (!isObject(value)) return false;
  return (
    isNonEmptyString(value.historyEntryId) &&
    isValidQuoteItemName(value.name) &&
    finiteNonNegative(value.quantity) &&
    value.quantity > 0 &&
    finiteNonNegative(value.unitPrice) &&
    finiteNonNegative(value.totalPrice) &&
    finiteNonNegative(value.discountPercent) &&
    value.discountPercent <= 100
  );
}

function validQuote(value: unknown): value is DataRow {
  if (!isObject(value)) return false;
  const customerSnapshot = value.customerSnapshot;
  const snapshotValid =
    customerSnapshot === undefined || isValidCustomerSnapshot(customerSnapshot);
  return (
    isNonEmptyString(value.id) &&
    Number.isSafeInteger(value.number) &&
    typeof value.number === "number" &&
    value.number > 0 &&
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    (value.customerId === undefined || isNonEmptyString(value.customerId)) &&
    snapshotValid &&
    Array.isArray(value.items) &&
    value.items.every(validQuoteItem) &&
    finiteNonNegative(value.globalDiscountPercent) &&
    value.globalDiscountPercent <= 100 &&
    finiteNonNegative(value.subtotal) &&
    finiteNonNegative(value.discountAmount) &&
    finiteNonNegative(value.total) &&
    ["draft", "sent", "approved", "rejected"].includes(String(value.status)) &&
    typeof value.validUntil === "string" &&
    typeof value.paymentTerms === "string" &&
    typeof value.deliveryEstimate === "string" &&
    (value.footerNote === undefined || typeof value.footerNote === "string") &&
    safeTimestamp(value.createdAt) &&
    safeTimestamp(value.updatedAt) &&
    isValidOptionalTimestamp(value.exportedAt)
  );
}

function validHistory(value: unknown): value is DataRow {
  if (!isObject(value)) return false;
  return (
    isNonEmptyString(value.id) &&
    safeTimestamp(value.timestamp) &&
    (value.type === "fdm" || value.type === "resin") &&
    typeof value.name === "string" &&
    typeof value.summary === "string" &&
    isValidNonNegativeFiniteAmount(value.totalCost) &&
    isValidNonNegativeFiniteAmount(value.sellPrice) &&
    typeof value.profit === "number" &&
    Number.isFinite(value.profit) &&
    isValidCalculationResult(value.result) &&
    (value.snapshot === undefined ||
      value.snapshot === null ||
      isValidHistorySnapshotForRecord(value.snapshot, value.id, value.type))
  );
}

const VALIDATORS: Record<WebPiiStore, (value: unknown) => value is DataRow> = {
  customers: validCustomer,
  quotes: validQuote,
  history: validHistory,
};

function storeVersion(type: WebPiiStore): number {
  return type === "history" ? 2 : 1;
}

function emptyRows(): Record<WebPiiStore, DataRow[]> {
  return { customers: [], quotes: [], history: [] };
}

function safePreferences(
  state: Record<string, unknown>,
  field: string,
): Record<string, unknown> {
  const copy = { ...state };
  delete copy[field];
  const encoded = JSON.stringify(copy);
  if (encoded === undefined) throw new WebPiiDatabaseError("invalid_state");
  const parsed: unknown = JSON.parse(encoded);
  if (!isObject(parsed)) throw new WebPiiDatabaseError("invalid_state");
  return parsed;
}

function parseSource(
  raw: string | null,
  type: WebPiiStore,
  beta: boolean,
): ParsedSource {
  if (raw === null) return { rows: [], state: {}, raw };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new WebPiiDatabaseError("legacy_corrupt");
  }
  const schema = STORE_SCHEMA[type];
  if (Array.isArray(parsed)) return { rows: parsed, state: {}, raw };
  if (
    !isObject(parsed) ||
    !isObject(parsed.state) ||
    !Array.isArray(parsed.state[schema.field])
  ) {
    throw new WebPiiDatabaseError("legacy_corrupt");
  }
  const expectedVersion = beta ? schema.betaVersion : schema.legacyVersion;
  if (parsed.version !== expectedVersion)
    throw new WebPiiDatabaseError("legacy_corrupt");
  return {
    rows: parsed.state[schema.field] as unknown[],
    state: parsed.state,
    raw,
  };
}

function validateRows(type: WebPiiStore, rows: readonly unknown[]): DataRow[] {
  const ids = new Set<string>();
  const valid: DataRow[] = [];
  for (const row of rows) {
    if (!VALIDATORS[type](row) || ids.has(row.id)) {
      throw new WebPiiDatabaseError("destination_corrupt");
    }
    ids.add(row.id);
    valid.push(row);
  }
  return valid;
}

function nextQuoteNumber(
  rows: readonly DataRow[],
  candidates: readonly number[],
): number {
  const largestNumber = rows.reduce(
    (largest, row) => Math.max(largest, row.number as number),
    0,
  );
  const candidate = candidates.reduce(
    (largest, current) => Math.max(largest, current),
    1,
  );
  const result = Math.max(largestNumber + 1, candidate);
  if (!isPersistableQuoteNextNumber(result)) {
    throw new WebPiiDatabaseError("quote_number_overflow");
  }
  return result;
}

function metadataState(
  snapshot: DatabaseSnapshot,
  type: WebPiiStore,
): StoreState {
  const record = snapshot.metadata.get(`state:${type}`);
  if (
    !record ||
    record.version !== storeVersion(type) ||
    !isObject(record.preferences)
  ) {
    throw new WebPiiDatabaseError("destination_corrupt");
  }
  const preferences = record.preferences;
  if (type !== "quotes") {
    return { rows: snapshot.rows[type], preferences };
  }
  const stored = record?.nextNumber;
  if (!isPersistableQuoteNextNumber(stored)) {
    throw new WebPiiDatabaseError("destination_corrupt");
  }
  const recounted = nextQuoteNumber(snapshot.rows.quotes, [stored]);
  return { rows: snapshot.rows.quotes, preferences, nextNumber: recounted };
}

function validateLegacySnapshotSet(snapshot: DatabaseSnapshot): void {
  const marker = snapshot.metadata.get(LEGACY_MARKER);
  const declaredKeys = marker?.sourceKeys;
  if (
    !marker ||
    marker.version !== LEGACY_MARKER_VERSION ||
    marker.complete !== true ||
    !Array.isArray(declaredKeys) ||
    declaredKeys.length !== LEGACY_SOURCE_KEYS.length
  ) {
    throw new WebPiiDatabaseError("destination_corrupt");
  }
  const sourceKeys: readonly unknown[] = declaredKeys;
  if (!LEGACY_SOURCE_KEYS.every((key, index) => sourceKeys[index] === key)) {
    throw new WebPiiDatabaseError("destination_corrupt");
  }
  for (const key of LEGACY_SOURCE_KEYS) {
    const row = snapshot.snapshots.get(key);
    if (
      !row ||
      row.key !== key ||
      row.version !== 1 ||
      (row.raw !== null && typeof row.raw !== "string") ||
      typeof row.integrity !== "string" ||
      !/^sha256:[0-9a-f]{64}$/.test(row.integrity)
    ) {
      throw new WebPiiDatabaseError("destination_corrupt");
    }
  }
}

function validateSnapshotRows(snapshot: DatabaseSnapshot): void {
  for (const [key, snapshotRow] of snapshot.snapshots) {
    if (
      snapshotRow.key !== key ||
      snapshotRow.version !== 1 ||
      (snapshotRow.raw !== null && typeof snapshotRow.raw !== "string") ||
      typeof snapshotRow.integrity !== "string" ||
      !/^sha256:[0-9a-f]{64}$/.test(snapshotRow.integrity)
    ) {
      throw new WebPiiDatabaseError("destination_corrupt");
    }
  }
}

async function verifySnapshotContent(
  snapshot: DatabaseSnapshot,
): Promise<void> {
  validateSnapshotRows(snapshot);
  for (const snapshotRow of snapshot.snapshots.values()) {
    if (
      (await snapshotIntegrity(snapshotRow.key, snapshotRow.raw)) !==
      snapshotRow.integrity
    ) {
      throw new WebPiiDatabaseError("destination_corrupt");
    }
  }
}

function sameSnapshotRows(
  left: Map<string, SnapshotRow>,
  right: Map<string, SnapshotRow>,
): boolean {
  if (left.size !== right.size) return false;
  for (const [key, row] of left) {
    const other = right.get(key);
    if (
      !other ||
      row.key !== other.key ||
      row.version !== other.version ||
      row.raw !== other.raw ||
      row.integrity !== other.integrity
    ) {
      return false;
    }
  }
  return true;
}

function validateDatabase(snapshot: DatabaseSnapshot): void {
  const marker = snapshot.metadata.get(SCHEMA_MARKER);
  if (marker?.version !== DB_VERSION)
    throw new WebPiiDatabaseError("database_not_initialized");
  validateLegacySnapshotSet(snapshot);
  for (const type of DATA_STORES) validateRows(type, snapshot.rows[type]);
  metadataState(snapshot, "customers");
  metadataState(snapshot, "quotes");
  metadataState(snapshot, "history");
  validateSnapshotRows(snapshot);
}

function persistedValue(
  snapshot: DatabaseSnapshot,
  type: WebPiiStore,
): StorageValue<Record<string, unknown>> {
  const state = metadataState(snapshot, type);
  const envelopeState: Record<string, unknown> = {
    ...state.preferences,
    [STORE_SCHEMA[type].field]: state.rows,
  };
  if (type === "quotes") envelopeState.nextNumber = state.nextNumber;
  return { state: envelopeState, version: storeVersion(type) };
}

function persistedSnapshot(
  snapshot: DatabaseSnapshot,
): WebPiiPersistedSnapshot {
  return {
    customers: persistedValue(snapshot, "customers"),
    quotes: persistedValue(snapshot, "quotes"),
    history: persistedValue(snapshot, "history"),
  };
}

function readRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("request_failed"));
  });
}

function collectSnapshot(
  transaction: IDBTransaction,
): Promise<DatabaseSnapshot> {
  const requests = {
    customers: readRequest(transaction.objectStore("customers").getAll()),
    quotes: readRequest(transaction.objectStore("quotes").getAll()),
    history: readRequest(transaction.objectStore("history").getAll()),
    metadata: readRequest(transaction.objectStore("metadata").getAll()),
    snapshots: readRequest(transaction.objectStore("snapshots").getAll()),
  };
  return Promise.all(Object.values(requests)).then((results) => {
    const [customers, quotes, history, metadata, snapshots] = results as [
      DataRow[],
      DataRow[],
      DataRow[],
      MetadataRow[],
      SnapshotRow[],
    ];
    return {
      rows: { customers, quotes, history },
      metadata: new Map(metadata.map((record) => [record.key, record])),
      snapshots: new Map(snapshots.map((record) => [record.key, record])),
    };
  });
}

function abortTransaction(transaction: IDBTransaction): void {
  try {
    transaction.abort();
  } catch {
    // A request error may have aborted the transaction already.
  }
}

function safeErrorCode(error: unknown): string {
  if (error instanceof WebPiiDatabaseError) return error.code;
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "quota_exceeded";
  }
  return "transaction_aborted";
}

function hasData(snapshot: DatabaseSnapshot): boolean {
  return (
    DATA_STORES.some((type) => snapshot.rows[type].length > 0) ||
    snapshot.metadata.size > 0 ||
    snapshot.snapshots.size > 0
  );
}

function erasurePreferences(
  type: WebPiiStore,
  preferences: Record<string, unknown>,
): Record<string, unknown> {
  const allowedFields: Record<WebPiiStore, readonly string[]> = {
    customers: ["searchQuery"],
    quotes: ["searchQuery", "statusFilter", "nextNumber"],
    history: [
      "search",
      "sortBy",
      "sortOrder",
      "filterType",
      "dateFrom",
      "dateTo",
    ],
  };
  if (
    Object.keys(preferences).some((key) => !allowedFields[type].includes(key))
  ) {
    throw new WebPiiDatabaseError("unmapped_current_idb_metadata");
  }

  if (type === "customers") {
    if (
      preferences.searchQuery !== undefined &&
      typeof preferences.searchQuery !== "string"
    ) {
      throw new WebPiiDatabaseError("unmapped_current_idb_metadata");
    }
    return { ...preferences, searchQuery: "" };
  }
  if (type === "quotes") {
    if (
      (preferences.searchQuery !== undefined &&
        typeof preferences.searchQuery !== "string") ||
      (preferences.statusFilter !== undefined &&
        !["all", "draft", "sent", "approved", "rejected"].includes(
          String(preferences.statusFilter),
        )) ||
      (preferences.nextNumber !== undefined &&
        !isPersistableQuoteNextNumber(preferences.nextNumber))
    ) {
      throw new WebPiiDatabaseError("unmapped_current_idb_metadata");
    }
    const remainingPreferences = { ...preferences };
    delete remainingPreferences.nextNumber;
    return { ...remainingPreferences, searchQuery: "" };
  }

  if (
    (preferences.search !== undefined &&
      typeof preferences.search !== "string") ||
    (preferences.sortBy !== undefined &&
      !["date", "price", "profit", "name"].includes(
        String(preferences.sortBy),
      )) ||
    (preferences.sortOrder !== undefined &&
      preferences.sortOrder !== "asc" &&
      preferences.sortOrder !== "desc") ||
    (preferences.filterType !== undefined &&
      !["all", "fdm", "resin"].includes(String(preferences.filterType))) ||
    (preferences.dateFrom !== undefined &&
      preferences.dateFrom !== null &&
      !safeTimestamp(preferences.dateFrom)) ||
    (preferences.dateTo !== undefined &&
      preferences.dateTo !== null &&
      !safeTimestamp(preferences.dateTo))
  ) {
    throw new WebPiiDatabaseError("unmapped_current_idb_metadata");
  }
  return { ...preferences, search: "" };
}

function parseLegacyState(type: WebPiiStore, source: ParsedSource): StoreState {
  const rows = validateRows(type, source.rows);
  const preferences = safePreferences(source.state, STORE_SCHEMA[type].field);
  if (type !== "quotes") return { rows, preferences };
  const stored = source.state.nextNumber;
  if (stored !== undefined && !isPersistableQuoteNextNumber(stored)) {
    throw new WebPiiDatabaseError("quote_number_overflow");
  }
  const nextNumber = nextQuoteNumber(rows, [
    typeof stored === "number" ? stored : 1,
  ]);
  return { rows, preferences, nextNumber };
}

function metadataForState(type: WebPiiStore, state: StoreState): MetadataRow {
  return {
    key: `state:${type}`,
    version: storeVersion(type),
    preferences: state.preferences,
    ...(type === "quotes" ? { nextNumber: state.nextNumber } : {}),
  };
}

function isWithdrawalLockActive(snapshot: DatabaseSnapshot): boolean {
  const lock = snapshot.metadata.get(DELETION_LOCK);
  if (!lock) return false;
  if (
    lock.key !== DELETION_LOCK ||
    Object.keys(lock).length !== 2 ||
    typeof lock.active !== "boolean"
  ) {
    throw new WebPiiDatabaseError("deletion_lock_unreadable");
  }
  return lock.active;
}

function isErasureLockActive(snapshot: DatabaseSnapshot): boolean {
  const lock = snapshot.metadata.get(ERASURE_LOCK);
  if (!lock) return false;
  if (
    lock.key !== ERASURE_LOCK ||
    Object.keys(lock).length !== 2 ||
    typeof lock.requestId !== "string" ||
    !/^[a-zA-Z0-9_-]{8,128}$/.test(lock.requestId)
  ) {
    throw new WebPiiDatabaseError("deletion_lock_unreadable");
  }
  return true;
}

function isDeletionLockActive(snapshot: DatabaseSnapshot): boolean {
  return isWithdrawalLockActive(snapshot) || isErasureLockActive(snapshot);
}

function addCategory(
  categories: Partial<Record<WebPiiRejectionCategory, number>>,
  category: WebPiiRejectionCategory,
  count = 1,
): void {
  categories[category] = (categories[category] ?? 0) + count;
}

function buildBatchAnalysis(
  snapshot: DatabaseSnapshot,
  rawByType: Record<WebPiiStore, string | null>,
): BatchAnalysis {
  const sourceStates = {} as Record<WebPiiStore, ParsedSource>;
  const sourceRows = emptyRows();
  const rejectedPerType: Record<WebPiiStore, number> = {
    customers: 0,
    quotes: 0,
    history: 0,
  };
  const duplicatesPerType: Record<WebPiiStore, number> = {
    customers: 0,
    quotes: 0,
    history: 0,
  };
  const categories: Partial<Record<WebPiiRejectionCategory, number>> = {};
  const reports: WebPiiSourceReport[] = [];

  for (const type of DATA_STORES) {
    const schema = STORE_SCHEMA[type];
    let parsed: ParsedSource;
    try {
      parsed = parseSource(rawByType[type], type, true);
    } catch {
      parsed = { rows: [], state: {}, raw: rawByType[type] };
      rejectedPerType[type] += 1;
      addCategory(categories, "corrupt_envelope");
      reports.push({
        type,
        storageKey: schema.betaKey,
        records: 0,
        duplicates: 0,
        rejected: 1,
        corrupt: true,
      });
      sourceStates[type] = parsed;
      continue;
    }
    sourceStates[type] = parsed;
    const seenIds = new Set<string>();
    for (const row of parsed.rows) {
      if (!VALIDATORS[type](row)) {
        rejectedPerType[type] += 1;
        addCategory(categories, "invalid_record");
        continue;
      }
      if (seenIds.has(row.id)) {
        rejectedPerType[type] += 1;
        addCategory(categories, "duplicate_source_id");
        continue;
      }
      seenIds.add(row.id);
      sourceRows[type].push(row);
    }
    reports.push({
      type,
      storageKey: schema.betaKey,
      records: 0,
      duplicates: 0,
      rejected: rejectedPerType[type],
      corrupt: false,
    });
  }

  let blockedReason: WebPiiImportReason | undefined;
  try {
    validateDatabase(snapshot);
    if (isWithdrawalPending() || isDeletionLockActive(snapshot)) {
      blockedReason = "deletion_lock_active";
    }
  } catch (error) {
    blockedReason =
      error instanceof WebPiiDatabaseError &&
      error.code === "deletion_lock_unreadable"
        ? "deletion_lock_unreadable"
        : "destination_corrupt";
  }

  const candidateRows = emptyRows();
  for (const type of ["customers", "history"] as const) {
    const destinationIds = new Set(snapshot.rows[type].map((row) => row.id));
    for (const row of sourceRows[type]) {
      if (destinationIds.has(row.id)) {
        duplicatesPerType[type] += 1;
      } else {
        candidateRows[type].push(row);
      }
    }
  }

  const destinationQuoteIds = new Set(
    snapshot.rows.quotes.map((row) => row.id),
  );
  const destinationQuoteNumbers = new Set(
    snapshot.rows.quotes.map((row) => row.number as number),
  );
  const incomingQuoteNumbers = new Set<number>();
  for (const row of sourceRows.quotes) {
    if (destinationQuoteIds.has(row.id)) {
      duplicatesPerType.quotes += 1;
      continue;
    }
    const number = row.number as number;
    if (
      destinationQuoteNumbers.has(number) ||
      incomingQuoteNumbers.has(number)
    ) {
      rejectedPerType.quotes += 1;
      addCategory(categories, "duplicate_quote_number");
      if (!blockedReason) blockedReason = "invalid_source";
      continue;
    }
    incomingQuoteNumbers.add(number);
    candidateRows.quotes.push(row);
  }

  for (const type of DATA_STORES) {
    const saved = snapshot.snapshots.get(STORE_SCHEMA[type].betaKey);
    if (saved && saved.raw !== rawByType[type]) {
      if (!blockedReason) blockedReason = "source_changed";
    }
  }

  let resultingNextNumber = 1;
  try {
    const sourceNext = sourceStates.quotes.state.nextNumber;
    if (sourceNext !== undefined && !isPersistableQuoteNextNumber(sourceNext)) {
      throw new WebPiiDatabaseError("quote_number_overflow");
    }
    const target = metadataState(snapshot, "quotes").nextNumber ?? 1;
    resultingNextNumber = calculateMergedQuoteNextNumber(
      snapshot.rows.quotes.map((row) => ({
        id: row.id,
        number: row.number as number,
      })),
      sourceRows.quotes.map((row) => ({
        id: row.id,
        number: row.number as number,
      })),
      [target, typeof sourceNext === "number" ? sourceNext : 1],
    );
    if (!isPersistableQuoteNextNumber(resultingNextNumber)) {
      throw new WebPiiDatabaseError("quote_number_overflow");
    }
  } catch {
    if (!blockedReason) blockedReason = "quote_number_overflow";
  }

  const total = DATA_STORES.reduce(
    (sum, type) => sum + candidateRows[type].length,
    0,
  );
  const duplicates = DATA_STORES.reduce(
    (sum, type) => sum + duplicatesPerType[type],
    0,
  );
  const rejected = DATA_STORES.reduce(
    (sum, type) => sum + rejectedPerType[type],
    0,
  );
  const hasAny = total > 0;
  const preview: WebPiiImportPreview = {
    sources: reports.map((report) => ({
      ...report,
      records: candidateRows[report.type].length,
      duplicates: duplicatesPerType[report.type],
      rejected: rejectedPerType[report.type],
    })),
    total,
    duplicates,
    rejected,
    hasAny,
    ...(blockedReason ? { blockedReason } : {}),
    categories,
  };
  return {
    preview,
    validRows: candidateRows,
    duplicatesPerType,
    nextNumber: resultingNextNumber,
  };
}

function emptyImportOutcome(
  preview: WebPiiImportPreview,
  outcome: WebPiiImportOutcome["outcome"],
  reason?: WebPiiImportReason,
): WebPiiImportOutcome {
  const rejectedPerType = { customers: 0, quotes: 0, history: 0 };
  for (const source of preview.sources)
    rejectedPerType[source.type] = source.rejected;
  return {
    ...preview,
    outcome,
    ...(reason ? { reason } : {}),
    imported: 0,
    duplicates: preview.duplicates,
    perType: { customers: 0, quotes: 0, history: 0 },
    rejectedPerType,
    nothingWritten: true,
  };
}

function emptyImportPreview(
  blockedReason: WebPiiImportReason,
): WebPiiImportPreview {
  return {
    sources: DATA_STORES.map((type) => ({
      type,
      storageKey: STORE_SCHEMA[type].betaKey,
      records: 0,
      duplicates: 0,
      rejected: 0,
      corrupt: false,
    })),
    total: 0,
    duplicates: 0,
    rejected: 0,
    hasAny: false,
    blockedReason,
    categories: {},
  };
}

export interface WebPiiDatabase {
  initializeLegacy(read: WebPiiLegacyReader): Promise<void>;
  inspectBeta(read: WebPiiLegacyReader): Promise<WebPiiImportPreview>;
  importBeta(read: WebPiiLegacyReader): Promise<WebPiiImportOutcome>;
  readPersisted(
    type: WebPiiStore,
  ): Promise<StorageValue<Record<string, unknown>>>;
  readPersistedSnapshot(options?: {
    readonly allowDeletionLock?: boolean;
  }): Promise<WebPiiPersistedSnapshot>;
  writePersisted(
    type: WebPiiStore,
    value: StorageValue<Record<string, unknown>>,
  ): Promise<void>;
  removePersisted(type: WebPiiStore): Promise<void>;
  setPiiDeletionLock(active: boolean): Promise<void>;
  isPiiDeletionLocked(): Promise<boolean>;
  setPiiErasureLock(active: boolean, requestId: string): Promise<void>;
  isPiiErasurePending(): Promise<boolean>;
  readSnapshot(key: string): Promise<string | null>;
  clearPiiForErasure(): Promise<void>;
  inspectPiiErasureInventory(): Promise<void>;
  verifyPiiErased(): Promise<boolean>;
  isIndexedDbPiiDeletionLocked(): Promise<boolean>;
  waitForIdle(): Promise<void>;
  close(): void;
}

export function createWebPiiDatabase(
  options: WebPiiDatabaseOptions = {},
): WebPiiDatabase {
  const indexedDBFactory = options.indexedDBFactory ?? globalThis.indexedDB;
  const databaseName = options.databaseName ?? "open3dcalc-web-pii-v1";
  let databasePromise: Promise<IDBDatabase> | null = null;
  let activeOperations = 0;
  const idleWaiters = new Set<() => void>();

  async function track<T>(operation: () => Promise<T>): Promise<T> {
    activeOperations += 1;
    try {
      return await operation();
    } finally {
      activeOperations -= 1;
      if (activeOperations === 0) {
        idleWaiters.forEach((resolve) => resolve());
        idleWaiters.clear();
      }
    }
  }

  function waitForIdle(): Promise<void> {
    if (activeOperations === 0) return Promise.resolve();
    return new Promise<void>((resolve) => idleWaiters.add(resolve));
  }

  function open(): Promise<IDBDatabase> {
    if (!indexedDBFactory)
      return Promise.reject(new WebPiiDatabaseError("indexeddb_unavailable"));
    if (databasePromise) return databasePromise;
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = indexedDBFactory.open(databaseName, DB_VERSION);
      } catch {
        reject(new WebPiiDatabaseError("open_failed"));
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const storeName of DATA_STORES) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: "id" });
          }
        }
        if (!db.objectStoreNames.contains("metadata")) {
          db.createObjectStore("metadata", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("snapshots")) {
          db.createObjectStore("snapshots", { keyPath: "key" });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => {
        databasePromise = null;
        reject(new WebPiiDatabaseError("open_failed"));
      };
      request.onblocked = () => {
        databasePromise = null;
        reject(new WebPiiDatabaseError("open_blocked"));
      };
    });
    return databasePromise;
  }

  async function withReadwrite<T>(
    operation: (transaction: IDBTransaction, snapshot: DatabaseSnapshot) => T,
  ): Promise<T> {
    const verifiedSnapshot = await readOnlySnapshot();
    const db = await open();
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction([...STORES], "readwrite");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    let operationError: unknown;
    let result: T | undefined;
    let transactionAborted = false;
    const finished = new Promise<void>((resolve) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => {
        transactionAborted = true;
        resolve();
      };
      transaction.onerror = () => {
        operationError ??= transaction.error ?? new Error("transaction_error");
      };
    });
    try {
      const snapshot = await collectSnapshot(transaction);
      if (!sameSnapshotRows(verifiedSnapshot.snapshots, snapshot.snapshots)) {
        throw new WebPiiDatabaseError("destination_corrupt");
      }
      result = operation(transaction, snapshot);
    } catch (error) {
      operationError = error;
      abortTransaction(transaction);
    }
    await finished;
    if (transactionAborted) {
      if (operationError)
        throw new WebPiiDatabaseError(safeErrorCode(operationError));
      throw new WebPiiDatabaseError("transaction_aborted");
    }
    if (operationError) {
      throw new WebPiiDatabaseError(safeErrorCode(operationError));
    }
    return result as T;
  }

  async function readOnlySnapshot(): Promise<DatabaseSnapshot> {
    const db = await open();
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction([...STORES], "readonly");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    try {
      const snapshot = await collectSnapshot(transaction);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () =>
          reject(new WebPiiDatabaseError("transaction_aborted"));
        transaction.onerror = () =>
          reject(new WebPiiDatabaseError("transaction_aborted"));
      });
      await verifySnapshotContent(snapshot);
      return snapshot;
    } catch (error) {
      abortTransaction(transaction);
      if (error instanceof WebPiiDatabaseError) throw error;
      throw new WebPiiDatabaseError("read_failed");
    }
  }

  function readLegacyValues(
    read: WebPiiLegacyReader,
    beta: boolean,
  ): Record<WebPiiStore, string | null> {
    try {
      return {
        customers: read(
          beta ? STORE_SCHEMA.customers.betaKey : STORE_SCHEMA.customers.key,
        ),
        quotes: read(
          beta ? STORE_SCHEMA.quotes.betaKey : STORE_SCHEMA.quotes.key,
        ),
        history: read(
          beta ? STORE_SCHEMA.history.betaKey : STORE_SCHEMA.history.key,
        ),
      };
    } catch {
      throw new WebPiiDatabaseError("legacy_read_failed");
    }
  }

  function writeRows(
    transaction: IDBTransaction,
    type: WebPiiStore,
    rows: readonly DataRow[],
  ): void {
    options.beforeWrite?.(type);
    const store = transaction.objectStore(type);
    store.clear();
    for (const row of rows) store.put(row);
  }

  function saveState(
    transaction: IDBTransaction,
    type: WebPiiStore,
    state: StoreState,
  ): void {
    writeRows(transaction, type, state.rows);
    transaction.objectStore("metadata").put(metadataForState(type, state));
  }

  async function initializeLegacy(read: WebPiiLegacyReader): Promise<void> {
    let existingSnapshot: DatabaseSnapshot;
    try {
      existingSnapshot = await readOnlySnapshot();
      if (isWithdrawalPending() || isDeletionLockActive(existingSnapshot)) {
        throw new WebPiiDatabaseError("deletion_lock_active");
      }
    } catch (error) {
      throw new WebPiiDatabaseError(safeErrorCode(error));
    }

    if (existingSnapshot.metadata.has(LEGACY_MARKER)) {
      try {
        validateDatabase(existingSnapshot);
        return;
      } catch (error) {
        throw new WebPiiDatabaseError(safeErrorCode(error));
      }
    }
    if (hasData(existingSnapshot)) {
      throw new WebPiiDatabaseError("destination_corrupt");
    }

    const rawByType = readLegacyValues(read, false);
    try {
      const integrityByType = await snapshotIntegrityByType(rawByType);
      await withReadwrite((transaction, snapshot) => {
        if (isWithdrawalPending() || isDeletionLockActive(snapshot)) {
          throw new WebPiiDatabaseError("deletion_lock_active");
        }
        const marker = snapshot.metadata.get(LEGACY_MARKER);
        if (marker) {
          validateDatabase(snapshot);
          return undefined;
        }
        if (hasData(snapshot))
          throw new WebPiiDatabaseError("destination_corrupt");
        const states = {
          customers: parseLegacyState(
            "customers",
            parseSource(rawByType.customers, "customers", false),
          ),
          quotes: parseLegacyState(
            "quotes",
            parseSource(rawByType.quotes, "quotes", false),
          ),
          history: parseLegacyState(
            "history",
            parseSource(rawByType.history, "history", false),
          ),
        };
        for (const type of DATA_STORES)
          saveState(transaction, type, states[type]);
        options.beforeWrite?.("snapshot");
        const snapshots = transaction.objectStore("snapshots");
        for (const type of DATA_STORES) {
          snapshots.put({
            key: STORE_SCHEMA[type].key,
            version: 1,
            raw: rawByType[type],
            integrity: integrityByType[type],
          } satisfies SnapshotRow);
        }
        options.beforeWrite?.("marker");
        const metadata = transaction.objectStore("metadata");
        metadata.put({ key: SCHEMA_MARKER, version: DB_VERSION });
        metadata.put({
          key: LEGACY_MARKER,
          version: LEGACY_MARKER_VERSION,
          complete: true,
          sourceKeys: [...LEGACY_SOURCE_KEYS],
        });
        return undefined;
      });
    } catch (error) {
      throw new WebPiiDatabaseError(safeErrorCode(error));
    }
  }

  async function withdrawalBlockReason(): Promise<
    WebPiiImportReason | undefined
  > {
    if (isWithdrawalPending()) return "deletion_lock_active";
    try {
      return (await isPiiDeletionLocked()) ? "deletion_lock_active" : undefined;
    } catch (error) {
      return safeErrorCode(error) === "deletion_lock_unreadable"
        ? "deletion_lock_unreadable"
        : "transaction_aborted";
    }
  }

  async function inspectBeta(
    read: WebPiiLegacyReader,
  ): Promise<WebPiiImportPreview> {
    const lockReason = await withdrawalBlockReason();
    if (lockReason) return emptyImportPreview(lockReason);
    const rawByType = readLegacyValues(read, true);
    try {
      const snapshot = await readOnlySnapshot();
      return buildBatchAnalysis(snapshot, rawByType).preview;
    } catch (error) {
      const code = safeErrorCode(error);
      return emptyImportPreview(
        code === "transaction_unavailable" ||
          code === "open_failed" ||
          code === "open_blocked"
          ? "transaction_aborted"
          : "destination_corrupt",
      );
    }
  }

  async function importBeta(
    read: WebPiiLegacyReader,
  ): Promise<WebPiiImportOutcome> {
    const lockReason = await withdrawalBlockReason();
    if (lockReason) {
      return emptyImportOutcome(
        emptyImportPreview(lockReason),
        "aborted",
        lockReason,
      );
    }
    const rawByType = readLegacyValues(read, true);
    let outcome: WebPiiImportOutcome | undefined;
    let analyzedPreview: WebPiiImportPreview | undefined;
    try {
      const integrityByType = await snapshotIntegrityByType(rawByType, true);
      const commitSummary = await withReadwrite((transaction, snapshot) => {
        const analysis = buildBatchAnalysis(snapshot, rawByType);
        const { preview } = analysis;
        analyzedPreview = preview;
        if (preview.blockedReason) {
          outcome = emptyImportOutcome(
            preview,
            "aborted",
            preview.blockedReason,
          );
          abortTransaction(transaction);
          return undefined;
        }
        if (preview.rejected > 0) {
          outcome = emptyImportOutcome(preview, "aborted", "invalid_source");
          abortTransaction(transaction);
          return undefined;
        }
        if (!preview.hasAny) {
          outcome = emptyImportOutcome(preview, "noop");
          abortTransaction(transaction);
          return undefined;
        }

        const mergedRows = {
          customers: [...snapshot.rows.customers],
          quotes: [...snapshot.rows.quotes],
          history: [...snapshot.rows.history],
        };
        const perType: Record<WebPiiStore, number> = {
          customers: 0,
          quotes: 0,
          history: 0,
        };
        const duplicates = { ...analysis.duplicatesPerType };
        for (const type of DATA_STORES) {
          const ids = new Set(snapshot.rows[type].map((row) => row.id));
          for (const row of analysis.validRows[type]) {
            if (ids.has(row.id)) {
              duplicates[type] += 1;
              continue;
            }
            ids.add(row.id);
            mergedRows[type].push(row);
            perType[type] += 1;
          }
        }
        const states: Record<WebPiiStore, StoreState> = {
          customers: {
            rows: mergedRows.customers,
            preferences: metadataState(snapshot, "customers").preferences,
          },
          quotes: {
            rows: mergedRows.quotes,
            preferences: metadataState(snapshot, "quotes").preferences,
            nextNumber: analysis.nextNumber,
          },
          history: {
            rows: mergedRows.history,
            preferences: metadataState(snapshot, "history").preferences,
          },
        };

        for (const type of DATA_STORES)
          saveState(transaction, type, states[type]);
        options.beforeWrite?.("snapshot");
        const snapshotStore = transaction.objectStore("snapshots");
        for (const type of DATA_STORES) {
          const key = STORE_SCHEMA[type].betaKey;
          const saved = snapshot.snapshots.get(key);
          if (!saved)
            snapshotStore.put({
              key,
              version: 1,
              raw: rawByType[type],
              integrity: integrityByType[type],
            } satisfies SnapshotRow);
        }
        options.beforeWrite?.("marker");
        const metadata = transaction.objectStore("metadata");
        metadata.put({ key: BETA_MARKER, version: 1, complete: true });

        const imported = DATA_STORES.reduce(
          (sum, type) => sum + perType[type],
          0,
        );
        const duplicateCount = DATA_STORES.reduce(
          (sum, type) => sum + duplicates[type],
          0,
        );
        const sameSourceSnapshots = DATA_STORES.every(
          (type) =>
            snapshot.snapshots.get(STORE_SCHEMA[type].betaKey)?.raw ===
            rawByType[type],
        );
        if (imported === 0 && duplicateCount > 0 && sameSourceSnapshots) {
          outcome = {
            ...preview,
            outcome: "noop",
            imported: 0,
            duplicates: duplicateCount,
            perType,
            rejectedPerType: { customers: 0, quotes: 0, history: 0 },
            nothingWritten: true,
          };
          abortTransaction(transaction);
          return undefined;
        }
        return {
          preview,
          imported,
          duplicates: duplicateCount,
          perType,
        } satisfies WebPiiCommitSummary;
      });
      if (commitSummary) {
        return {
          ...commitSummary.preview,
          outcome: "committed",
          imported: commitSummary.imported,
          duplicates: commitSummary.duplicates,
          perType: commitSummary.perType,
          rejectedPerType: { customers: 0, quotes: 0, history: 0 },
          nothingWritten: false,
        };
      }
    } catch (error) {
      if (outcome) return outcome;
      const reason =
        safeErrorCode(error) === "quota_exceeded"
          ? "quota_exceeded"
          : "transaction_aborted";
      return emptyImportOutcome(
        analyzedPreview ?? {
          sources: DATA_STORES.map((type) => ({
            type,
            storageKey: STORE_SCHEMA[type].betaKey,
            records: 0,
            duplicates: 0,
            rejected: 0,
            corrupt: false,
          })),
          total: 0,
          duplicates: 0,
          rejected: 0,
          hasAny: false,
          categories: {},
        },
        "aborted",
        reason,
      );
    }
    return (
      outcome ??
      emptyImportOutcome(
        {
          sources: [],
          total: 0,
          duplicates: 0,
          rejected: 0,
          hasAny: false,
          categories: {},
        },
        "aborted",
        "transaction_aborted",
      )
    );
  }

  async function readPersisted(
    type: WebPiiStore,
  ): Promise<StorageValue<Record<string, unknown>>> {
    const snapshot = await readOnlySnapshot();
    if (isWithdrawalPending() || isDeletionLockActive(snapshot)) {
      throw new WebPiiDatabaseError("deletion_lock_active");
    }
    validateDatabase(snapshot);
    return persistedValue(snapshot, type);
  }

  async function readPersistedSnapshot(
    options: {
      readonly allowDeletionLock?: boolean;
    } = {},
  ): Promise<WebPiiPersistedSnapshot> {
    const snapshot = await readOnlySnapshot();
    // Locked bootstrap is reserved for explicit withdrawal recovery. Erasure
    // has a separate durable IndexedDB lock that reconsent cannot bypass.
    if (isErasureLockActive(snapshot)) {
      throw new WebPiiDatabaseError("deletion_lock_active");
    }
    const deletionLockActive = isWithdrawalLockActive(snapshot);
    if (
      (options.allowDeletionLock && !deletionLockActive) ||
      (!options.allowDeletionLock &&
        (isWithdrawalPending() || deletionLockActive))
    ) {
      throw new WebPiiDatabaseError("deletion_lock_active");
    }
    validateDatabase(snapshot);
    return persistedSnapshot(snapshot);
  }

  async function writePersisted(
    type: WebPiiStore,
    value: StorageValue<Record<string, unknown>>,
  ): Promise<void> {
    await withReadwrite((transaction, snapshot) => {
      validateDatabase(snapshot);
      if (isWithdrawalPending() || isDeletionLockActive(snapshot))
        throw new WebPiiDatabaseError("deletion_lock_active");
      if (
        !isObject(value.state) ||
        !Array.isArray(value.state[STORE_SCHEMA[type].field])
      ) {
        throw new WebPiiDatabaseError("invalid_state");
      }
      const rows = validateRows(
        type,
        value.state[STORE_SCHEMA[type].field] as unknown[],
      );
      const preferences = safePreferences(
        value.state,
        STORE_SCHEMA[type].field,
      );
      let nextNumber: number | undefined;
      if (type === "quotes") {
        const provided = value.state.nextNumber;
        if (!isPersistableQuoteNextNumber(provided)) {
          throw new WebPiiDatabaseError("quote_number_overflow");
        }
        nextNumber = nextQuoteNumber(rows, [provided]);
      }
      const newState: StoreState = {
        rows,
        preferences,
        ...(nextNumber ? { nextNumber } : {}),
      };
      saveState(transaction, type, newState);
      return undefined;
    });
  }

  async function removePersisted(type: WebPiiStore): Promise<void> {
    await withReadwrite((transaction, snapshot) => {
      validateDatabase(snapshot);
      if (isWithdrawalPending() || isDeletionLockActive(snapshot))
        throw new WebPiiDatabaseError("deletion_lock_active");
      options.beforeWrite?.(type);
      transaction.objectStore(type).clear();
      const current = metadataState(snapshot, type);
      const empty: StoreState = {
        rows: [],
        preferences: current.preferences,
        ...(type === "quotes" ? { nextNumber: current.nextNumber ?? 1 } : {}),
      };
      transaction.objectStore("metadata").put(metadataForState(type, empty));
      return undefined;
    });
  }

  async function setPiiDeletionLock(active: boolean): Promise<void> {
    await withReadwrite((transaction, snapshot) => {
      if (snapshot.metadata.has(SCHEMA_MARKER)) validateDatabase(snapshot);
      if (!active && isErasureLockActive(snapshot)) {
        throw new WebPiiDatabaseError("erasure_pending");
      }
      transaction.objectStore("metadata").put({ key: DELETION_LOCK, active });
      return undefined;
    });
  }

  async function setPiiErasureLock(
    active: boolean,
    requestId: string,
  ): Promise<void> {
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(requestId)) {
      throw new WebPiiDatabaseError("erasure_request_invalid");
    }
    if (!active && !(await verifyPiiErased())) {
      throw new WebPiiDatabaseError("erasure_rescan_failed");
    }
    await withReadwrite((transaction, snapshot) => {
      if (snapshot.metadata.has(SCHEMA_MARKER)) validateDatabase(snapshot);
      const existing = snapshot.metadata.get(ERASURE_LOCK);
      if (existing && !isErasureLockActive(snapshot)) {
        throw new WebPiiDatabaseError("deletion_lock_unreadable");
      }
      if (active) {
        if (existing && existing.requestId !== requestId) {
          throw new WebPiiDatabaseError("erasure_operation_conflict");
        }
        const metadata = transaction.objectStore("metadata");
        metadata.put({ key: DELETION_LOCK, active: true });
        metadata.put({ key: ERASURE_LOCK, requestId });
        return undefined;
      }
      if (!existing) return undefined;
      if (existing.requestId !== requestId) {
        throw new WebPiiDatabaseError("erasure_operation_conflict");
      }
      const metadata = transaction.objectStore("metadata");
      metadata.put({ key: DELETION_LOCK, active: false });
      metadata.delete(ERASURE_LOCK);
      return undefined;
    });
  }

  async function readDurableLocks(): Promise<{
    readonly withdrawal: boolean;
    readonly erasure: boolean;
  }> {
    const db = await open();
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(["metadata"], "readonly");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
      transaction.onerror = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
    });
    try {
      const metadata = transaction.objectStore("metadata");
      const [withdrawalLock, erasureLock] = await Promise.all([
        readRequest(metadata.get(DELETION_LOCK)),
        readRequest(metadata.get(ERASURE_LOCK)),
      ]);
      await completed;
      if (
        withdrawalLock !== undefined &&
        (!isObject(withdrawalLock) ||
          withdrawalLock.key !== DELETION_LOCK ||
          Object.keys(withdrawalLock).length !== 2 ||
          typeof withdrawalLock.active !== "boolean")
      ) {
        throw new WebPiiDatabaseError("deletion_lock_unreadable");
      }
      if (
        erasureLock !== undefined &&
        (!isObject(erasureLock) ||
          erasureLock.key !== ERASURE_LOCK ||
          Object.keys(erasureLock).length !== 2 ||
          typeof erasureLock.requestId !== "string" ||
          !/^[a-zA-Z0-9_-]{8,128}$/.test(erasureLock.requestId))
      ) {
        throw new WebPiiDatabaseError("deletion_lock_unreadable");
      }
      return {
        withdrawal:
          withdrawalLock !== undefined && withdrawalLock.active === true,
        erasure: erasureLock !== undefined,
      };
    } catch (error) {
      abortTransaction(transaction);
      if (error instanceof WebPiiDatabaseError) throw error;
      throw new WebPiiDatabaseError(safeErrorCode(error));
    }
  }

  async function isPiiDeletionLocked(): Promise<boolean> {
    const locks = await readDurableLocks();
    return locks.withdrawal || locks.erasure;
  }

  async function isPiiErasurePending(): Promise<boolean> {
    return (await readDurableLocks()).erasure;
  }

  async function isIndexedDbPiiDeletionLocked(): Promise<boolean> {
    const db = await open();
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(["metadata"], "readonly");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
      transaction.onerror = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
    });
    try {
      const lock = await readRequest(
        transaction.objectStore("metadata").get(DELETION_LOCK),
      );
      await completed;
      if (lock === undefined) return false;
      if (
        !isObject(lock) ||
        lock.key !== DELETION_LOCK ||
        typeof lock.active !== "boolean"
      ) {
        throw new WebPiiDatabaseError("deletion_lock_unreadable");
      }
      return lock.active;
    } catch (error) {
      abortTransaction(transaction);
      if (error instanceof WebPiiDatabaseError) throw error;
      throw new WebPiiDatabaseError(safeErrorCode(error));
    }
  }

  async function readSnapshot(key: string): Promise<string | null> {
    const snapshot = await readOnlySnapshot();
    if (isWithdrawalPending() || isDeletionLockActive(snapshot)) {
      throw new WebPiiDatabaseError("deletion_lock_active");
    }
    if (
      LEGACY_SOURCE_KEYS.includes(key as (typeof LEGACY_SOURCE_KEYS)[number])
    ) {
      validateDatabase(snapshot);
    }
    return snapshot.snapshots.get(key)?.raw ?? null;
  }

  const allowedMetadataKeys = new Set([
    SCHEMA_MARKER,
    LEGACY_MARKER,
    BETA_MARKER,
    DELETION_LOCK,
    ERASURE_LOCK,
    "state:customers",
    "state:quotes",
    "state:history",
  ]);
  const allowedSnapshotKeys = new Set([
    ...LEGACY_SOURCE_KEYS,
    ...DATA_STORES.map((type) => STORE_SCHEMA[type].betaKey),
  ]);

  async function clearPiiForErasure(): Promise<void> {
    const nullIntegrity = await snapshotIntegrityByType({
      customers: null,
      quotes: null,
      history: null,
    });
    const db = await open();
    await inspectPiiErasureInventory();
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction([...STORES], "readwrite");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    let operationError: unknown;
    const finished = new Promise<void>((resolve) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => resolve();
      transaction.onerror = () => {
        operationError ??= transaction.error ?? new Error("transaction_error");
      };
    });
    try {
      const metadata = transaction.objectStore("metadata");
      const snapshotStore = transaction.objectStore("snapshots");
      const [stateRows, metadataKeys, snapshotKeys] = await Promise.all([
        Promise.all(
          DATA_STORES.map((type) => readRequest(metadata.get(`state:${type}`))),
        ),
        readRequest(metadata.getAllKeys()),
        readRequest(snapshotStore.getAllKeys()),
      ]);
      if (
        metadataKeys.some(
          (key) => typeof key !== "string" || !allowedMetadataKeys.has(key),
        ) ||
        snapshotKeys.some(
          (key) => typeof key !== "string" || !allowedSnapshotKeys.has(key),
        )
      ) {
        throw new WebPiiDatabaseError("unmapped_erasure_target");
      }
      const states = {} as Record<WebPiiStore, StoreState>;
      for (const [index, type] of DATA_STORES.entries()) {
        const row = stateRows[index];
        if (
          !isObject(row) ||
          row.key !== `state:${type}` ||
          row.version !== storeVersion(type) ||
          !isObject(row.preferences)
        ) {
          throw new WebPiiDatabaseError("destination_corrupt");
        }
        const expectedFields =
          type === "quotes"
            ? ["key", "version", "preferences", "nextNumber"]
            : ["key", "version", "preferences"];
        if (
          Object.keys(row).length !== expectedFields.length ||
          !expectedFields.every((field) => Object.hasOwn(row, field))
        ) {
          throw new WebPiiDatabaseError("unmapped_current_idb_metadata");
        }
        if (
          type === "quotes" &&
          !isPersistableQuoteNextNumber(row.nextNumber)
        ) {
          throw new WebPiiDatabaseError("destination_corrupt");
        }
        states[type] = {
          rows: [],
          preferences: erasurePreferences(type, row.preferences),
          ...(type === "quotes" ? { nextNumber: 1 } : {}),
        };
      }
      for (const type of DATA_STORES) transaction.objectStore(type).clear();
      for (const type of DATA_STORES) {
        metadata.put(metadataForState(type, states[type]));
      }
      snapshotStore.clear();
      for (const type of DATA_STORES) {
        snapshotStore.put({
          key: STORE_SCHEMA[type].key,
          version: 1,
          raw: null,
          integrity: nullIntegrity[type],
        } satisfies SnapshotRow);
      }
    } catch (error) {
      operationError = error;
      abortTransaction(transaction);
    }
    await finished;
    if (operationError) {
      throw new WebPiiDatabaseError(safeErrorCode(operationError));
    }
  }

  async function inspectPiiErasureInventory(): Promise<void> {
    const db = await open();
    const actualStores = Array.from(db.objectStoreNames).sort();
    const expectedStores = [...STORES].sort();
    if (
      actualStores.length !== expectedStores.length ||
      !expectedStores.every((store, index) => actualStores[index] === store)
    ) {
      throw new WebPiiDatabaseError("unmapped_current_idb_store");
    }
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(["metadata", "snapshots"], "readonly");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
      transaction.onerror = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
    });
    try {
      const [metadataKeys, snapshotKeys] = await Promise.all([
        readRequest(transaction.objectStore("metadata").getAllKeys()),
        readRequest(transaction.objectStore("snapshots").getAllKeys()),
      ]);
      await completed;
      if (
        metadataKeys.some(
          (key) => typeof key !== "string" || !allowedMetadataKeys.has(key),
        ) ||
        snapshotKeys.some(
          (key) => typeof key !== "string" || !allowedSnapshotKeys.has(key),
        )
      ) {
        throw new WebPiiDatabaseError("unmapped_erasure_target");
      }
      if (
        !metadataKeys.includes(SCHEMA_MARKER) ||
        !metadataKeys.includes("state:customers") ||
        !metadataKeys.includes("state:quotes") ||
        !metadataKeys.includes("state:history") ||
        !metadataKeys.includes(LEGACY_MARKER)
      ) {
        throw new WebPiiDatabaseError("database_not_initialized");
      }
    } catch (error) {
      abortTransaction(transaction);
      if (error instanceof WebPiiDatabaseError) throw error;
      throw new WebPiiDatabaseError(safeErrorCode(error));
    }
  }

  async function verifyPiiErased(): Promise<boolean> {
    const db = await open();
    await inspectPiiErasureInventory();
    const stores = [...DATA_STORES, "metadata", "snapshots"] as const;
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction([...stores], "readonly");
    } catch {
      throw new WebPiiDatabaseError("transaction_unavailable");
    }
    const completed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
      transaction.onerror = () =>
        reject(new WebPiiDatabaseError("transaction_aborted"));
    });
    try {
      const [counts, metadataKeys, snapshots] = await Promise.all([
        Promise.all(
          DATA_STORES.map((type) =>
            readRequest(transaction.objectStore(type).count()),
          ),
        ),
        readRequest(transaction.objectStore("metadata").getAllKeys()),
        readRequest(transaction.objectStore("snapshots").getAll()),
      ]);
      await completed;
      return (
        counts.every((count) => count === 0) &&
        metadataKeys.includes("state:customers") &&
        metadataKeys.includes("state:quotes") &&
        metadataKeys.includes("state:history") &&
        snapshots.length === DATA_STORES.length &&
        snapshots.every(
          (row) =>
            isObject(row) &&
            LEGACY_SOURCE_KEYS.includes(
              row.key as (typeof LEGACY_SOURCE_KEYS)[number],
            ) &&
            row.raw === null,
        )
      );
    } catch (error) {
      abortTransaction(transaction);
      if (error instanceof WebPiiDatabaseError) throw error;
      throw new WebPiiDatabaseError(safeErrorCode(error));
    }
  }

  function close(): void {
    void databasePromise?.then((db) => db.close());
    databasePromise = null;
  }

  return {
    initializeLegacy: (read) => track(() => initializeLegacy(read)),
    inspectBeta: (read) => track(() => inspectBeta(read)),
    importBeta: (read) => track(() => importBeta(read)),
    readPersisted: (type) => track(() => readPersisted(type)),
    writePersisted: (type, value) => track(() => writePersisted(type, value)),
    removePersisted: (type) => track(() => removePersisted(type)),
    setPiiDeletionLock: (active) => track(() => setPiiDeletionLock(active)),
    isPiiDeletionLocked: () => track(() => isPiiDeletionLocked()),
    setPiiErasureLock: (active, requestId) =>
      track(() => setPiiErasureLock(active, requestId)),
    isPiiErasurePending: () => track(() => isPiiErasurePending()),
    readPersistedSnapshot: (snapshotOptions) =>
      track(() => readPersistedSnapshot(snapshotOptions)),
    readSnapshot: (key) => track(() => readSnapshot(key)),
    clearPiiForErasure: () => track(() => clearPiiForErasure()),
    inspectPiiErasureInventory: () => track(() => inspectPiiErasureInventory()),
    verifyPiiErased: () => track(() => verifyPiiErased()),
    isIndexedDbPiiDeletionLocked: () =>
      track(() => isIndexedDbPiiDeletionLocked()),
    waitForIdle,
    close,
  };
}

export const webPiiDatabase = createWebPiiDatabase();
