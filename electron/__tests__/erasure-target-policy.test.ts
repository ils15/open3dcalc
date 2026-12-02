/** @vitest-environment node */

import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  deriveDesktopErasurePolicy,
  getDesktopErasurePolicy,
  validateDesktopPiiTargetPlan,
} from "../erasurePolicy.js";
import { rendererReportAdapter } from "../erasureStores.js";
import { purgeRendererStores } from "../../src/shared/lib/erasureSaga/rendererSweep.js";
import { loadManifest } from "../../src/shared/lib/dataManifest.js";
import { newPiiErasureTargets } from "../../src/shared/lib/localData/newPiiErasureJournal.js";
import { validateNewPiiErasureManifestCoverage } from "../newPiiErasure.js";
import fixture from "../../docs/privacy/SPEC-01-manifest-fixture.json";

afterEach(() => vi.unstubAllGlobals());

/**
 * Build a validated manifest index from the shipped fixture with extra
 * entries. The fixture is synthetic metadata (key NAMES and policy only), so
 * leveraging it keeps the test honest about the real shape without inventing
 * a parallel vocabulary.
 */
function manifestWith(
  extraKeys: unknown[],
  mutate?: (doc: Record<string, unknown>) => void,
) {
  const doc = structuredClone(fixture) as unknown as {
    keys: unknown[];
    [key: string]: unknown;
  };
  doc.keys.push(...extraKeys);
  mutate?.(doc as unknown as Record<string, unknown>);
  return loadManifest(doc);
}

const UNMAPPED_SQLITE_STORAGE_PII = {
  key: "storage_extra",
  surface: "sqlite_storage_table",
  platforms: ["electron"],
  class: "user_content",
  pii: true,
  persistence: "plaintext_allowed",
  sync: "never",
  export: "never",
  erasure: "erase_on_delete_all",
  retention: { policy: "user_controlled", max_days: 0 },
  purpose: "synthetic unmapped sqlite_storage_table PII entry",
  legal_basis: "consent",
  owner: "hermes",
  version: "1.0",
};

