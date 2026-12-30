import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle2, Download } from "lucide-react";

import type {
  BetaRejectionCategory,
  BetaImportPreview,
  BetaSourceType,
} from "@/shared/lib/betaImport";
import { TABLE_TRANSLATION } from "./betaDataImportTables";

export type MigrationErrorKind =
  | "detection"
  | "residual"
  | "tableScanFailed"
  | "destinationCorrupt"
  | "deletionLock"
  | "quoteNumberOverflow"
  | "transactionUnavailable"
  | "invalidSource"
  | "sourceChanged"
  | "quotaExceeded"
  | "transactionAborted"
  | "startupFailure"
  | "rejectedRecords"
  | "outcomeUnknown";

export interface MigrationTableCount {
  readonly table: string;
  readonly records: number;
}

export interface MigrationErrorReport {
  readonly kind: MigrationErrorKind;
  readonly tables: MigrationTableCount[];
  readonly categories?: Partial<Record<BetaRejectionCategory, number>>;
  readonly rejectedPerType?: Partial<Record<BetaSourceType, number>>;
}

export interface ImportResult {
  readonly imported: number;
  readonly duplicates: number;
  readonly rejected: number;
  readonly perType: Record<BetaSourceType, number>;
  readonly rejectedPerType: Record<BetaSourceType, number>;
  readonly sourceIntact: boolean;
}

function blockReasonErrorKind(reason: string): MigrationErrorKind | null {
  switch (reason) {
    case "unmigrated_data_present":
      return "residual";
    case "unmigrated_table_scan_failed":
      return "tableScanFailed";
    case "destination_corrupt":
      return "destinationCorrupt";
    case "rejected_records":
      return "rejectedRecords";
    case "quote_number_overflow":
      return "quoteNumberOverflow";
    case "deletion_lock_active":
    case "deletion_lock_unreadable":
      return "deletionLock";
    case "transactions_unavailable":
    case "immediate_transaction_unavailable":
      return "transactionUnavailable";
    case "invalid_source":
      return "invalidSource";
    case "source_changed":
      return "sourceChanged";
    case "quota_exceeded":
      return "quotaExceeded";
    case "transaction_aborted":
      return "transactionAborted";
    default:
      return null;
  }
}

interface PreviewReportProps {
  readonly preview: BetaImportPreview;
  readonly blocked: boolean;
  readonly blockedReasons: readonly string[];
  readonly focusRef: Ref<HTMLDivElement>;
  readonly onCancel: () => void;
  readonly onApply: () => void;
}

