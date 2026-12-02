/**
 * Exact, manifest-derived Electron PII target inventory for delete-all.
 *
 * This deliberately does not infer targets from prefixes, physical files, or
 * whole browser stores. If a declared Electron PII surface cannot be mapped
 * to a PII-only target, the delete-all control stays unavailable.
 */

import type {
  ManifestEntry,
  ManifestIndex,
  PlatformDestination,
} from "../src/shared/lib/dataManifest.js";
import { PII_ERASURE_TABLES } from "./piiDomainTables.js";
import { loadManifestFromDisk } from "./manifestSource.js";
import {
  DESKTOP_CONSENT_STORAGE_KEY,
  DESKTOP_LEGACY_PII_STORAGE_KEYS,
  DESKTOP_PII_FILE_TARGET_IDS,
} from "../src/shared/lib/localData/newPiiErasureJournal.js";

export type DesktopPiiTargetSurface =
  | "localStorage"
  | "sqlite_domain_tables"
  | "sqlite_storage_table"
  | "app_owned_file_pattern";

export interface DesktopPiiTarget {
  surface: DesktopPiiTargetSurface;
  id: string;
}

export interface DesktopErasurePolicy {
  available: boolean;
  blockerCodes: string[];
  targets: DesktopPiiTarget[];
  approvedProtocolTargets: DesktopPiiTarget[];
  approvedExclusions: DesktopErasureExclusion[];
}

export interface DesktopErasureExclusion {
  manifestKey: "appdata_diagnostic_backup";
  surface: "appdata_files";
  reason: "user_selected_external_path";
}

const PII_ERASURE = "erase_on_delete_all";
const TARGET_SURFACES = new Set<DesktopPiiTargetSurface>([
  "localStorage",
  "sqlite_domain_tables",
  "sqlite_storage_table",
  "app_owned_file_pattern",
]);

/** Historical v1.14 renderer stores; these are not Web-origin targets. */
export const ELECTRON_LOCALSTORAGE_PII_KEYS: readonly string[] = [
  "open3dcalc_customers_v1",
  "open3dcalc_quotes_v1",
  "open3dcalc_history_v2",
];

const ELECTRON_LOCALSTORAGE_SQLITE_MIRRORS: Readonly<Record<string, string>> = {
  open3dcalc_customers_v1: "open3dcalc_pwless_customers_v1",
  open3dcalc_quotes_v1: "open3dcalc_pwless_quotes_v1",
  open3dcalc_history_v2: "open3dcalc_pwless_history_v1",
};

const IMPORT_STAGING_TARGET =
  "userData/.open3dcalc-import-<timestamp>.tmp" as const;

const SNAPSHOT_TARGETS = [
  "userData/new-pii-erasure-snapshot.json",
  "userData/new-pii-erasure-snapshot.json.tmp-<pid>",
  "userData/erasure/erasure-snapshots/snapshot-<uuid>.bin",
  "userData/erasure/erasure-snapshots/snapshot-<uuid>.meta.json",
] as const;

const APPROVED_FILE_TARGET_IDS: ReadonlySet<string> = new Set(
  DESKTOP_PII_FILE_TARGET_IDS,
);

const APPROVED_EXCLUSIONS: DesktopErasureExclusion[] = [
  {
    manifestKey: "appdata_diagnostic_backup",
    surface: "appdata_files",
    reason: "user_selected_external_path",
  },
];

/**
 * Exact historical SQLite rows retained by the Desktop erasure protocol, plus
 * the consent receipt that must be removed last. These are static targets from
 * the journal contract, never inferred from a table scan or a user path.
 */
const APPROVED_PROTOCOL_TARGETS: DesktopPiiTarget[] = [
  ...DESKTOP_LEGACY_PII_STORAGE_KEYS.map((id) => ({
    surface: "sqlite_storage_table" as const,
    id,
  })),
  {
    surface: "sqlite_storage_table",
    id: DESKTOP_CONSENT_STORAGE_KEY,
  },
];

/**
 * The ONLY mappings a manifest-declared `sqlite_storage_table` PII entry may
 * use to authorize deletion.
 *
 * A `sqlite_storage_table` entry names a whole key/value table, so its rows are
 * not PII by construction — only the rows mirroring a declared PII key are.
 * Deriving the target set implicitly from "there is some storage entry" is the
 * defect this map closes: a second, undeclared `sqlite_storage_table` PII entry
 * would be silently omitted from the target plan, and the saga would commit a
 * "complete" erase that never touched it. Registering a mapping here is a
 * privacy-contract change, not a refactor: the entry must expand to exact,
 * enumerable targets.
 */
type SqliteStoragePiiMapping =
  | { kind: "mirror_of_electron_storage_pii" }
  | { kind: "exact_row_ids"; ids: readonly string[] };

const SQLITE_STORAGE_PII_MAPPINGS: ReadonlyMap<
  string,
  SqliteStoragePiiMapping
