/** @vitest-environment node */

/**
 * Exact new-namespace delete-all — RED-first contracts for:
 *
 *  1. the durable, PII-free journal persisted BEFORE any purge,
 *  2. the one-use, expiring nonce bound to operation/profile/exact 3 targets,
 *  3. the exact three-row purge via the dedicated helpers (no broad adapter),
 *  4. the trusted-process rescan postcondition (never a renderer report),
 *  5. idempotent retry, snapshot retention, and the fail-closed lock,
 *  6. unknown/mixed/legacy targets failing closed before any delete.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  claimNewPiiErasure,
  createNewPiiErasureProfileBinding,
  finalizeNewPiiErasure,
  loadNewPiiErasureJournal,
  newPiiErasureJournalPath,
  newPiiErasureLocksPii,
  newPiiErasureSnapshotPath,
  newPiiErasureStatus,
  NewPiiErasureRefusedError,
  protectDiagnosticExportPath,
  requestNewPiiErasure,
  resumeNewPiiErasure,
  runNewPiiErasure,
  validateNewPiiErasureManifestCoverage,
} from "../newPiiErasure.js";
import { NEW_PII_STORAGE_KEYS } from "../../src/shared/lib/localData/newPiiNamespace.js";
import { newPiiErasureTargets } from "../../src/shared/lib/localData/newPiiErasureJournal.js";
import { buildStorePlan } from "../../src/shared/lib/erasureSaga/types.js";

const syntheticPolicy = vi.hoisted(() => ({
  available: true,
  blockerCodes: [] as string[],
  targets: [
    { surface: "sqlite_domain_tables", id: "customers" },
    { surface: "sqlite_domain_tables", id: "quotes" },
    { surface: "sqlite_domain_tables", id: "quote_items" },
    { surface: "sqlite_domain_tables", id: "history_entries" },
    { surface: "sqlite_domain_tables", id: "pii_stage" },
    { surface: "sqlite_domain_tables", id: "legacy_residue" },
    {
      surface: "sqlite_storage_table",
      id: "open3dcalc_pwless_customers_v1",
    },
    { surface: "sqlite_storage_table", id: "open3dcalc_pwless_quotes_v1" },
    { surface: "sqlite_storage_table", id: "open3dcalc_pwless_history_v1" },
    { surface: "localStorage", id: "open3dcalc_customers_v1" },
    { surface: "localStorage", id: "open3dcalc_quotes_v1" },
    { surface: "localStorage", id: "open3dcalc_history_v2" },
    {
      surface: "app_owned_file_pattern",
      id: "userData/new-pii-erasure-snapshot.json",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/new-pii-erasure-snapshot.json.tmp-<pid>",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/erasure/erasure-snapshots/snapshot-<uuid>.bin",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/erasure/erasure-snapshots/snapshot-<uuid>.meta.json",
    },
    {
      surface: "app_owned_file_pattern",
      id: "userData/.open3dcalc-import-<timestamp>.tmp",
    },
  ],
  approvedProtocolTargets: [
    { surface: "sqlite_storage_table", id: "open3dcalc_customers_v1" },
    { surface: "sqlite_storage_table", id: "open3dcalc_quotes_v1" },
    { surface: "sqlite_storage_table", id: "open3dcalc_history_v2" },
    { surface: "sqlite_storage_table", id: "open3dcalc_migration_done_v2" },
    { surface: "sqlite_storage_table", id: "open3dcalc_consent_v1" },
  ],
  approvedExclusions: [
    {
      manifestKey: "appdata_diagnostic_backup",
      surface: "appdata_files",
      reason: "user_selected_external_path",
    },
  ],
}));

vi.mock("../erasurePolicy.js", () => ({
  ELECTRON_LOCALSTORAGE_PII_KEYS: [
    "open3dcalc_customers_v1",
    "open3dcalc_quotes_v1",
    "open3dcalc_history_v2",
  ],
  getDesktopErasurePolicy: () => syntheticPolicy,
  validateDesktopPiiTargetPlan: (candidate: unknown, expected: unknown) => {
    if (!Array.isArray(candidate) || !Array.isArray(expected)) return false;
    const key = (target: unknown) => JSON.stringify(target);
    return (
      candidate.length === expected.length &&
      [...candidate].map(key).sort().join("\n") ===
        [...expected].map(key).sort().join("\n")
    );
  },
}));

const [CUSTOMERS, QUOTES, HISTORY] = NEW_PII_STORAGE_KEYS;
const PLAINTEXT_ENVELOPE = JSON.stringify({
  state: { records: [{ id: "synthetic-row" }] },
  version: 1,
});
const PROFILE = "a".repeat(64);

let dir: string;

function makeDatabase(
  seed: Array<[string, string]> = [],
  options: {
    deleteNoop?: boolean;
    failTableScan?: boolean;
    failFinalRescan?: boolean;
  } = {},
) {
  const rows = new Map<string, string>(seed);
  const tableRows = new Map<string, number>([
    ["customers", 1],
    ["quotes", 1],
    ["quote_items", 1],
    ["history_entries", 1],
    ["pii_stage", 1],
    ["legacy_residue", 1],
  ]);
  const calls = {
    prepare: [] as string[],
    run: 0,
    rescans: 0,
    storageScans: 0,
    tableScans: 0,
    actions: [] as string[],
    receiptDeleteObservations: [] as Array<{
      storageScans: number;
      tableScans: number;
      consentPresent: boolean;
      journalState: string | null;
    }>,
  };
  const db = {
    prepare(sql: string) {
      calls.prepare.push(sql);
      return {
        get(...params: unknown[]) {
          if (sql.includes("sqlite_master")) {
            calls.rescans++;
            const name = String(params[0]);
            if (options.failTableScan && name === "customers") {
              throw new Error("synthetic schema read failure");
            }
            return name === "storage" || tableRows.has(name)
              ? { name }
              : undefined;
          }
          if (sql.includes("COUNT(*)")) {
            calls.tableScans++;
            const table = sql.match(/FROM (\w+)/)?.[1];
            return table ? { c: tableRows.get(table) ?? 0 } : undefined;
          }
          if (sql.includes("SELECT key FROM storage")) {
            calls.storageScans++;
            if (options.failFinalRescan && !rows.has("open3dcalc_consent_v1")) {
              throw new Error("synthetic post-receipt rescan failure");
            }
            const key = String(params[0]);
            return rows.has(key) ? { key } : undefined;
          }
          if (sql.includes("SELECT value, updated_at FROM storage")) {
            const key = String(params[0]);
            const value = rows.get(key);
            return value === undefined ? undefined : { value, updated_at: 1 };
          }
          const value = rows.get(String(params[0]));
          return value === undefined ? undefined : { value };
        },
        run(...params: unknown[]) {
          calls.run++;
          if (sql.includes("INSERT INTO storage")) {
            rows.set(String(params[0]), String(params[1]));
          } else if (sql.includes("DELETE FROM storage")) {
            calls.actions.push(`storage:${String(params[0])}`);
            if (params[0] === "open3dcalc_consent_v1") {
              const journalPath = newPiiErasureJournalPath(dir);
              const journal = fs.existsSync(journalPath)
                ? (JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
                    state?: unknown;
                  })
                : null;
              calls.receiptDeleteObservations.push({
                storageScans: calls.storageScans,
                tableScans: calls.tableScans,
                consentPresent: rows.has("open3dcalc_consent_v1"),
                journalState:
                  typeof journal?.state === "string" ? journal.state : null,
              });
            }
            if (!options.deleteNoop) rows.delete(String(params[0]));
          } else if (sql.startsWith("DELETE FROM ")) {
            const table = sql.match(/DELETE FROM (\w+)/)?.[1];
            if (table) {
              calls.actions.push(`table:${table}`);
              if (!options.deleteNoop) tableRows.set(table, 0);
            }
          }
          return undefined;
        },
        all() {
          return [...rows.keys()].sort().map((key) => ({ key }));
        },
      };
    },
    transaction(work: () => void) {
      const run = () => {
        const beforeRows = new Map(rows);
        const beforeTables = new Map(tableRows);
        try {
          work();
        } catch (error) {
          rows.clear();
          for (const [key, value] of beforeRows) rows.set(key, value);
          tableRows.clear();
          for (const [key, value] of beforeTables) tableRows.set(key, value);
          throw error;
        }
      };
      Object.assign(run, { immediate: run });
      return run;
    },
  };
  return { db, rows, tableRows, calls };
}

const seededRows = (): Array<[string, string]> => [
  [CUSTOMERS, PLAINTEXT_ENVELOPE],
  [QUOTES, PLAINTEXT_ENVELOPE],
  [HISTORY, PLAINTEXT_ENVELOPE],
  ["open3dcalc_customers_v1", "legacy-customers"],
  ["open3dcalc_quotes_v1", "legacy-quotes"],
  ["open3dcalc_history_v2", "legacy-history"],
  ["open3dcalc_migration_done_v2", "legacy-migration-history"],
  ["open3dcalc_consent_v1", "consent-receipt"],
  ["open3dcalc_settings_v2", "unrelated-preferences"],
];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "o3dc-newpii-erase-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("new-PII delete-all — durable one-use authorization", () => {
  it("fails closed when a manifest target drifts outside the approved plan", () => {
    const plan = newPiiErasureTargets();
    const driftedPolicy = {
      ...syntheticPolicy,
      targets: [
        ...syntheticPolicy.targets,
        { surface: "localStorage" as const, id: "synthetic-new-pii" },
      ],
    };
    expect(
      validateNewPiiErasureManifestCoverage(plan, driftedPolicy),
    ).toMatchObject({
      available: false,
      blockerCodes: ["manifest_target_mismatch"],
    });
  });

  it("persists a PII-free journal before any purge and issues an exact nonce", () => {
    const authorization = requestNewPiiErasure(
      dir,
      PROFILE,
      new Date("2026-10-07T00:00:00.000Z"),
    );
    expect(typeof authorization.token).toBe("string");
    expect(authorization.token.length).toBeGreaterThan(0);
    expect(authorization.targets.map((t) => t.id)).toEqual(
      expect.arrayContaining([CUSTOMERS, QUOTES, HISTORY]),
    );

    const file = newPiiErasureJournalPath(dir);
    expect(fs.existsSync(file)).toBe(true);
    const raw = fs.readFileSync(file, "utf8");
    expect(raw).not.toContain("Fernanda");
    expect(raw).not.toContain("customerSnapshot");

    const journal = loadNewPiiErasureJournal(dir);
    expect(journal?.state).toBe("pending");
    expect(journal?.claimed_nonce).toBeNull();
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("refuses authorization before creating a journal when directory fsync is unsupported", () => {
    const realFsync = fs.fsyncSync.bind(fs);
    const fsyncSpy = vi.spyOn(fs, "fsyncSync").mockImplementation((fd) => {
      if (fs.fstatSync(fd).isDirectory()) {
        throw Object.assign(
          new Error("synthetic unsupported directory fsync"),
          {
            code: "EINVAL",
          },
        );
      }
      return realFsync(fd);
    });

    try {
      expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
        active: false,
        available: false,
        blockerCodes: ["journal_durability_unavailable"],
      });
      expect(() => requestNewPiiErasure(dir, PROFILE)).toThrow(
        /journal_durability_unavailable/,
      );
    } finally {
      fsyncSpy.mockRestore();
    }

    expect(fs.existsSync(newPiiErasureJournalPath(dir))).toBe(false);
  });

  it("preflights start and resume before changing the journal or deleting rows", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    const journalPath = newPiiErasureJournalPath(dir);
    const journalBefore = fs.readFileSync(journalPath, "utf8");
    const realFsync = fs.fsyncSync.bind(fs);
    const fsyncSpy = vi.spyOn(fs, "fsyncSync").mockImplementation((fd) => {
      if (fs.fstatSync(fd).isDirectory()) {
        throw Object.assign(
          new Error("synthetic unsupported directory fsync"),
          {
            code: "EINVAL",
          },
        );
      }
      return realFsync(fd);
    });

    try {
      expect(() =>
        runNewPiiErasure(dir, db, token, new Date(), PROFILE),
      ).toThrow(/journal_durability_unavailable/);
      expect(() => resumeNewPiiErasure(dir, db, PROFILE)).toThrow(
        /journal_durability_unavailable/,
      );
    } finally {
      fsyncSpy.mockRestore();
    }

    expect(calls.actions).toEqual([]);
    expect(rows.get(CUSTOMERS)).toBe(PLAINTEXT_ENVELOPE);
    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(fs.readFileSync(journalPath, "utf8")).toBe(journalBefore);
    expect(newPiiErasureLocksPii(dir, PROFILE)).toBe(true);
  });

  it("is idempotent while a request is pending: same nonce, file not rewritten", () => {
    const first = requestNewPiiErasure(dir, PROFILE);
    const file = newPiiErasureJournalPath(dir);
    const before = fs.readFileSync(file, "utf8");
    const second = requestNewPiiErasure(dir, PROFILE);
    expect(second.token).toBe(first.token);
    expect(fs.readFileSync(file, "utf8")).toBe(before);
  });

  it("refuses a different profile while one request is in progress", () => {
    requestNewPiiErasure(dir, PROFILE);
    expect(() => requestNewPiiErasure(dir, "b".repeat(64))).toThrow(
      NewPiiErasureRefusedError,
    );
  });

  it("rejects a copied journal binding across two synthetic userData profiles", () => {
    const secondProfileDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "o3dc-newpii-profile-b-"),
    );
    try {
      const profileA = createNewPiiErasureProfileBinding(dir, "Open3DCalc");
      const profileB = createNewPiiErasureProfileBinding(
        secondProfileDir,
        "Open3DCalc",
      );
      expect(profileA).not.toBe(profileB);
      const authorization = requestNewPiiErasure(dir, profileA);
      fs.copyFileSync(
        newPiiErasureJournalPath(dir),
        newPiiErasureJournalPath(secondProfileDir),
      );
      expect(() =>
        claimNewPiiErasure(
          secondProfileDir,
          authorization.token,
          new Date(),
          profileB,
        ),
      ).toThrow(/binding_mismatch/);
      expect(newPiiErasureStatus(secondProfileDir, profileB)).toMatchObject({
        active: true,
        available: false,
        blockerCodes: ["binding_mismatch"],
      });
    } finally {
      fs.rmSync(secondProfileDir, { recursive: true, force: true });
    }
  });

  it("consumes a one-use claim and refuses a replay without touching the journal", () => {
    const { token } = requestNewPiiErasure(
      dir,
      PROFILE,
      new Date("2026-10-07T00:00:00.000Z"),
    );
    const file = newPiiErasureJournalPath(dir);
    const claimed = claimNewPiiErasure(
      dir,
      token,
      new Date("2026-10-07T00:05:00.000Z"),
      PROFILE,
    );
    expect(claimed.targets).toHaveLength(19);
    const afterClaim = fs.readFileSync(file, "utf8");

    const replay = claimNewPiiErasure(
      dir,
      token,
      new Date("2026-10-07T00:05:00.000Z"),
      PROFILE,
    );
    expect(replay.targets).toEqual(claimed.targets);
    expect(fs.readFileSync(file, "utf8")).toBe(afterClaim);
  });

  it("refuses an expired or wrongly-bound claim", () => {
    const { token } = requestNewPiiErasure(
      dir,
      PROFILE,
      new Date("2026-10-07T00:00:00.000Z"),
    );
    expect(() =>
      claimNewPiiErasure(
        dir,
        token,
        new Date("2026-10-07T02:00:00.000Z"),
        PROFILE,
      ),
    ).toThrow(/expired/);
    expect(() =>
      claimNewPiiErasure(
        dir,
        "not-the-token",
        new Date("2026-10-07T00:05:00.000Z"),
        PROFILE,
      ),
    ).toThrow(/binding_mismatch/);
  });

  it("renews an expired pending request with a fresh, usable nonce (no dead token)", () => {
    const first = requestNewPiiErasure(
      dir,
      PROFILE,
      new Date("2026-10-07T00:00:00.000Z"),
    );
    // Past the 10-minute TTL, re-requesting must NOT hand back the dead token:
    // that deadlock is the defect. It issues a fresh nonce + expiry instead.
    const renewedAt = new Date("2026-10-07T02:00:00.000Z");
    const renewed = requestNewPiiErasure(dir, PROFILE, renewedAt);
    expect(renewed.token).not.toBe(first.token);
    expect(renewed.expiresAt).not.toBe(first.expiresAt);
    expect(Date.parse(renewed.expiresAt)).toBeGreaterThan(renewedAt.getTime());
    expect(renewed.targets).toHaveLength(19);

    // The superseded nonce is rejected: renewal invalidated it.
    expect(() =>
      claimNewPiiErasure(
        dir,
        first.token,
        new Date("2026-10-07T02:01:00.000Z"),
        PROFILE,
      ),
    ).toThrow(/binding_mismatch/);

    // The fresh token is usable end to end: claim, then start purges.
    const { db, rows } = makeDatabase(seededRows());
    const plan = claimNewPiiErasure(
      dir,
      renewed.token,
      new Date("2026-10-07T02:01:00.000Z"),
      PROFILE,
    );
    expect(plan.targets).toHaveLength(19);
    const receipt = runNewPiiErasure(
      dir,
      db,
      renewed.token,
      new Date("2026-10-07T02:02:00.000Z"),
      PROFILE,
    );
    expect(receipt.state).toBe("erase_pending_renderer_clear");
    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(rows.has("open3dcalc_migration_done_v2")).toBe(false);
    expect(rows.has(CUSTOMERS)).toBe(false);
    expect(rows.has(QUOTES)).toBe(false);
    expect(rows.has(HISTORY)).toBe(false);
  });
});

describe("new-PII delete-all — exact purge and trusted postcondition", () => {
  it("purges every exact target, retains consent/lock until renderer reset, then completes", () => {
    const { db, rows, tableRows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    claimNewPiiErasure(dir, token, new Date(), PROFILE);

    const pending = runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    expect(pending.state).toBe("erase_pending_renderer_clear");
    expect(rows.has(CUSTOMERS)).toBe(false);
    expect(rows.has(QUOTES)).toBe(false);
    expect(rows.has(HISTORY)).toBe(false);
    expect(rows.has("open3dcalc_customers_v1")).toBe(false);
    expect(rows.has("open3dcalc_quotes_v1")).toBe(false);
    expect(rows.has("open3dcalc_history_v2")).toBe(false);
    expect(rows.has("open3dcalc_migration_done_v2")).toBe(false);
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);
    expect(rows.get("open3dcalc_settings_v2")).toBe("unrelated-preferences");
    expect([...tableRows.values()].every((count) => count === 0)).toBe(true);
    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(fs.existsSync(newPiiErasureSnapshotPath(dir))).toBe(false);

    const storageScansBeforeFinalize = calls.storageScans;
    const tableScansBeforeFinalize = calls.tableScans;
    const receipt = finalizeNewPiiErasure(dir, db, token, PROFILE);
    expect(receipt.purged).toHaveLength(19);
    expect(JSON.stringify(receipt)).not.toContain("synthetic-row");
    expect(
      fs.readFileSync(newPiiErasureJournalPath(dir), "utf8"),
    ).not.toContain(PLAINTEXT_ENVELOPE);
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);
    expect(calls.actions.at(-1)).toBe("storage:open3dcalc_consent_v1");
    expect(calls.receiptDeleteObservations).toEqual([
      expect.objectContaining({
        consentPresent: true,
        journalState: "erase_finalizing",
      }),
    ]);
    expect(
      calls.receiptDeleteObservations[0]!.storageScans -
        storageScansBeforeFinalize,
    ).toBe(8);
    expect(
      calls.receiptDeleteObservations[0]!.tableScans - tableScansBeforeFinalize,
    ).toBe(6);
    expect(calls.storageScans).toBeGreaterThanOrEqual(25);
    expect(calls.tableScans).toBeGreaterThanOrEqual(24);

    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");
    expect(newPiiErasureLocksPii(dir)).toBe(false);
  });

  it("cleans only exact app-owned file patterns and preserves diagnostic exports and unrelated files", () => {
    const sagaId = "00000000-0000-4000-8000-000000000001";
    const oldSnapshotDir = path.join(dir, "erasure", "erasure-snapshots");
    fs.mkdirSync(oldSnapshotDir, { recursive: true });
    const oldBin = path.join(oldSnapshotDir, `snapshot-${sagaId}.bin`);
    const oldMeta = path.join(oldSnapshotDir, `snapshot-${sagaId}.meta.json`);
    fs.writeFileSync(oldBin, "synthetic rollback PII");
    fs.writeFileSync(
      oldMeta,
      JSON.stringify({
        saga_id: sagaId,
        created_at: "2026-10-07T00:00:00.000Z",
        ttl_days: 7,
      }),
    );

    const staleSnapshotTmp = path.join(
      dir,
      "new-pii-erasure-snapshot.json.tmp-98765",
    );
    const oldCurrentSnapshot = newPiiErasureSnapshotPath(dir);
    const importStage = path.join(dir, ".open3dcalc-import-1700000000000.tmp");
    const selectedExport = path.join(
      dir,
      ".open3dcalc-import-1700000000001.tmp",
    );
    const registeredExport = path.join(
      dir,
      ".open3dcalc-import-1700000000004.tmp",
    );
    fs.writeFileSync(staleSnapshotTmp, "synthetic snapshot temp");
    fs.writeFileSync(oldCurrentSnapshot, "synthetic legacy snapshot PII");
    fs.writeFileSync(importStage, "synthetic import copy");
    fs.writeFileSync(selectedExport, "user-selected diagnostic export");
    protectDiagnosticExportPath(dir, registeredExport);
    fs.writeFileSync(
      registeredExport,
      "user-selected export before copy finished",
    );
    fs.writeFileSync(
      `${selectedExport}.meta.json`,
      JSON.stringify({
        createdAt: "2026-10-07T00:00:00.000Z",
        redacted: false,
        retentionDays: 14,
        strip_failures: [],
      }),
    );

    const databaseFile = path.join(dir, "open3dcalc.db");
    const arbitraryTmp = path.join(dir, "scratch.tmp");
    const wrongImportName = path.join(
      dir,
      "open3dcalc-import-1700000000002.tmp",
    );
    const nestedStage = path.join(
      dir,
      "unrelated",
      ".open3dcalc-import-1700000000003.tmp",
    );
    const selectedBackup = path.join(dir, "diagnostic-backup.sqlite3");
    fs.mkdirSync(path.dirname(nestedStage), { recursive: true });
    for (const file of [
      databaseFile,
      arbitraryTmp,
      wrongImportName,
      nestedStage,
      selectedBackup,
    ]) {
      fs.writeFileSync(file, "preserve");
    }

    const { db } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    for (const file of [
      staleSnapshotTmp,
      oldCurrentSnapshot,
      importStage,
      oldBin,
      oldMeta,
    ]) {
      expect(fs.existsSync(file)).toBe(false);
    }
    for (const file of [
      selectedExport,
      `${selectedExport}.meta.json`,
      registeredExport,
      databaseFile,
      arbitraryTmp,
      wrongImportName,
      nestedStage,
      selectedBackup,
    ]) {
      expect(fs.existsSync(file)).toBe(true);
    }
  });

  it("refuses an unrecognized import-staging name without creating authorization or deleting it", () => {
    const unknownStage = path.join(dir, ".open3dcalc-import-unknown.tmp");
    fs.writeFileSync(unknownStage, "synthetic unknown staging artifact");

    expect(() => requestNewPiiErasure(dir, PROFILE)).toThrow(
      /target_enumeration_failed/,
    );
    expect(fs.existsSync(unknownStage)).toBe(true);
    expect(fs.existsSync(newPiiErasureJournalPath(dir))).toBe(false);
  });

  it("blocks a pending legacy saga and fails closed on unenumerable tables", () => {
    const startedAt = "2026-10-07T00:00:00.000Z";
    const legacyJournal = {
      saga_id: "synthetic-saga",
      state: "prepared",
      policy_version: "test-policy",
      started_at: startedAt,
      confirmation: { confirmed_at: startedAt, scope: "delete_all" },
      rollback_window: { ttl_days: 7 },
      stores: buildStorePlan("electron"),
    };
    const oldJournalPath = path.join(dir, "erasure", "erasure-journal.json");
    fs.mkdirSync(path.dirname(oldJournalPath), { recursive: true });
    fs.writeFileSync(oldJournalPath, JSON.stringify(legacyJournal));
    expect(() => requestNewPiiErasure(dir, PROFILE)).toThrow(
      /legacy_journal_recovery_required/,
    );
    fs.rmSync(oldJournalPath);

    const { db, rows, tableRows } = makeDatabase(seededRows(), {
      failTableScan: true,
    });
    const { token } = requestNewPiiErasure(dir, PROFILE);
    expect(() => runNewPiiErasure(dir, db, token, new Date(), PROFILE)).toThrow(
      /purge_unverified/,
    );
    expect(rows.get(CUSTOMERS)).toBe(PLAINTEXT_ENVELOPE);
    expect(tableRows.get("customers")).toBe(1);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(fs.existsSync(newPiiErasureSnapshotPath(dir))).toBe(false);
  });

  it("restores the consent receipt if the final post-deletion rescan cannot be proven", () => {
    const { db, rows } = makeDatabase(seededRows(), { failFinalRescan: true });
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);
    expect(() => finalizeNewPiiErasure(dir, db, token, PROFILE)).toThrow(
      /purge_unverified/,
    );
    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("keeps the consent receipt and lock when the post-ack rescan fails before removal", () => {
    const options = { failTableScan: false };
    const { db, rows, calls } = makeDatabase(seededRows(), options);
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    options.failTableScan = true;
    expect(() => finalizeNewPiiErasure(dir, db, token, PROFILE)).toThrow(
      /purge_unverified/,
    );

    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(calls.actions).not.toContain("storage:open3dcalc_consent_v1");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("keeps the receipt and lock when finalizing journal read-back has another profile binding", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    const journalPath = newPiiErasureJournalPath(dir);
    const readFile = fs.readFileSync.bind(fs);
    const readBackSpy = vi.spyOn(fs, "readFileSync").mockImplementation(((
      file: fs.PathOrFileDescriptor,
    ) => {
      const contents = readFile(file as fs.PathOrFileDescriptor, "utf8");
      if (
        String(file) === journalPath &&
        typeof contents === "string" &&
        contents.includes('"state": "erase_finalizing"')
      ) {
        return contents.replace(
          `"profile": "${PROFILE}"`,
          `"profile": "${"b".repeat(64)}"`,
        ) as never;
      }
      return contents as never;
    }) as typeof fs.readFileSync);

    try {
      expect(() => finalizeNewPiiErasure(dir, db, token, PROFILE)).toThrow(
        /journal_persistence_unverified/,
      );
    } finally {
      readBackSpy.mockRestore();
    }

    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(calls.actions).not.toContain("storage:open3dcalc_consent_v1");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("retains the receipt and lock when finalizing journal read-back fails", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    const journalPath = newPiiErasureJournalPath(dir);
    const readFile = fs.readFileSync.bind(fs);
    let journalReads = 0;
    const readBackSpy = vi.spyOn(fs, "readFileSync").mockImplementation(((
      file: fs.PathOrFileDescriptor,
    ) => {
      if (String(file) === journalPath) {
        journalReads += 1;
        if (journalReads === 2)
          throw new Error("synthetic journal read-back failure");
      }
      return readFile(file as fs.PathOrFileDescriptor, "utf8") as never;
    }) as typeof fs.readFileSync);

    try {
      expect(() => finalizeNewPiiErasure(dir, db, token, PROFILE)).toThrow(
        /journal_persistence_unverified/,
      );
    } finally {
      readBackSpy.mockRestore();
    }

    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(calls.actions).not.toContain("storage:open3dcalc_consent_v1");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("retains the receipt and lock when writing the finalizing journal fails", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    const writeFile = fs.writeFileSync.bind(fs);
    let failed = false;
    const writeSpy = vi
      .spyOn(fs, "writeFileSync")
      .mockImplementation((...args: Parameters<typeof fs.writeFileSync>) => {
        if (!failed && typeof args[0] === "number") {
          failed = true;
          throw new Error("synthetic journal write failure");
        }
        return writeFile(...args);
      });

    try {
      expect(() => finalizeNewPiiErasure(dir, db, token, PROFILE)).toThrow(
        /purge_unverified/,
      );
    } finally {
      writeSpy.mockRestore();
    }

    expect(failed).toBe(true);
    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(calls.actions).not.toContain("storage:open3dcalc_consent_v1");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("fails closed on unsupported directory fsync and succeeds on retry", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    const realFsync = fs.fsyncSync.bind(fs);
    let fsyncCalls = 0;
    const fsyncSpy = vi.spyOn(fs, "fsyncSync").mockImplementation((fd) => {
      fsyncCalls += 1;
      if (fsyncCalls === 2) {
        throw Object.assign(
          new Error("synthetic unsupported directory fsync"),
          {
            code: "EINVAL",
          },
        );
      }
      return realFsync(fd);
    });

    try {
      expect(() => finalizeNewPiiErasure(dir, db, token, PROFILE)).toThrow();
    } finally {
      fsyncSpy.mockRestore();
    }

    expect(fsyncCalls).toBeGreaterThan(2);
    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(calls.actions).not.toContain("storage:open3dcalc_consent_v1");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);

    expect(runNewPiiErasure(dir, db, token, new Date(), PROFILE).state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(finalizeNewPiiErasure(dir, db, token, PROFILE).purged).toHaveLength(
      19,
    );
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");
    expect(newPiiErasureLocksPii(dir)).toBe(false);
  });

  it("keeps the receipt locked when a nested snapshot-parent fsync fails, then retries safely", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const snapshotDir = path.join(dir, "erasure", "erasure-snapshots");
    fs.mkdirSync(snapshotDir, { recursive: true });
    const snapshot = path.join(
      snapshotDir,
      "snapshot-11111111-1111-4111-8111-111111111111.bin",
    );
    const snapshotMetadata = path.join(
      snapshotDir,
      "snapshot-11111111-1111-4111-8111-111111111111.meta.json",
    );
    fs.writeFileSync(snapshot, "synthetic snapshot PII");
    fs.writeFileSync(snapshotMetadata, "synthetic snapshot metadata");
    const { token } = requestNewPiiErasure(dir, PROFILE);

    const realOpen = fs.openSync.bind(fs);
    const nestedFds = new Set<number>();
    const openSpy = vi
      .spyOn(fs, "openSync")
      .mockImplementation((file, flags, mode) => {
        const fd = realOpen(file, flags, mode);
        if (typeof file === "string" && path.resolve(file) === snapshotDir) {
          nestedFds.add(fd);
        }
        return fd;
      });
    const realFsync = fs.fsyncSync.bind(fs);
    let nestedSyncs = 0;
    const fsyncSpy = vi.spyOn(fs, "fsyncSync").mockImplementation((fd) => {
      if (nestedFds.delete(fd) && ++nestedSyncs === 3) {
        throw Object.assign(
          new Error("synthetic nested directory fsync failure"),
          {
            code: "EIO",
          },
        );
      }
      return realFsync(fd);
    });

    try {
      expect(() =>
        runNewPiiErasure(dir, db, token, new Date(), PROFILE),
      ).toThrow();
    } finally {
      fsyncSpy.mockRestore();
      openSpy.mockRestore();
    }

    expect(nestedSyncs).toBe(3);
    expect(fs.existsSync(snapshot)).toBe(false);
    expect(fs.existsSync(snapshotMetadata)).toBe(false);
    expect(rows.get("open3dcalc_consent_v1")).toBe("consent-receipt");
    expect(calls.actions).not.toContain("storage:open3dcalc_consent_v1");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);

    expect(runNewPiiErasure(dir, db, token, new Date(), PROFILE).state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(finalizeNewPiiErasure(dir, db, token, PROFILE).purged).toHaveLength(
      19,
    );
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");
    expect(newPiiErasureLocksPii(dir)).toBe(false);
  });

  it("recovers from a crash after the durable finalizing marker but before receipt removal", () => {
    const { db, rows } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    const journalPath = newPiiErasureJournalPath(dir);
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
      state: string;
    };
    journal.state = "erase_finalizing";
    fs.writeFileSync(journalPath, JSON.stringify(journal), "utf8");
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);
    expect(newPiiErasureLocksPii(dir)).toBe(true);

    expect(runNewPiiErasure(dir, db, token, new Date(), PROFILE).state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(finalizeNewPiiErasure(dir, db, token, PROFILE).purged).toHaveLength(
      19,
    );
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");
    expect(newPiiErasureLocksPii(dir)).toBe(false);
  });

  it("keeps the lock and retries if a crash follows receipt removal before completion", () => {
    const { db, rows } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);

    // Model process death after the receipt transaction committed, before the
    // completed journal could be persisted.
    const journalPath = newPiiErasureJournalPath(dir);
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
      state: string;
    };
    journal.state = "erase_finalizing";
    fs.writeFileSync(journalPath, JSON.stringify(journal), "utf8");
    rows.delete("open3dcalc_consent_v1");

    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      active: true,
      state: "erase_finalizing",
    });
    expect(runNewPiiErasure(dir, db, token, new Date(), PROFILE).state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(finalizeNewPiiErasure(dir, db, token, PROFILE).purged).toHaveLength(
      19,
    );
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");
    expect(newPiiErasureLocksPii(dir)).toBe(false);
  });

  it("rejects an invalid completed token and does not delete data written after completion", () => {
    const { db, rows } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);
    finalizeNewPiiErasure(dir, db, token, PROFILE);
    const before = fs.readFileSync(newPiiErasureJournalPath(dir), "utf8");

    rows.set(QUOTES, "new-after-completion");
    expect(() =>
      runNewPiiErasure(dir, db, "not-the-completed-token", new Date(), PROFILE),
    ).toThrow(/binding_mismatch/);
    expect(() => runNewPiiErasure(dir, db, token, new Date(), PROFILE)).toThrow(
      /stale_authorization/,
    );
    expect(rows.get(QUOTES)).toBe("new-after-completion");
    expect(fs.readFileSync(newPiiErasureJournalPath(dir), "utf8")).toBe(before);
  });

  it("resumes after a claim with the same token even once the nonce expires", () => {
    const { db, rows } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(
      dir,
      PROFILE,
      new Date("2026-10-07T00:00:00.000Z"),
    );
    claimNewPiiErasure(
      dir,
      token,
      new Date("2026-10-07T00:05:00.000Z"),
      PROFILE,
    );

    const receipt = runNewPiiErasure(
      dir,
      db,
      token,
      new Date("2026-10-07T02:00:00.000Z"),
      PROFILE,
    );
    expect(receipt.state).toBe("erase_pending_renderer_clear");
    expect(finalizeNewPiiErasure(dir, db, token, PROFILE).purged).toHaveLength(
      19,
    );
    expect(rows.size).toBe(1);
  });

  it("fails closed when a row survives purge without writing a raw PII snapshot", () => {
    const { db, rows } = makeDatabase(seededRows(), { deleteNoop: true });
    const { token } = requestNewPiiErasure(dir, PROFILE);
    claimNewPiiErasure(dir, token, new Date(), PROFILE);

    const error = (() => {
      try {
        runNewPiiErasure(dir, db, token, new Date(), PROFILE);
      } catch (e) {
        return e as NewPiiErasureRefusedError;
      }
      return null;
    })();
    expect(error?.reason).toBe("purge_unverified");
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(rows.get("open3dcalc_migration_done_v2")).toBe(
      "legacy-migration-history",
    );
    expect(fs.existsSync(newPiiErasureSnapshotPath(dir))).toBe(false);
    const journal = fs.readFileSync(newPiiErasureJournalPath(dir), "utf8");
    expect(journal).not.toContain("synthetic-row");
    expect(journal).not.toContain(PLAINTEXT_ENVELOPE);
  });

  it("recovers an incomplete partial purge idempotently without creating a snapshot", () => {
    const noop = makeDatabase(seededRows(), { deleteNoop: true });
    const { token } = requestNewPiiErasure(dir, PROFILE);
    claimNewPiiErasure(dir, token, new Date(), PROFILE);
    expect(() =>
      runNewPiiErasure(dir, noop.db, token, new Date(), PROFILE),
    ).toThrow(/purge_unverified/);
    expect(fs.existsSync(newPiiErasureSnapshotPath(dir))).toBe(false);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");

    // Retry against a working delete using the same one-use operation nonce.
    const working = makeDatabase(seededRows());
    const pending = runNewPiiErasure(
      dir,
      working.db,
      token,
      new Date(),
      PROFILE,
    );
    expect(pending.state).toBe("erase_pending_renderer_clear");
    expect(
      finalizeNewPiiErasure(dir, working.db, token, PROFILE).purged,
    ).toHaveLength(19);
    expect(fs.existsSync(newPiiErasureSnapshotPath(dir))).toBe(false);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");
  });

  it("refuses a start whose token differs from the claimed nonce", () => {
    const { db } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    claimNewPiiErasure(dir, token, new Date(), PROFILE);
    expect(() =>
      runNewPiiErasure(dir, db, "other-token", new Date(), PROFILE),
    ).toThrow(/binding_mismatch/);
  });

  it("fails closed on a tampered plan before any delete", () => {
    const { db, rows, calls } = makeDatabase(seededRows());
    const { token } = requestNewPiiErasure(dir, PROFILE);
    // Tamper the durable plan to include a legacy key.
    const file = newPiiErasureJournalPath(dir);
    const journal = JSON.parse(fs.readFileSync(file, "utf8")) as {
      targets: Array<{ surface: string; id: string }>;
    };
    journal.targets = [
      ...journal.targets,
      { surface: "sqlite_storage_table", id: "open3dcalc_unknown_v1" },
    ];
    fs.writeFileSync(file, JSON.stringify(journal), "utf8");

    expect(() => runNewPiiErasure(dir, db, token, new Date(), PROFILE)).toThrow(
      /plan_refused/,
    );
    expect(rows.get("open3dcalc_customers_v1")).toBe("legacy-customers");
    expect(rows.size).toBe(9);
    expect(calls.run).toBe(0);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("incomplete");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });
});

describe("new-PII delete-all — lock and status", () => {
  it("locks fail-closed on a corrupt journal", () => {
    fs.writeFileSync(newPiiErasureJournalPath(dir), "{ not json", "utf8");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      active: true,
      available: false,
      blockerCodes: ["journal_invalid"],
      state: "invalid",
    });
  });

  it("reports an available, inactive surface without a journal", () => {
    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      active: false,
      available: true,
      blockerCodes: [],
    });
    expect(newPiiErasureStatus(dir).targets).toHaveLength(19);
  });

  it("reports the pending state and refuses start without a request", () => {
    const { db } = makeDatabase(seededRows());
    expect(() => runNewPiiErasure(dir, db, "token")).toThrow(/no_request/);
    expect(() => claimNewPiiErasure(dir, "token")).toThrow(/no_request/);

    requestNewPiiErasure(dir, PROFILE);
    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      active: true,
      available: true,
      state: "pending",
    });
  });

  it("issues a fresh request after a completed erase", () => {
    const { db } = makeDatabase(seededRows());
    const first = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, first.token, new Date(), PROFILE);
    finalizeNewPiiErasure(dir, db, first.token, PROFILE);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("completed");

    const second = requestNewPiiErasure(dir, PROFILE);
    expect(second.token).not.toBe(first.token);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("pending");
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("reports a tampered, non-exact plan as unavailable", () => {
    requestNewPiiErasure(dir, PROFILE);
    const file = newPiiErasureJournalPath(dir);
    const journal = JSON.parse(fs.readFileSync(file, "utf8")) as {
      targets: unknown;
    };
    journal.targets = [
      { surface: "sqlite_storage_table", id: "open3dcalc_customers_v1" },
    ];
    fs.writeFileSync(file, JSON.stringify(journal), "utf8");

    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      available: false,
      blockerCodes: ["plan_refused"],
    });
  });

  it("does not lock Desktop on a completed or idle v2.0.x delete_all_new_pii journal", () => {
    for (const state of ["completed", "idle"] as const) {
      const legacyV20Journal = {
        request_id: "legacy-v20-req",
        operation: "delete_all_new_pii",
        profile: "desktop-local-profile",
        targets: [
          {
            surface: "sqlite_storage_table",
            id: "open3dcalc_pwless_customers_v1",
          },
          {
            surface: "sqlite_storage_table",
            id: "open3dcalc_pwless_quotes_v1",
          },
          {
            surface: "sqlite_storage_table",
            id: "open3dcalc_pwless_history_v1",
          },
        ],
        issued_at: "2026-10-01T00:00:00.000Z",
        expires_at: "2026-10-01T00:10:00.000Z",
        nonce: "legacy-nonce",
        claimed_nonce: state === "completed" ? "legacy-nonce" : null,
        state,
        attempts: state === "completed" ? 1 : 0,
        completed_at: state === "completed" ? "2026-10-01T00:01:00.000Z" : null,
      };
      fs.writeFileSync(
        newPiiErasureJournalPath(dir),
        JSON.stringify(legacyV20Journal),
        "utf8",
      );

      expect(loadNewPiiErasureJournal(dir)).toBeNull();
      expect(newPiiErasureLocksPii(dir, PROFILE)).toBe(false);
      expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
        active: false,
        available: true,
        blockerCodes: [],
      });
    }

    // A fresh request replaces the retired v2.0.x journal cleanly.
    const auth = requestNewPiiErasure(dir, PROFILE);
    expect(auth.token.length).toBeGreaterThan(0);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe("pending");
  });

  it("still fails closed on an incomplete v2.0.x delete_all_new_pii journal", () => {
    fs.writeFileSync(
      newPiiErasureJournalPath(dir),
      JSON.stringify({
        request_id: "legacy-v20-incomplete",
        operation: "delete_all_new_pii",
        profile: "desktop-local-profile",
        targets: [
          {
            surface: "sqlite_storage_table",
            id: "open3dcalc_pwless_customers_v1",
          },
        ],
        issued_at: "2026-10-01T00:00:00.000Z",
        expires_at: "2026-10-01T00:10:00.000Z",
        nonce: "legacy-nonce",
        claimed_nonce: "legacy-nonce",
        state: "incomplete",
        attempts: 1,
        completed_at: null,
      }),
      "utf8",
    );

    expect(() => loadNewPiiErasureJournal(dir)).toThrow(/journal_invalid/);
    expect(newPiiErasureLocksPii(dir, PROFILE)).toBe(true);
    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      active: true,
      available: false,
      blockerCodes: ["journal_invalid"],
      state: "invalid",
    });
  });

  it("also clears open3dcalc_workshop_profile_v1 on full delete-all while preserving settings", () => {
    const { db, rows } = makeDatabase([
      ...seededRows(),
      ["open3dcalc_workshop_profile_v1", '{"state":{"name":"Workshop"}}'],
    ]);
    const { token } = requestNewPiiErasure(dir, PROFILE);
    runNewPiiErasure(dir, db, token, new Date(), PROFILE);
    finalizeNewPiiErasure(dir, db, token, PROFILE);

    expect(rows.has("open3dcalc_workshop_profile_v1")).toBe(false);
    expect(rows.get("open3dcalc_settings_v2")).toBe("unrelated-preferences");
  });
});
