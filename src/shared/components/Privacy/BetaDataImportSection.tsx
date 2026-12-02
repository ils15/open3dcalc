import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Database } from "lucide-react";

import {
  snapshotBetaSources,
  verifySourceIntact,
  type BetaImportPreview,
  type BetaSourceType,
} from "@/shared/lib/betaImport";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { useIsDemoMode } from "@/shared/hooks/useDemoMode";
import {
  webPiiDatabase,
  type WebPiiImportReason,
} from "@/shared/lib/webPiiDatabase";
import { refreshWebPiiStoresFromDatabase } from "@/shared/lib/webPiiStartup";
import {
  ErrorReport,
  PreviewReport,
  ResultReport,
  type ImportResult,
  type MigrationErrorReport,
} from "./BetaDataImportReport";
import { TABLE_TRANSLATION } from "./betaDataImportTables";

type Phase = "idle" | "preview" | "done" | "error";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "";
}

function safeResidualTables(
  reason: string,
): Array<{ table: string; records: number }> {
  return reason
    .slice("unmigrated_data_present:".length)
    .split(",")
    .flatMap((part) => {
      const match = part.match(/^([a-z_]+)=(\d+)$/);
      if (!match || !(match[1] in TABLE_TRANSLATION)) return [];
      const records = Number(match[2]);
      return Number.isSafeInteger(records)
        ? [{ table: match[1], records }]
        : [];
    });
}

function parseRejectedPerType(
  refusal: string,
): Partial<Record<BetaSourceType, number>> {
  const match = refusal.match(
    /^rejected_records:customers=(\d+),quotes=(\d+),history=(\d+)$/,
  );
  if (!match) return {};
  const counts = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (!counts.every(Number.isSafeInteger)) return {};
  return {
    customers: counts[0],
    quotes: counts[1],
    history: counts[2],
  };
}

function classifyApplyError(error: unknown): MigrationErrorReport {
  const refusal = errorMessage(error).match(
    /\[legacyMigration\] refused \(([^)]+)\)/,
  )?.[1];
  if (refusal?.startsWith("rejected_records:")) {
    return {
      kind: "rejectedRecords",
      tables: [],
      rejectedPerType: parseRejectedPerType(refusal),
    };
  }
  if (refusal?.startsWith("unmigrated_data_present:")) {
    return { kind: "residual", tables: safeResidualTables(refusal) };
  }
  if (refusal === "destination_corrupt") {
    return { kind: "destinationCorrupt", tables: [] };
  }
  if (
    refusal === "deletion_lock_active" ||
    refusal === "deletion_lock_unreadable"
  ) {
    return { kind: "deletionLock", tables: [] };
  }
  if (refusal === "unmigrated_table_scan_failed") {
    return { kind: "tableScanFailed", tables: [] };
  }
  if (refusal === "quote_number_overflow") {
    return { kind: "quoteNumberOverflow", tables: [] };
  }
  if (refusal === "legacy_corrupt" || refusal === "destination_corrupt") {
    return { kind: "destinationCorrupt", tables: [] };
  }
  if (
    refusal === "transactions_unavailable" ||
    refusal === "immediate_transaction_unavailable"
  ) {
    return { kind: "transactionUnavailable", tables: [] };
  }
  return { kind: "outcomeUnknown", tables: [] };
}

function migrationErrorKind(
  reason: WebPiiImportReason,
): MigrationErrorReport["kind"] {
  switch (reason) {
    case "invalid_source":
      return "invalidSource";
    case "destination_corrupt":
      return "destinationCorrupt";
    case "deletion_lock_active":
    case "deletion_lock_unreadable":
      return "deletionLock";
    case "quote_number_overflow":
      return "quoteNumberOverflow";
    case "source_changed":
      return "sourceChanged";
    case "quota_exceeded":
      return "quotaExceeded";
    case "transaction_aborted":
      return "transactionAborted";
  }
}

function typeCountRecord(
  values: Partial<Record<BetaSourceType, number>> | undefined,
): Record<BetaSourceType, number> {
  return {
    customers: values?.customers ?? 0,
    quotes: values?.quotes ?? 0,
    history: values?.history ?? 0,
  };
}