export function PreviewReport({
  preview,
  blocked,
  blockedReasons,
  focusRef,
  onCancel,
  onApply,
}: PreviewReportProps): React.ReactElement {
  const { t } = useTranslation();
  const residualTables = preview.unmigratedTables.map((entry) => ({
    ...entry,
    translation: TABLE_TRANSLATION[entry.table],
  }));
  const duplicates =
    preview.duplicates ??
    preview.sources.reduce((sum, source) => sum + (source.duplicates ?? 0), 0);
  const reportsDestinationDuplicates =
    preview.duplicates !== undefined ||
    preview.sources.some((source) => source.duplicates !== undefined);
  const destinationCorrupt =
    blockedReasons.includes("destination_corrupt") ||
    preview.blockedReason === "destination_corrupt" ||
    preview.sources.some((source) => source.destinationCorrupt);
  const visibleBlockReasons = [...new Set(blockedReasons)];

  return (
    <div
      ref={focusRef}
      tabIndex={-1}
      role="region"
      aria-label={t("privacy.betaImport.previewLabel")}
      className="space-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
    >
      <div className="space-y-0.5 text-xs font-semibold text-[var(--color-text-primary)]">
        <p>
          {destinationCorrupt
            ? t("privacy.betaImport.destinationCorruptCountsUnavailable")
            : t(
                reportsDestinationDuplicates
                  ? "privacy.betaImport.previewNewCandidateTotal"
                  : "privacy.betaImport.previewTotal",
                { count: preview.total },
              )}
        </p>
        {reportsDestinationDuplicates && !destinationCorrupt && (
          <p>
            {t("privacy.betaImport.previewDuplicateTotal", {
              count: duplicates,
            })}
          </p>
        )}
        <p>
          {t("privacy.betaImport.previewRejectedTotal", {
            count: preview.rejected,
          })}
        </p>
        {reportsDestinationDuplicates && !destinationCorrupt && (
          <p className="font-normal text-[var(--color-text-secondary)]">
            {t("privacy.betaImport.previewCountsDistinct")}
          </p>
        )}
      </div>
      <div
        className="space-y-2"
        role="group"
        aria-label={t("privacy.betaImport.byCategory")}
      >
        {preview.sources.map((source) => (
          <div
            key={source.type}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-xs"
          >
            <span className="min-w-0 break-words text-[var(--color-text-secondary)]">
              {t(`privacy.betaImport.type.${source.type}`)}
            </span>
            {!destinationCorrupt && (
              <span className="min-w-0 break-words text-right font-semibold text-[var(--color-text-primary)]">
                {t("privacy.betaImport.candidateCount", {
                  count: source.records,
                })}
              </span>
            )}
            {!destinationCorrupt && (source.duplicates ?? 0) > 0 && (
              <span className="col-span-2 min-w-0 break-words text-[var(--color-text-secondary)]">
                {t("privacy.betaImport.alreadyPresentCount", {
                  count: source.duplicates,
                })}
              </span>
            )}
            {source.corrupt && (
              <span className="col-span-2 min-w-0 break-words text-[var(--color-warning)]">
                {t("privacy.betaImport.corrupt")}
              </span>
            )}
            {(preview.rejectedPerType?.[source.type] ?? source.rejected) >
              0 && (
              <span className="col-span-2 min-w-0 break-words text-[var(--color-warning)]">
                {t("privacy.betaImport.rejectedByType", {
                  count:
                    preview.rejectedPerType?.[source.type] ?? source.rejected,
                })}
              </span>
            )}
          </div>
        ))}
      </div>

      {blocked && (
        <div
          role="alert"
          className="space-y-1 rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/5 p-2 text-xs text-[var(--color-warning)]"
        >
          <p>{t("privacy.betaImport.zeroRecordsWritten")}</p>
          <p>
            {t(
              destinationCorrupt
                ? "privacy.betaImport.destinationCorruptBlocked"
                : preview.rejected > 0
                  ? "privacy.betaImport.blockedUnsafe"
                  : "privacy.betaImport.blockedNoWrite",
            )}
          </p>
          {visibleBlockReasons.map((reason) => {
            const kind = blockReasonErrorKind(reason);
            return kind ? (
              <p key={reason}>{t(`privacy.betaImport.error.${kind}`)}</p>
            ) : null;
          })}
          {residualTables.length > 0 && (
            <ul className="list-inside list-disc">
              {residualTables.map(
                ({ table, records, translation }) =>
                  translation && (
                    <li key={table}>
                      {t(`privacy.betaImport.table.${translation}`)}: {records}
                    </li>
                  ),
              )}
            </ul>
          )}
          {preview.categories &&
            Object.entries(preview.categories).length > 0 && (
              <ul className="list-inside list-disc">
                {Object.entries(preview.categories).map(([category, count]) => (
                  <li key={category}>
                    {t(`privacy.betaImport.category.${category}`)}: {count}
                  </li>
                ))}
              </ul>
            )}
        </div>
      )}

      {!preview.hasAny && !blocked && (
        <p className="text-xs text-[var(--color-text-muted)]">
          {t("privacy.betaImport.noImportableRecords")}
        </p>
      )}
      {!preview.hasAny && reportsDestinationDuplicates && !blocked && (
        <p className="text-xs text-[var(--color-text-muted)]">
          {t("privacy.betaImport.zeroRecordsWritten")}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2">
        <span className="text-[11px] text-[var(--color-text-muted)]">
          {t("privacy.betaImport.sourceHint")}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[36px] rounded-lg border border-[var(--color-border)] px-3 text-xs font-semibold text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            {t("privacy.betaImport.cancel")}
          </button>
          <button
            type="button"
            disabled={!preview.hasAny || blocked || preview.rejected > 0}
            onClick={onApply}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--color-accent-fill)] px-3 text-xs font-bold text-[var(--color-accent-fill-fg)] transition-all hover:brightness-110 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] font-display"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t("privacy.betaImport.import")}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultReportProps {
  readonly result: ImportResult;
  readonly focusRef: Ref<HTMLDivElement>;
}

