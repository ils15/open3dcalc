/**
 * Residue source for the legacy-PII surfaces, desktop-aware.
 *
 * The web residue lives in `localStorage` and is read SYNCHRONOUSLY. On desktop
 * the persistence bridge never hydrates the three migrated PII keys, so the
 * residue is in SQLite and only reachable asynchronously through the read-only
 * `privacy:legacy-rows` IPC. A surface that only read `localStorage` would show
 * nothing on desktop: no residue in the disclosure panel. This hook only feeds
 * the historical value-free disclosure; it does not migrate or re-home data.
 *
 * These hooks bridge the two: they start from the sync `localStorage` reader
 * (the IndexedDB source snapshots on web) and, when a desktop source answers,
 * merge the fetched values in. The merge NEVER writes anything and never
 * persists PII — it only feeds the residue disclosure.
 */

import { useEffect, useMemo, useState } from "react";
import {
  detectLegacyPlaintextPii,
  LEGACY_PII_PLAINTEXT_KEYS,
  type LegacyPiiPlaintextReport,
} from "@/shared/lib/legacyPiiPlaintext";
import type { LegacyPiiPlaintextKey } from "@/shared/lib/legacyPiiPlaintext";
import { guardedStorage } from "@/shared/lib/manifestStorage";
import {
  fetchDesktopLegacyPiiRows,
  type LegacyPiiRowMap,
} from "@/shared/lib/migration/desktopLegacyRows";
import { webPiiDatabase } from "@/shared/lib/webPiiDatabase";

/** A sync reader of a raw storage value, the shape the detection half takes. */
export type LegacyPiiRead = (key: string) => string | null;

export type LegacyPiiReadLoad =
  | { status: "idle" | "loading" }
  | { status: "ready"; read: LegacyPiiRead }
  | { status: "unavailable"; reason: string };

export type LegacyPiiResidueLoad =
  | { status: "idle" | "loading" }
  | { status: "ready"; report: LegacyPiiPlaintextReport }
  | { status: "unavailable"; reason: string };

/**
 * Merge validated desktop rows over a local reader. A desktop value wins for a
 * key it carries; every other key falls through to the local reader.
 */
export function mergeLegacyPiiRead(
  localRead: LegacyPiiRead,
  rows: LegacyPiiRowMap | null,
): LegacyPiiRead {
  if (!rows) return localRead;
  return (key) => rows[key as LegacyPiiPlaintextKey] ?? localRead(key);
}

async function readWebLegacyPiiSnapshots(): Promise<LegacyPiiRead> {
  const snapshotValues = await Promise.all(
    LEGACY_PII_PLAINTEXT_KEYS.map((key) => webPiiDatabase.readSnapshot(key)),
  );
  const snapshots = new Map<LegacyPiiPlaintextKey, string>();
  LEGACY_PII_PLAINTEXT_KEYS.forEach((key, index) => {
    const raw = snapshotValues[index];
    if (raw !== null) snapshots.set(key, raw);
  });
  return (key) => {
    if (LEGACY_PII_PLAINTEXT_KEYS.includes(key as LegacyPiiPlaintextKey)) {
      return snapshots.get(key as LegacyPiiPlaintextKey) ?? null;
    }
    return guardedStorage.getItem(key);
  };
}

/**
 * Fetches the source only when enabled. An unavailable desktop source never
 * falls through to a local-only empty report.
 */
export function useLegacyPiiRead(enabled = true): LegacyPiiReadLoad {
  const [source, setSource] = useState<LegacyPiiReadLoad>({ status: "idle" });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchDesktopLegacyPiiRows()
      .then((fetched) => {
        if (cancelled) return;
        if (fetched.status === "unavailable") {
          setSource({ status: "unavailable", reason: fetched.reason });
          return;
        }
        if (fetched.status === "not_applicable") {
          void readWebLegacyPiiSnapshots()
            .then((read) => {
              if (!cancelled) setSource({ status: "ready", read });
            })
            .catch(() => {
              if (!cancelled) {
                setSource({
                  status: "unavailable",
                  reason: "legacy_source_unavailable",
                });
              }
            });
          return;
        }
        const rows = fetched.status === "available" ? fetched.rows : null;
        setSource({
          status: "ready",
          read: mergeLegacyPiiRead((key) => guardedStorage.getItem(key), rows),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setSource({
            status: "unavailable",
            reason: "legacy_source_unavailable",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  if (!enabled) return { status: "idle" };
  return source.status === "idle" ? { status: "loading" } : source;
}

/** The value-free residue report, available only after its source is resolved. */
export function useLegacyPiiResidue(enabled = true): LegacyPiiResidueLoad {
  const source = useLegacyPiiRead(enabled);
  const report = useMemo(
    () =>
      source.status === "ready" ? detectLegacyPlaintextPii(source.read) : null,
    [source],
  );
  if (source.status !== "ready") return source;
  if (report === null) return { status: "loading" };
  return { status: "ready", report };
}