describe("desktop erasure target policy", () => {
  it("does not accept a renderer's empty report as main-process rescan proof", async () => {
    const adapter = rendererReportAdapter("localstorage", {
      purged: 4,
      remaining: [],
    });

    await expect(adapter.rescan()).rejects.toThrow(
      /independent.*verification/i,
    );
  });

  it("does not execute renderer deletion for a fabricated plan", async () => {
    const removeItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { removeItem } });

    await expect(
      purgeRendererStores({
        token: "synthetic-token",
        targets: [{ surface: "localStorage", id: "open3dcalc_customers_v1" }],
      }),
    ).rejects.toThrow(/unavailable/i);

    expect(removeItem).not.toHaveBeenCalled();
  });

  it("derives only manifest-declared Electron PII targets", () => {
    const policy = getDesktopErasurePolicy();

    expect(policy.targets).toEqual(
      expect.arrayContaining([
        { surface: "sqlite_domain_tables", id: "customers" },
        { surface: "sqlite_domain_tables", id: "quotes" },
        { surface: "sqlite_domain_tables", id: "quote_items" },
        { surface: "sqlite_domain_tables", id: "history_entries" },
        {
          surface: "sqlite_storage_table",
          id: "open3dcalc_pwless_customers_v1",
        },
        { surface: "sqlite_storage_table", id: "open3dcalc_pwless_quotes_v1" },
        { surface: "sqlite_storage_table", id: "open3dcalc_pwless_history_v1" },
      ]),
    );
    expect(
      policy.targets
        .filter((target) => target.surface === "sqlite_domain_tables")
        .map((target) => target.id)
        .sort(),
    ).toEqual([
      "customers",
      "history_entries",
      "legacy_residue",
      "pii_stage",
      "quote_items",
      "quotes",
    ]);
    expect(
      policy.targets.some((target) =>
        [
          "open3dcalc_legacy_keep_readonly_v1",
          "open3dcalc_legacy_pii_rehomed_v1",
          "open3dcalc_migration_done_v2",
        ].includes(target.id),
      ),
    ).toBe(false);
    expect(
      policy.targets.some((target) => target.id === "open3dcalc_consent_v1"),
    ).toBe(false);
    expect(
      policy.targets.some((target) => target.surface === "cache_api"),
    ).toBe(false);
  });

  it("maps the exact v1.14 renderer keys and approved file patterns, excluding user backups", () => {
    const policy = getDesktopErasurePolicy();
    expect(
      policy.targets
        .filter((target) => target.surface === "localStorage")
        .map((target) => target.id)
        .sort(),
    ).toEqual([
      "open3dcalc_customers_v1",
      "open3dcalc_history_v2",
      "open3dcalc_quotes_v1",
    ]);
    expect(
      policy.targets
        .filter((target) => target.surface === "app_owned_file_pattern")
        .map((target) => target.id)
        .sort(),
    ).toEqual([
      "userData/.open3dcalc-import-<timestamp>.tmp",
      "userData/erasure/erasure-snapshots/snapshot-<uuid>.bin",
      "userData/erasure/erasure-snapshots/snapshot-<uuid>.meta.json",
      "userData/new-pii-erasure-snapshot.json",
      "userData/new-pii-erasure-snapshot.json.tmp-<pid>",
    ]);
    expect(policy.approvedExclusions).toEqual([
      {
        manifestKey: "appdata_diagnostic_backup",
        surface: "appdata_files",
        reason: "user_selected_external_path",
      },
    ]);
    expect(
      policy.targets.some(
        (target) => target.id === "appdata_diagnostic_backup",
      ),
    ).toBe(false);
    const stagingMatcher = fs
      .readFileSync(path.resolve("electron/newPiiErasure.ts"), "utf8")
      .match(/const IMPORT_STAGE_NAME = (\/[^\n]+\/);/)?.[1];
    expect(stagingMatcher).toBe("/^\\.open3dcalc-import-\\d+\\.tmp$/");
    expect(
      policy.approvedProtocolTargets
        .map((target) => `${target.surface}:${target.id}`)
        .sort(),
    ).toEqual(
      [
        "sqlite_storage_table:open3dcalc_consent_v1",
        "sqlite_storage_table:open3dcalc_customers_v1",
        "sqlite_storage_table:open3dcalc_history_v2",
        "sqlite_storage_table:open3dcalc_migration_done_v2",
        "sqlite_storage_table:open3dcalc_quotes_v1",
      ].sort(),
    );

    const rendererSource = fs.readFileSync(
      path.resolve("src/platform/desktop/newPiiErasureRenderer.ts"),
      "utf8",
    );
    const rendererKeyBlock = rendererSource.match(
      /const LEGACY_DESKTOP_LOCAL_STORAGE_PII_KEYS = \[([\s\S]*?)\] as const/,
    )?.[1];
    expect(rendererKeyBlock).toBeDefined();
    expect(
      [...rendererKeyBlock!.matchAll(/"([^"]+)"/g)]
        .map((match) => match[1])
        .sort(),
    ).toEqual(
      policy.targets
        .filter((target) => target.surface === "localStorage")
        .map((target) => target.id)
        .sort(),
    );
  });

  it("enables shipped erasure only when all six tables and mapped surfaces match", () => {
    const policy = getDesktopErasurePolicy();
    expect(policy.available).toBe(true);
    expect(policy.blockerCodes).toEqual([]);
    expect(
      policy.targets
        .filter((target) => target.surface === "sqlite_domain_tables")
        .map((target) => target.id)
        .sort(),
    ).toEqual([
      "customers",
      "history_entries",
      "legacy_residue",
      "pii_stage",
      "quote_items",
      "quotes",
    ]);
    expect(
      validateNewPiiErasureManifestCoverage(newPiiErasureTargets(), policy),
    ).toEqual({ available: true, blockerCodes: [] });
    expect(
      validateNewPiiErasureManifestCoverage(
        newPiiErasureTargets().slice(1),
        policy,
      ),
    ).toEqual({ available: false, blockerCodes: ["plan_refused"] });
  });

  it("derives the complete exact target plan from a synthetic manifest", () => {
    const policy = deriveDesktopErasurePolicy(
      loadManifest(structuredClone(fixture)),
    );
    expect(policy.available).toBe(true);
    expect(policy.blockerCodes).toEqual([]);
    expect(
      policy.targets
        .filter((target) => target.surface === "sqlite_domain_tables")
        .map((target) => target.id)
        .sort(),
    ).toEqual([
      "customers",
      "history_entries",
      "legacy_residue",
      "pii_stage",
      "quote_items",
      "quotes",
    ]);
    expect(
      validateNewPiiErasureManifestCoverage(newPiiErasureTargets(), policy),
    ).toEqual({ available: true, blockerCodes: [] });
  });

  it("uses Electron SQLite destinations and never treats Web IndexedDB as a Desktop target", () => {
    const policy = getDesktopErasurePolicy();
    const sqliteStorageIds = policy.targets
      .filter((target) => target.surface === "sqlite_storage_table")
      .map((target) => target.id)
      .sort();

    expect(sqliteStorageIds).toEqual([
      "open3dcalc_pwless_customers_v1",
      "open3dcalc_pwless_history_v1",
      "open3dcalc_pwless_quotes_v1",
    ]);
    expect(
      policy.targets.some((target) =>
        [
          "open3dcalc-web-pii-v1/customers",
          "open3dcalc-web-pii-v1/quotes",
          "open3dcalc-web-pii-v1/history",
        ].includes(target.id),
      ),
    ).toBe(false);
    expect(
      policy.targets.some((target) => target.surface === "indexeddb"),
    ).toBe(false);
  });

  it("rejects unknown, non-PII, duplicate, and mixed-surface target plans", () => {
    const policy = getDesktopErasurePolicy();
    const allowed = policy.targets;

    expect(validateDesktopPiiTargetPlan(allowed)).toBe(true);
    expect(
      validateDesktopPiiTargetPlan([
        ...allowed,
        { surface: "localStorage", id: "third_party_analytics" },
      ]),
    ).toBe(false);
    expect(
      validateDesktopPiiTargetPlan([
        ...allowed,
        { surface: "localStorage", id: "open3dcalc_consent_v1" },
      ]),
    ).toBe(false);
    expect(
      validateDesktopPiiTargetPlan([
        ...allowed,
        { surface: "cache_api", id: "all-caches" },
      ]),
    ).toBe(false);
    expect(validateDesktopPiiTargetPlan(allowed.slice(1))).toBe(false);
    expect(validateDesktopPiiTargetPlan([...allowed, allowed[0]])).toBe(false);
  });

  it("keeps delete-all unavailable while the shipped manifest omits approved residual tables", () => {
    const policy = deriveDesktopErasurePolicy(
      manifestWith([], (doc) => {
        const keys = doc.keys as Array<Record<string, unknown>>;
        doc.keys = keys.filter(
          (entry) =>
            !["pii_stage", "legacy_residue"].includes(String(entry.key)),
        );
      }),
    );

    expect(policy.available).toBe(false);
    expect(policy.blockerCodes).toContain("manifest_code_mismatch");
  });

  it("refuses ANY unmapped sqlite_storage_table PII entry and never authorizes its id", () => {
    const policy = deriveDesktopErasurePolicy(
      manifestWith([UNMAPPED_SQLITE_STORAGE_PII]),
    );

    // The unmapped entry is a fail-closed blocker, not a silent omission.
    expect(policy.available).toBe(false);
    expect(policy.blockerCodes).toContain("unmapped_pii_target");
    // It is never mapped to a target, so no plan can carry it.
    expect(
      policy.targets.some(
        (target) =>
          target.surface === "sqlite_storage_table" &&
          target.id === "storage_extra",
      ),
    ).toBe(false);
    // An exact-match plan is still rejected once availability is false by the
    // authorization barrier; and widening to the unmapped id can never match.
    expect(
      validateDesktopPiiTargetPlan(
        [
          ...policy.targets,
          { surface: "sqlite_storage_table", id: "storage_extra" },
        ],
        policy.targets,
      ),
    ).toBe(false);
  });

  it("keeps erasure unavailable for an unrepresented additional file PII category", () => {
    const unknownFileCategory = {
      ...UNMAPPED_SQLITE_STORAGE_PII,
      key: "unmapped_temp_staging",
      surface: "temp_staging",
    };
    const policy = deriveDesktopErasurePolicy(
      manifestWith([unknownFileCategory]),
    );

    expect(policy.available).toBe(false);
    expect(policy.blockerCodes).toContain("unsupported_pii_surface");
    expect(
      policy.targets.some((target) => target.id === "unmapped_temp_staging"),
    ).toBe(false);
  });

  it("requires the declared diagnostic-backup exclusion and never targets its user-selected path", () => {
    const valid = getDesktopErasurePolicy();
    expect(valid.approvedExclusions).toEqual([
      {
        manifestKey: "appdata_diagnostic_backup",
        surface: "appdata_files",
        reason: "user_selected_external_path",
      },
    ]);
    expect(
      valid.targets.some((target) => target.id === "appdata_diagnostic_backup"),
    ).toBe(false);

    const missing = deriveDesktopErasurePolicy(
      manifestWith([], (doc) => {
        doc.keys = (doc.keys as Array<Record<string, unknown>>).filter(
          (entry) => entry.key !== "appdata_diagnostic_backup",
        );
      }),
    );
    expect(missing.available).toBe(false);
    expect(missing.blockerCodes).toContain("manifest_code_mismatch");

    const changedSurface = deriveDesktopErasurePolicy(
      manifestWith([], (doc) => {
        const backup = (doc.keys as Array<Record<string, unknown>>).find(
          (entry) => entry.key === "appdata_diagnostic_backup",
        );
        if (backup) backup.surface = "temp_staging";
      }),
    );
    expect(changedSurface.available).toBe(false);
    expect(changedSurface.blockerCodes).toContain("manifest_code_mismatch");
  });

  it("maps sqlite_storage_table PII only through the explicit `storage` mirror", () => {
    const policy = deriveDesktopErasurePolicy(
      loadManifest(structuredClone(fixture)),
    );

    // The table marker expands only to exact Electron SQLite destination keys.
    expect(policy.targets).toContainEqual({
      surface: "sqlite_storage_table",
      id: "open3dcalc_pwless_customers_v1",
    });
    expect(
      policy.targets
        .filter((target) => target.surface === "sqlite_storage_table")
        .every((target) => target.id.startsWith("open3dcalc_pwless_")),
    ).toBe(true);
  });

  it("flags a missing storage mirror as a manifest/code mismatch", () => {
    // Rename the sole table-level declaration so the explicit mirror has no
    // storage-table authorization.
    const policy = deriveDesktopErasurePolicy(
      manifestWith([], (doc) => {
        const keys = doc.keys as Array<Record<string, unknown>>;
        const storage = keys.find((entry) => entry.key === "storage");
        if (storage) storage.key = "storage_renamed";
      }),
    );

    expect(policy.available).toBe(false);
    // The renamed key is itself unmapped, and the mirror has no source.
    expect(policy.blockerCodes).toContain("unmapped_pii_target");
    expect(policy.blockerCodes).toContain("manifest_code_mismatch");
  });
});