> = new Map<string, SqliteStoragePiiMapping>([
  // The `storage` entry describes the physical key/value table, not one row.
  // Its PII rows are exactly the Electron SQLite destinations declared by
  // the logical PII entries in platform_destinations.
  ["storage", { kind: "mirror_of_electron_storage_pii" }],
]);

const FILE_PATTERN_MAPPINGS: ReadonlyMap<string, readonly string[]> = new Map<
  string,
  readonly string[]
>([
  ["appdata_temp_staging", [IMPORT_STAGING_TARGET]],
  ["erasure_snapshots", SNAPSHOT_TARGETS],
]);

/** Resolve the physical Electron destination, never the logical surface label. */
function electronDestination(entry: ManifestEntry): PlatformDestination | null {
  if (entry.platform_destinations !== undefined) {
    const destinations = entry.platform_destinations.filter(
      (destination) => destination.platform === "electron",
    );
    return destinations.length === 1 ? destinations[0] : null;
  }
  return {
    platform: "electron",
    key: entry.key,
    surface: entry.surface,
  };
}

function isElectronPii(entry: ManifestEntry): boolean {
  return (
    entry.platforms.includes("electron") &&
    entry.pii &&
    entry.erasure === PII_ERASURE
  );
}

function isApprovedDiagnosticBackupExclusion(
  entry: ManifestEntry | undefined,
): boolean {
  if (!entry) return false;
  const destination = electronDestination(entry);
  return (
    entry.key === "appdata_diagnostic_backup" &&
    entry.surface === "appdata_files" &&
    entry.platforms.length === 1 &&
    entry.platforms[0] === "electron" &&
    entry.class === "diagnostic" &&
    entry.pii &&
    entry.persistence === "plaintext_allowed" &&
    entry.export === "diagnostic_only" &&
    entry.erasure === PII_ERASURE &&
    /user[- ]chosen path/i.test(entry.purpose) &&
    /excluded from desktop delete-all/i.test(entry.purpose) &&
    destination?.key === "appdata_diagnostic_backup" &&
    destination.surface === "appdata_files"
  );
}

function targetOrder(a: DesktopPiiTarget, b: DesktopPiiTarget): number {
  return a.surface.localeCompare(b.surface) || a.id.localeCompare(b.id);
}

/**
 * Derive the exact, manifest-only Electron PII target inventory. Pure over an
 * already-validated index so a synthetic manifest can prove the fail-closed
 * rules without touching the shipped fixture.
 */
