/**
 * The desktop-aware, value-free disclosure of the legacy PII residue.
 *
 * A thin React wrapper over `getLegacyPiiDisclosure` that feeds it the
 * desktop-aware reader. Stable Web reads the exact migration snapshots from
 * IndexedDB; Desktop reads its legacy rows from SQLite.
 *
 * `enabled: false` skips the derivation entirely and returns `null` — the panel
 * uses that when a caller injects its own disclosure, so an injected test value
 * never triggers a live read.
 */

import { useMemo } from "react";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { LEGACY_PII_PLAINTEXT_KEYS } from "@/shared/lib/legacyPiiPlaintext";
import { ManifestError } from "@/shared/lib/manifestGate";
import {
  getLegacyPiiDisclosure,
  type LegacyPiiDisclosure,
} from "@/shared/lib/migration/legacyPiiDisclosure";
import { useLegacyPiiRead } from "@/shared/hooks/useLegacyPiiResidue";

export type LegacyPiiDisclosureLoad =
  | { status: "idle" | "loading" }
  | { status: "ready"; disclosure: LegacyPiiDisclosure }
  | { status: "unavailable"; reason: string };

/** The live disclosure state; it is fetched only after an explicit request. */
export function useLegacyPiiDisclosure(
  enabled = false,
): LegacyPiiDisclosureLoad {
  // Stable Web's exact legacy values live only in the IndexedDB migration
  // snapshots. Reuse the desktop-aware reader so a missing/corrupt database is
  // unavailable instead of silently falling back to blocked localStorage keys.
  const source = useLegacyPiiRead(enabled && !isBetaChannel);
  const disclosure = useMemo(
    () =>
      source.status === "ready"
        ? getLegacyPiiDisclosure({
            read: (key) => {
              try {
                return source.read(key);
              } catch (error) {
                // Legacy marker keys may no longer be in the current storage
                // manifest. Their absence is not a source-read fallback: the
                // three PII keys above are exclusively served from snapshots,
                // whose read failures keep `source` unavailable.
                if (
                  error instanceof ManifestError &&
                  !LEGACY_PII_PLAINTEXT_KEYS.includes(
                    key as (typeof LEGACY_PII_PLAINTEXT_KEYS)[number],
                  )
                ) {
                  return null;
                }
                throw error;
              }
            },
          })
        : null,
    [source],
  );

  if (!enabled) return { status: "idle" };
  if (isBetaChannel) {
    return { status: "unavailable", reason: "legacy_inspection_retired" };
  }
  if (source.status !== "ready") {
    return source.status === "idle" ? { status: "loading" } : source;
  }
  return disclosure ? { status: "ready", disclosure } : { status: "loading" };
}