export function ResultReport({
  result,
  focusRef,
}: ResultReportProps): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div
      ref={focusRef}
      tabIndex={-1}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="space-y-1 rounded-xl border border-[var(--color-success)]/40 bg-[var(--color-success)]/5 p-3 text-xs text-[var(--color-text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
    >
      <p className="flex items-center gap-1.5 font-semibold text-[var(--color-success)]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        {t("privacy.betaImport.done", { imported: result.imported })}
      </p>
      <p>
        {t("privacy.betaImport.duplicateCount", { count: result.duplicates })}
      </p>
      <p>{t("privacy.betaImport.rejectedCount", { count: result.rejected })}</p>
      {(Object.keys(result.perType) as BetaSourceType[]).some(
        (type) => result.perType[type] > 0 || result.rejectedPerType[type] > 0,
      ) && (
        <ul className="list-inside list-disc">
          {(Object.keys(result.perType) as BetaSourceType[]).map(
            (type) =>
              (result.perType[type] > 0 ||
                result.rejectedPerType[type] > 0) && (
                <li key={type}>
                  {t("privacy.betaImport.typeResult", {
                    category: t(`privacy.betaImport.type.${type}`),
                    imported: result.perType[type],
                    rejected: result.rejectedPerType[type],
                  })}
                </li>
              ),
          )}
        </ul>
      )}
      <p
        className={`flex items-center gap-1.5 ${
          result.sourceIntact
            ? "text-[var(--color-success)]"
            : "text-[var(--color-warning)]"
        }`}
      >
        <AlertCircle className="h-3 w-3" aria-hidden="true" />
        {t(
          result.sourceIntact
            ? "privacy.betaImport.sourcePreserved"
            : "privacy.betaImport.sourceChanged",
        )}
      </p>
      <p>{t("privacy.betaImport.cleanupExplicit")}</p>
    </div>
  );
}

interface ErrorReportProps {
  readonly error: MigrationErrorReport;
  readonly focusRef: Ref<HTMLDivElement>;
}

export function ErrorReport({
  error,
  focusRef,
}: ErrorReportProps): React.ReactElement {
  const { t } = useTranslation();
  const visibleTables = error.tables.flatMap(({ table, records }) => {
    const translation = TABLE_TRANSLATION[table];
    return translation ? [{ table, records, translation }] : [];
  });
  return (
    <div
      ref={focusRef}
      tabIndex={-1}
      role="alert"
      aria-live="assertive"
      className="space-y-1 rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/5 p-3 text-xs text-[var(--color-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
    >
      <p>{t(`privacy.betaImport.error.${error.kind}`)}</p>
      {visibleTables.length > 0 && (
        <ul className="list-inside list-disc">
          {visibleTables.map(({ table, records, translation }) => (
            <li key={table}>
              {t(`privacy.betaImport.table.${translation}`)}: {records}
            </li>
          ))}
        </ul>
      )}
      {error.categories && Object.entries(error.categories).length > 0 && (
        <ul className="list-inside list-disc">
          {Object.entries(error.categories).map(([category, count]) => (
            <li key={category}>
              {t(`privacy.betaImport.category.${category}`)}: {count}
            </li>
          ))}
        </ul>
      )}
      {error.rejectedPerType && (
        <ul className="list-inside list-disc">
          {(Object.keys(error.rejectedPerType) as BetaSourceType[]).map(
            (type) => {
              const count = error.rejectedPerType?.[type] ?? 0;
              return count > 0 ? (
                <li key={type}>
                  {t(`privacy.betaImport.type.${type}`)}: {count}
                </li>
              ) : null;
            },
          )}
        </ul>
      )}
      {error.kind !== "outcomeUnknown" && (
        <p>{t("privacy.betaImport.noChangesWritten")}</p>
      )}
      {error.kind === "outcomeUnknown" && (
        <p>{t("privacy.betaImport.outcomeUnknown")}</p>
      )}
      <p>{t("privacy.betaImport.sourceRetained")}</p>
    </div>
  );
}