export function deriveDesktopErasurePolicy(
  manifest: ManifestIndex,
): DesktopErasurePolicy {
  const entries = [...manifest.values()];
  const piiEntries = entries.filter(isElectronPii);
  const blockerCodes = new Set<string>();
  const targets: DesktopPiiTarget[] = [];
  const localStoragePiiKeys: string[] = [];
  const sqliteStoragePiiKeys: string[] = [];
  const declaredTables: string[] = [];
  const storageEntries: ManifestEntry[] = [];
  const declaredLegacyLocalStorage = new Set<string>();

  // This category is deliberately outside deletion scope because users choose
  // its destination. Require the manifest to declare that exclusion truthfully
  // so a missing or drifted entry cannot silently disappear from coverage.
  if (
    !isApprovedDiagnosticBackupExclusion(
      manifest.get("appdata_diagnostic_backup"),
    )
  ) {
    blockerCodes.add("manifest_code_mismatch");
  }

  for (const entry of piiEntries) {
    const destination = electronDestination(entry);
    if (!destination) {
      blockerCodes.add("missing_electron_destination");
      continue;
    }

    if (
      entry.key === "appdata_diagnostic_backup" &&
      destination.surface === "appdata_files" &&
      destination.key === "appdata_diagnostic_backup"
    ) {
      continue;
    }

    const filePatternTargets = FILE_PATTERN_MAPPINGS.get(entry.key);
    if (filePatternTargets) {
      const expectedSurface =
        entry.key === "appdata_temp_staging" ? "temp_staging" : "snapshots";
      if (
        destination.surface !== expectedSurface ||
        destination.key !== entry.key ||
        filePatternTargets.some((id) => !APPROVED_FILE_TARGET_IDS.has(id))
      ) {
        blockerCodes.add("manifest_code_mismatch");
        continue;
      }
      for (const id of filePatternTargets) {
        targets.push({ surface: "app_owned_file_pattern", id });
      }
      continue;
    }

    if (
      destination.surface === "temp_staging" ||
      destination.surface === "snapshots" ||
      destination.surface === "appdata_files"
    ) {
      blockerCodes.add("unsupported_pii_surface");
      continue;
    }

    if (!TARGET_SURFACES.has(destination.surface as DesktopPiiTargetSurface)) {
      blockerCodes.add("unsupported_pii_surface");
      continue;
    }

    if (destination.surface === "localStorage") {
      localStoragePiiKeys.push(destination.key);
      targets.push({ surface: "localStorage", id: destination.key });
    } else if (destination.surface === "sqlite_domain_tables") {
      declaredTables.push(destination.key);
      targets.push({ surface: "sqlite_domain_tables", id: destination.key });
    } else if (destination.surface === "sqlite_storage_table") {
      const expectedMirror = ELECTRON_LOCALSTORAGE_SQLITE_MIRRORS[entry.key];
      if (expectedMirror) {
        if (destination.key !== expectedMirror) {
          blockerCodes.add("manifest_code_mismatch");
          continue;
        }
        declaredLegacyLocalStorage.add(entry.key);
        targets.push({ surface: "localStorage", id: entry.key });
      }
      // `storage` is a table-level declaration and must go through its
      // explicit row-mapping below. Other entries are exact row destinations
      // only when the manifest provides a platform-specific physical key.
      if (entry.key === "storage" && destination.key === "storage") {
        storageEntries.push(entry);
      } else if (
        entry.platform_destinations?.some(
          (item) => item.platform === "electron",
        )
      ) {
        sqliteStoragePiiKeys.push(destination.key);
      } else {
        const mapping = SQLITE_STORAGE_PII_MAPPINGS.get(entry.key);
        if (!mapping) {
          blockerCodes.add("unmapped_pii_target");
        } else {
          storageEntries.push(entry);
        }
      }
    }
  }

  if (
    declaredLegacyLocalStorage.size !== ELECTRON_LOCALSTORAGE_PII_KEYS.length ||
    ELECTRON_LOCALSTORAGE_PII_KEYS.some(
      (key) => !declaredLegacyLocalStorage.has(key),
    )
  ) {
    blockerCodes.add("manifest_code_mismatch");
  }

  let hasStorageMirror = false;
  for (const entry of storageEntries) {
    const mapping = SQLITE_STORAGE_PII_MAPPINGS.get(entry.key);
    if (!mapping) {
      blockerCodes.add("unmapped_pii_target");
      continue;
    }
    if (mapping.kind === "mirror_of_electron_storage_pii") {
      hasStorageMirror = true;
      for (const key of [...localStoragePiiKeys, ...sqliteStoragePiiKeys]) {
        targets.push({ surface: "sqlite_storage_table", id: key });
      }
    } else {
      for (const id of mapping.ids) {
        targets.push({ surface: "sqlite_storage_table", id });
      }
    }
  }
  if (
    (localStoragePiiKeys.length > 0 || sqliteStoragePiiKeys.length > 0) &&
    !hasStorageMirror
  ) {
    blockerCodes.add("manifest_code_mismatch");
  }

  declaredTables.sort();
  const implementedTables = [...PII_ERASURE_TABLES].sort();
  if (
    declaredTables.length !== implementedTables.length ||
    declaredTables.some((table, index) => table !== implementedTables[index])
  ) {
    blockerCodes.add("manifest_code_mismatch");
  }

  targets.sort(targetOrder);
  return {
    available: blockerCodes.size === 0,
    blockerCodes: [...blockerCodes].sort(),
    targets,
    approvedProtocolTargets: APPROVED_PROTOCOL_TARGETS.map((target) => ({
      ...target,
    })),
    approvedExclusions: APPROVED_EXCLUSIONS.map((exclusion) => ({
      ...exclusion,
    })),
  };
}

/** Return the exact identifiers the manifest classifies as Electron PII. */
export function getDesktopErasurePolicy(): DesktopErasurePolicy {
  return deriveDesktopErasurePolicy(loadManifestFromDisk());
}

/** Accept only the complete, exact, manifest-derived PII target plan. */
export function validateDesktopPiiTargetPlan(
  candidate: unknown,
  expected: readonly DesktopPiiTarget[] = getDesktopErasurePolicy().targets,
): candidate is DesktopPiiTarget[] {
  if (!Array.isArray(candidate)) return false;
  const normalized: DesktopPiiTarget[] = [];
  for (const item of candidate) {
    if (
      typeof item !== "object" ||
      item === null ||
      Array.isArray(item) ||
      Object.keys(item).length !== 2 ||
      typeof (item as Record<string, unknown>).surface !== "string" ||
      !TARGET_SURFACES.has(
        (item as Record<string, unknown>).surface as DesktopPiiTargetSurface,
      ) ||
      typeof (item as Record<string, unknown>).id !== "string" ||
      (item as Record<string, unknown>).id === ""
    ) {
      return false;
    }
    normalized.push({
      surface: (item as DesktopPiiTarget).surface,
      id: (item as DesktopPiiTarget).id,
    });
  }
  if (
    new Set(normalized.map(({ surface, id }) => `${surface}\0${id}`)).size !==
    normalized.length
  ) {
    return false;
  }
  const actual = normalized.sort(targetOrder);
  const approved = [...expected].sort(targetOrder);
  return (
    actual.length === approved.length &&
    actual.every(
      (target, index) =>
        target.surface === approved[index].surface &&
        target.id === approved[index].id,
    )
  );
}

/**
 * Fail closed until both exact-scope deletion and its durable one-use protocol
 * are implemented. A future manifest change alone must never re-enable purge.
 */
export function assertDesktopErasureUnavailable(): never {
  throw new Error(
    "Desktop delete-all is unavailable: exact PII-only targets cannot be verified",
  );
}