export function BetaDataImportSection(): React.ReactElement | null {
  const { t } = useTranslation();
  const isDemo = useIsDemoMode();
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<BetaImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<MigrationErrorReport | null>(null);
  const focusRef = useRef<HTMLDivElement>(null);

  const isDesktop =
    typeof navigator !== "undefined" &&
    navigator.userAgent.includes("Electron");

  const read = useCallback(
    (key: string) =>
      typeof localStorage !== "undefined" ? localStorage.getItem(key) : null,
    [],
  );

  const detectWeb = useCallback(async (): Promise<BetaImportPreview> => {
    const result = await webPiiDatabase.inspectBeta(read);
    return { ...result, unmigratedTables: [] };
  }, [read]);

  useLayoutEffect(() => {
    if (phase !== "idle") focusRef.current?.focus();
  }, [phase]);

  const detectDesktop = useCallback(async (): Promise<BetaImportPreview> => {
    const api = window.electronAPI?.piiLegacy;
    if (!api) throw new Error("Desktop migration API unavailable");
    const cap = await api.detect();
    const sources = (cap?.sources ?? []).map((source) => ({
      type: source.type,
      storageKey: "",
      records: source.candidateCount,
      duplicates: source.duplicateCount,
      rejected: cap.rejectedPerType[source.type] ?? source.rejected,
      corrupt: source.corrupt,
      destinationCorrupt: source.destinationCorrupt,
    }));
    const total = cap.total;
    const duplicates = cap.sources.reduce(
      (sum, source) => sum + source.duplicateCount,
      0,
    );
    return {
      sources,
      total,
      duplicates,
      rejected: cap.rejected,
      rejectedPerType: cap.rejectedPerType,
      hasAny: cap.hasAny,
      unmigratedTables: cap.unmigratedTables,
      blocked: cap.blocked,
      blockReasons: cap.blockReasons,
    };
  }, []);

  const runImportDesktop = useCallback(async (): Promise<void> => {
    try {
      const report = await window.electronAPI?.piiLegacy?.apply();
      if (!report) throw new Error("Migration bridge unavailable");
      setResult({
        imported: report.imported,
        duplicates: Math.max(0, report.skipped - report.rejected),
        rejected: report.rejected,
        perType: typeCountRecord(report.perType),
        rejectedPerType: typeCountRecord(report.rejectedPerType),
        sourceIntact: true,
      });
      setPhase("done");
    } catch (cause) {
      setError(classifyApplyError(cause));
      setPhase("error");
    }
  }, []);

  const runImportWeb = useCallback(async (): Promise<void> => {
    try {
      const sourceSnapshot = snapshotBetaSources(read);
      const report = await webPiiDatabase.importBeta(read);
      if (report.outcome === "aborted") {
        setError({
          kind: migrationErrorKind(report.reason ?? "transaction_aborted"),
          tables: [],
          categories: report.categories,
          rejectedPerType: report.rejectedPerType,
        });
        setPhase("error");
        return;
      }
      if (report.outcome === "committed") {
        await refreshWebPiiStoresFromDatabase();
      }
      setResult({
        imported: report.imported,
        duplicates: report.duplicates,
        rejected: report.rejected,
        perType: typeCountRecord(report.perType),
        rejectedPerType: typeCountRecord(report.rejectedPerType),
        sourceIntact: verifySourceIntact(read, sourceSnapshot),
      });
      setPhase("done");
    } catch {
      setError({ kind: "outcomeUnknown", tables: [] });
      setPhase("error");
    }
  }, [read]);

  if (isDemo || (!isDesktop && isBetaChannel)) return null;

  const handleDetect = async (): Promise<void> => {
    try {
      setPreview(isDesktop ? await detectDesktop() : await detectWeb());
      setError(null);
      setPhase("preview");
    } catch {
      setError({ kind: "detection", tables: [] });
      setPhase("error");
    }
  };

  return (
    <div
      className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm space-y-3"
      data-testid="beta-import-section"
    >
      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
        {t("privacy.betaImport.title")}
      </h3>
      <p className="text-xs text-[var(--color-text-secondary)]">
        {t("privacy.betaImport.description")}
      </p>
      <p
        role="note"
        className="rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/5 p-2 text-xs text-[var(--color-text-primary)]"
      >
        {t("privacy.betaImport.doNotReopenBeta")}
      </p>

      {phase === "idle" && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDetect()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            {t("privacy.betaImport.check")}
          </button>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            {t("privacy.betaImport.sourceHint")}
          </span>
        </div>
      )}

      {phase === "preview" && preview && (
        <PreviewReport
          preview={preview}
          blocked={
            preview.blocked === true ||
            (preview.blockReasons?.length ?? 0) > 0 ||
            preview.rejected > 0 ||
            preview.unmigratedTables.length > 0 ||
            Boolean(preview.blockedReason)
          }
          blockedReasons={[
            ...(preview.blockReasons ?? []),
            ...(preview.blockedReason ? [preview.blockedReason] : []),
            ...(preview.rejected > 0 &&
            !preview.blockReasons?.includes("rejected_records")
              ? ["rejected_records"]
              : []),
          ]}
          focusRef={focusRef}
          onCancel={() => {
            setPreview(null);
            setPhase("idle");
          }}
          onApply={() =>
            isDesktop ? void runImportDesktop() : void runImportWeb()
          }
        />
      )}

      {phase === "done" && result && (
        <ResultReport result={result} focusRef={focusRef} />
      )}

      {phase === "error" && error && (
        <ErrorReport error={error} focusRef={focusRef} />
      )}
    </div>
  );
}
