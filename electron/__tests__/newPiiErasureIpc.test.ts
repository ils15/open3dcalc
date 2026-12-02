/** @vitest-environment node */

/**
 * Invocation-level wiring for the new-namespace erasure and withdrawal-purge
 * IPC routes. These are the main-process entry points the privacy screen calls;
 * the unit suites drive the pure modules, and this suite drives the registered
 * handlers exactly as `main.ts` does.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  loadNewPiiErasureJournal,
  NEW_PII_ERASURE_CHANNELS,
  newPiiErasureLocksPii,
  registerNewPiiErasureHandlers,
} from "../newPiiErasure.js";
import {
  NEW_PII_CHANNELS,
  registerPasswordlessPiiHandlers,
} from "../newPiiIpc.js";
import type { MinimalStorageDb } from "../storageRows.js";
import { NEW_PII_STORAGE_KEYS } from "../../src/shared/lib/localData/newPiiNamespace.js";
import { loadWithdrawalJournal } from "../withdrawalJournal.js";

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
const SEALED = 'enc1:profileKey:{"v":"2.0"}';
const PROFILE = "b".repeat(64);
const TRUSTED = {
  sender: { id: 1 },
  senderFrame: { url: "file:///app/index.html" },
};
const OTHER_TRUSTED = {
  sender: { id: 2 },
  senderFrame: { url: "file:///app/index.html" },
};
const THIRD_TRUSTED = {
  sender: { id: 3 },
  senderFrame: { url: "file:///app/index.html" },
};

let dir: string;

function makeDatabase(seed: Array<[string, string]> = []) {
  const rows = new Map<string, string>(seed);
  const tableRows = new Map<string, number>([
    ["customers", 1],
    ["quotes", 1],
    ["quote_items", 1],
    ["history_entries", 1],
    ["pii_stage", 1],
    ["legacy_residue", 1],
  ]);
  const db = {
    prepare(sql: string) {
      return {
        get(...params: unknown[]) {
          if (sql.includes("sqlite_master")) {
            const name = String(params[0]);
            return name === "storage" || tableRows.has(name)
              ? { name }
              : undefined;
          }
          if (sql.includes("COUNT(*)")) {
            const table = sql.match(/FROM (\w+)/)?.[1];
            return table ? { c: tableRows.get(table) ?? 0 } : undefined;
          }
          if (sql.includes("SELECT key FROM storage")) {
            const key = String(params[0]);
            return rows.has(key) ? { key } : undefined;
          }
          const value = rows.get(String(params[0]));
          if (value === undefined) return undefined;
          return sql.includes("SELECT value, updated_at FROM storage")
            ? { value, updated_at: 1 }
            : { value };
        },
        run(...params: unknown[]) {
          if (sql.includes("INSERT INTO storage")) {
            rows.set(String(params[0]), String(params[1]));
          } else if (sql.includes("DELETE FROM storage")) {
            rows.delete(String(params[0]));
          } else if (sql.startsWith("DELETE FROM ")) {
            const table = sql.match(/DELETE FROM (\w+)/)?.[1];
            if (table) tableRows.set(table, 0);
          }
          return undefined;
        },
        all() {
          return [...rows.keys()].map((key) => ({ key }));
        },
      };
    },
    transaction(work: () => void) {
      const run = () => work();
      Object.assign(run, { immediate: run });
      return run;
    },
  };
  return { db: db as MinimalStorageDb, rows, tableRows };
}

type Handler = (...args: unknown[]) => unknown;

function register(
  db: MinimalStorageDb,
  assertTrustedSender: (event: unknown) => void = () => {},
  confirm: () => Promise<boolean> = async () => true,
  rendererIds: number[] = [1, 2],
) {
  const handlers = new Map<string, Handler>();
  const clearRequests: Array<{
    ids: readonly number[];
    request: { requestId: string; token: string };
  }> = [];
  const ipcMain = {
    handle: vi.fn((channel: string, handler: Handler) => {
      handlers.set(channel, handler);
    }),
  };
  registerNewPiiErasureHandlers(
    ipcMain as never,
    { $client: db },
    assertTrustedSender as never,
    dir,
    PROFILE,
    confirm,
    {
      getRendererIds: () => rendererIds,
      notifyRendererClear: (ids, request) => {
        clearRequests.push({ ids, request });
      },
    },
  );
  registerPasswordlessPiiHandlers(
    ipcMain as never,
    { $client: db },
    assertTrustedSender as never,
    dir,
  );
  return {
    handlers,
    clearRequests,
    setRendererIds: (ids: number[]) => (rendererIds = ids),
  };
}

const seeded = (): Array<[string, string]> => [
  [CUSTOMERS, SEALED],
  [QUOTES, SEALED],
  [HISTORY, SEALED],
  ["open3dcalc_customers_v1", "legacy"],
  ["open3dcalc_migration_done_v2", "legacy-history-blob"],
  ["open3dcalc_consent_v1", "consent-receipt"],
];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "o3dc-newpii-erase-ipc-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("erasure:new-pii:* IPC route", () => {
  it("registers the four exact channels", () => {
    const { handlers } = register(makeDatabase().db);
    expect([...handlers.keys()]).toEqual(
      expect.arrayContaining([
        NEW_PII_ERASURE_CHANNELS.authorize,
        NEW_PII_ERASURE_CHANNELS.claim,
        NEW_PII_ERASURE_CHANNELS.start,
        NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
        "erasure:new-pii:resume",
        NEW_PII_ERASURE_CHANNELS.status,
      ]),
    );
  });

  it("does not register any legacy withdrawal route or mutate data/journal", () => {
    const { db, rows } = makeDatabase(seeded());
    const { handlers } = register(db);

    expect(
      [...handlers.keys()].filter((channel) =>
        channel.startsWith("withdrawal:"),
      ),
    ).toEqual([]);
    expect(loadWithdrawalJournal(dir)).toBeNull();
    expect(rows.get(CUSTOMERS)).toBe(SEALED);
    expect(rows.get(QUOTES)).toBe(SEALED);
    expect(rows.get(HISTORY)).toBe(SEALED);
    expect(rows.get("open3dcalc_customers_v1")).toBe("legacy");
  });

  it("reports unavailable before confirmation when directory fsync is unsupported", async () => {
    const confirm = vi.fn(async () => true);
    const { handlers } = register(makeDatabase(seeded()).db, () => {}, confirm);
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
      await expect(
        handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(TRUSTED),
      ).rejects.toThrow(/journal_durability_unavailable/);
      expect(
        handlers.get(NEW_PII_ERASURE_CHANNELS.status)!(TRUSTED),
      ).toMatchObject({
        available: false,
        blockerCodes: ["journal_durability_unavailable"],
      });
    } finally {
      fsyncSpy.mockRestore();
    }

    expect(confirm).not.toHaveBeenCalled();
    expect(loadNewPiiErasureJournal(dir)).toBeNull();
  });

  it("asserts the trusted sender before confirmation or filesystem access", async () => {
    const deny = () => {
      throw new Error("Untrusted IPC sender rejected");
    };
    const { handlers } = register(makeDatabase().db, deny);
    await expect(
      handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(TRUSTED),
    ).rejects.toThrow(/Untrusted/);
    expect(() =>
      handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(TRUSTED, {}),
    ).toThrow(/Untrusted/);
    expect(fs.existsSync(path.join(dir, "new-pii-erasure-journal.json"))).toBe(
      false,
    );
  });

  it("holds the lock until every live renderer acknowledges memory clearing", async () => {
    const { db, rows } = makeDatabase(seeded());
    const { handlers, clearRequests } = register(db);

    const authorization = (await handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    expect(typeof authorization.token).toBe("string");

    const plan = (await handlers.get(NEW_PII_ERASURE_CHANNELS.claim)!(
      TRUSTED,
      authorization.token,
    )) as { targets: Array<{ surface: string; id: string }> };
    expect(plan.targets.map((t) => t.id)).toEqual(
      expect.arrayContaining([CUSTOMERS, QUOTES, HISTORY]),
    );

    expect(() =>
      handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(
        TRUSTED,
        authorization.token,
      ),
    ).toThrow(/renderer_clear_required/);
    expect(clearRequests).toHaveLength(1);
    expect(clearRequests[0]?.ids).toEqual([1, 2]);
    expect(rows.has("open3dcalc_migration_done_v2")).toBe(false);
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(rows.has(CUSTOMERS)).toBe(false);
    expect(rows.has("open3dcalc_customers_v1")).toBe(false);

    const pending = handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
      TRUSTED,
      clearRequests[0]!.request,
    ) as { state: string; waitingRenderers: number };
    expect(pending).toMatchObject({
      state: "erase_pending_renderer_clear",
      waitingRenderers: 1,
    });
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);

    const completion = handlers.get(
      NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
    )!(OTHER_TRUSTED, clearRequests[0]!.request) as {
      state: string;
      receipt?: { purged: string[] };
    };
    expect(completion.state).toBe("completed");
    expect(completion.receipt?.purged).toHaveLength(19);
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);

    const status = handlers.get(NEW_PII_ERASURE_CHANNELS.status)!(TRUSTED) as {
      active: boolean;
      available: boolean;
    };
    expect(status).toMatchObject({ active: false, available: true });
  });

  it("refuses stale Zustand persistence while the renderer-clear lock is held", async () => {
    const { db, rows } = makeDatabase(seeded());
    const { handlers } = register(db);
    const authorization = (await handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    handlers.get(NEW_PII_ERASURE_CHANNELS.claim)!(TRUSTED, authorization.token);
    expect(() =>
      handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(
        TRUSTED,
        authorization.token,
      ),
    ).toThrow(/renderer_clear_required/);

    const staleEnvelope = JSON.stringify({
      state: { records: [{ id: "stale-renderer-cache" }] },
      version: 1,
    });
    await expect(
      Promise.resolve().then(() =>
        handlers.get(NEW_PII_CHANNELS.save)!(TRUSTED, CUSTOMERS, staleEnvelope),
      ),
    ).rejects.toThrow(/withdrawal_pending/);
    expect(rows.has(CUSTOMERS)).toBe(false);
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("cannot finish if no live renderer can acknowledge the clear", async () => {
    const { db, rows } = makeDatabase(seeded());
    const { handlers, clearRequests } = register(
      db,
      () => {},
      async () => true,
      [],
    );
    const authorization = (await handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    handlers.get(NEW_PII_ERASURE_CHANNELS.claim)!(TRUSTED, authorization.token);
    expect(() =>
      handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(
        TRUSTED,
        authorization.token,
      ),
    ).toThrow(/renderer_clear_required/);
    expect(clearRequests[0]?.ids).toEqual([]);
    expect(loadNewPiiErasureJournal(dir)?.state).toBe(
      "erase_pending_renderer_clear",
    );
    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);
  });

  it("restarts the barrier when another BrowserWindow appears mid-clear", async () => {
    const { db } = makeDatabase(seeded());
    const { handlers, clearRequests, setRendererIds } = register(db);
    const authorization = (await handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    handlers.get(NEW_PII_ERASURE_CHANNELS.claim)!(TRUSTED, authorization.token);
    expect(() =>
      handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(
        TRUSTED,
        authorization.token,
      ),
    ).toThrow(/renderer_clear_required/);
    const request = clearRequests[0]!.request;
    handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
      TRUSTED,
      request,
    );

    setRendererIds([1, 2, 3]);
    const restart = handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
      OTHER_TRUSTED,
      request,
    ) as { state: string; waitingRenderers: number };
    expect(restart).toMatchObject({
      state: "erase_pending_renderer_clear",
      waitingRenderers: 3,
    });
    expect(clearRequests.at(-1)?.ids).toEqual([1, 2, 3]);

    handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
      TRUSTED,
      request,
    );
    handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
      OTHER_TRUSTED,
      request,
    );
    const completed = handlers.get(
      NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
    )!(THIRD_TRUSTED, request) as { state: string };
    expect(completed.state).toBe("completed");
  });

  it("keeps a crash-before-ack pending across main restart and requires a fresh renderer barrier", async () => {
    const { db, rows } = makeDatabase(seeded());
    const beforeCrash = register(db);
    const authorization = (await beforeCrash.handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    beforeCrash.handlers.get(NEW_PII_ERASURE_CHANNELS.claim)!(
      TRUSTED,
      authorization.token,
    );
    expect(() =>
      beforeCrash.handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(
        TRUSTED,
        authorization.token,
      ),
    ).toThrow(/renderer_clear_required/);
    const staleRequest = beforeCrash.clearRequests[0]!.request;

    const afterRestart = register(db);
    expect(() =>
      afterRestart.handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
        TRUSTED,
        staleRequest,
      ),
    ).toThrow(/renderer_ack_binding_mismatch/);
    expect(newPiiErasureLocksPii(dir)).toBe(true);
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);

    const resumed = (await afterRestart.handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    expect(resumed.token).toBe(authorization.token);
    afterRestart.handlers.get(NEW_PII_ERASURE_CHANNELS.claim)!(
      TRUSTED,
      resumed.token,
    );
    expect(() =>
      afterRestart.handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(
        TRUSTED,
        resumed.token,
      ),
    ).toThrow(/renderer_clear_required/);
    const request = afterRestart.clearRequests[0]!.request;
    afterRestart.handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
      TRUSTED,
      request,
    );
    const final = afterRestart.handlers.get(
      NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
    )!(OTHER_TRUSTED, request) as { state: string };
    expect(final.state).toBe("completed");
    expect(rows.has("open3dcalc_consent_v1")).toBe(false);
  });

  it.each([
    "pending",
    "incomplete",
    "erase_pending_renderer_clear",
    "erase_finalizing",
  ] as const)(
    "resumes the same confirmed operation from %s without a renderer token",
    async (state) => {
      const { db, rows, tableRows } = makeDatabase(seeded());
      const beforeRestart = register(db);
      const authorization = (await beforeRestart.handlers.get(
        NEW_PII_ERASURE_CHANNELS.authorize,
      )!(TRUSTED)) as { token: string };
      const journal = loadNewPiiErasureJournal(dir)!;
      journal.state = state;
      journal.claimed_nonce = state === "pending" ? null : authorization.token;
      fs.writeFileSync(
        path.join(dir, "new-pii-erasure-journal.json"),
        JSON.stringify(journal),
      );
      if (
        state === "erase_pending_renderer_clear" ||
        state === "erase_finalizing"
      ) {
        rows.clear();
        if (state === "erase_pending_renderer_clear") {
          rows.set("open3dcalc_consent_v1", "consent-receipt");
        }
        for (const table of [
          "customers",
          "quotes",
          "quote_items",
          "history_entries",
          "pii_stage",
          "legacy_residue",
        ]) {
          tableRows.set(table, 0);
        }
        // The fake SQL adapter exposes table row counts separately; this setup
        // models a crash after the content-delete pass, before receipt-last.
      }

      const confirm = vi.fn(async () => true);
      const afterRestart = register(db, () => {}, confirm);
      const result = (await afterRestart.handlers.get(
        "erasure:new-pii:resume",
      )!(TRUSTED)) as {
        state: string;
        request_id?: string;
        waitingRenderers?: number;
      };

      expect(result).toMatchObject({
        state: "pending",
        request_id: journal.request_id,
        waitingRenderers: 2,
      });
      expect(confirm).not.toHaveBeenCalled();
      expect(afterRestart.clearRequests).toHaveLength(1);
      expect(afterRestart.clearRequests[0]?.request.requestId).toBe(
        journal.request_id,
      );
      expect(rows.has("open3dcalc_consent_v1")).toBe(
        state !== "erase_finalizing",
      );
      expect(newPiiErasureLocksPii(dir)).toBe(true);

      const request = afterRestart.clearRequests[0]!.request;
      afterRestart.handlers.get(NEW_PII_ERASURE_CHANNELS.ackRendererCleared)!(
        TRUSTED,
        request,
      );
      const completed = afterRestart.handlers.get(
        NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
      )!(OTHER_TRUSTED, request) as { state: string };
      expect(completed.state).toBe("completed");
      expect(rows.has("open3dcalc_consent_v1")).toBe(false);
    },
  );

  it.each([
    "corrupt",
    "unknown-version",
    "foreign-profile",
    "scope-hash-mismatch",
    "claimed-token-mismatch",
    "completed",
    "missing",
  ] as const)(
    "blocks %s journals without mutating or deleting data",
    async (kind) => {
      const { db, rows } = makeDatabase(seeded());
      const first = register(db);
      let before = "";
      if (kind !== "missing") {
        const authorization = (await first.handlers.get(
          NEW_PII_ERASURE_CHANNELS.authorize,
        )!(TRUSTED)) as { token: string };
        const journal = loadNewPiiErasureJournal(dir)!;
        if (kind === "corrupt") {
          before = "{broken";
        } else if (kind === "unknown-version") {
          before = JSON.stringify({ ...journal, version: 999 });
        } else if (kind === "foreign-profile") {
          before = JSON.stringify({ ...journal, profile: "c".repeat(64) });
        } else if (kind === "scope-hash-mismatch") {
          before = JSON.stringify({ ...journal, scope_hash: "0".repeat(64) });
        } else if (kind === "claimed-token-mismatch") {
          before = JSON.stringify({
            ...journal,
            claimed_nonce: "foreign-token",
          });
        } else {
          before = JSON.stringify({
            ...journal,
            state: "completed",
            claimed_nonce: authorization.token,
            completed_at: new Date().toISOString(),
          });
          rows.set(CUSTOMERS, "post-completion synthetic row");
        }
        fs.writeFileSync(
          path.join(dir, "new-pii-erasure-journal.json"),
          before,
        );
      }

      const afterRestart = register(db);
      const result = (await afterRestart.handlers.get(
        "erasure:new-pii:resume",
      )!(TRUSTED)) as {
        state: string;
      };

      expect(result.state).toBe("blocked");
      expect(rows.has(CUSTOMERS)).toBe(true);
      if (kind === "completed") {
        expect(rows.get(CUSTOMERS)).toBe("post-completion synthetic row");
      }
      if (kind === "foreign-profile") {
        expect(newPiiErasureLocksPii(dir, PROFILE)).toBe(true);
      }
      expect(rows.has("open3dcalc_consent_v1")).toBe(true);
      expect(afterRestart.clearRequests).toHaveLength(0);
      if (kind === "missing") {
        expect(
          fs.existsSync(path.join(dir, "new-pii-erasure-journal.json")),
        ).toBe(false);
      } else {
        expect(
          fs.readFileSync(
            path.join(dir, "new-pii-erasure-journal.json"),
            "utf8",
          ),
        ).toBe(before);
      }
    },
  );

  it("keeps the durable lock and performs no deletes when lock persistence fails", async () => {
    const { db, rows } = makeDatabase(seeded());
    const beforeRestart = register(db);
    await beforeRestart.handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(
      TRUSTED,
    );
    const afterRestart = register(db);
    const sync = vi.spyOn(fs, "fsyncSync").mockImplementationOnce(() => {
      throw new Error("synthetic fsync failure");
    });

    try {
      const result = (await afterRestart.handlers.get(
        "erasure:new-pii:resume",
      )!(TRUSTED)) as {
        state: string;
      };
      expect(result.state).toBe("blocked");
      expect(rows.has(CUSTOMERS)).toBe(true);
      expect(rows.has("open3dcalc_consent_v1")).toBe(true);
      expect(newPiiErasureLocksPii(dir)).toBe(true);
    } finally {
      sync.mockRestore();
    }
  });

  it("does not complete after a partial renderer acknowledgement", async () => {
    const { db, rows } = makeDatabase(seeded());
    const original = register(db);
    await original.handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(TRUSTED);
    const resumed = register(db);
    const result = (await resumed.handlers.get("erasure:new-pii:resume")!(
      TRUSTED,
    )) as {
      state: string;
      waitingRenderers: number;
    };
    expect(result).toMatchObject({ state: "pending", waitingRenderers: 2 });
    const request = resumed.clearRequests[0]!.request;

    const partial = resumed.handlers.get(
      NEW_PII_ERASURE_CHANNELS.ackRendererCleared,
    )!(TRUSTED, request) as { state: string };
    expect(partial.state).toBe("erase_pending_renderer_clear");
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("requires fresh native confirmation when the persisted confirmation cannot be proven", async () => {
    const { db, rows } = makeDatabase(seeded());
    const original = register(db);
    await original.handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(TRUSTED);
    const journal = loadNewPiiErasureJournal(dir)!;
    journal.confirmed_at = "2999-01-01T00:00:00.000Z";
    const file = path.join(dir, "new-pii-erasure-journal.json");
    const originalBytes = JSON.stringify(journal);
    fs.writeFileSync(file, originalBytes);

    const cancelled = vi.fn(async () => false);
    const firstRetry = register(db, () => {}, cancelled);
    const blocked = (await firstRetry.handlers.get("erasure:new-pii:resume")!(
      TRUSTED,
    )) as { state: string; reason: string };
    expect(blocked).toEqual({ state: "blocked", reason: "user_cancelled" });
    expect(cancelled).toHaveBeenCalledOnce();
    expect(fs.readFileSync(file, "utf8")).toBe(originalBytes);
    expect(rows.has(CUSTOMERS)).toBe(true);

    const confirmed = vi.fn(async () => true);
    const secondRetry = register(db, () => {}, confirmed);
    const pending = (await secondRetry.handlers.get("erasure:new-pii:resume")!(
      TRUSTED,
    )) as { state: string };
    expect(pending.state).toBe("pending");
    expect(confirmed).toHaveBeenCalledOnce();
    expect(loadNewPiiErasureJournal(dir)?.confirmed_at).not.toBe(
      "2999-01-01T00:00:00.000Z",
    );
  });

  it("keeps the resumed operation pending when no renderer can acknowledge", async () => {
    const { db, rows } = makeDatabase(seeded());
    const original = register(db);
    await original.handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(TRUSTED);
    const resumed = register(
      db,
      () => {},
      async () => true,
      [],
    );

    const result = (await resumed.handlers.get("erasure:new-pii:resume")!(
      TRUSTED,
    )) as { state: string; waitingRenderers: number };

    expect(result).toMatchObject({ state: "pending", waitingRenderers: 0 });
    expect(rows.has("open3dcalc_consent_v1")).toBe(true);
    expect(newPiiErasureLocksPii(dir)).toBe(true);
  });

  it("requires main-process confirmation and leaves no authorization on cancel", async () => {
    const confirm = vi.fn(async () => false);
    const { handlers } = register(makeDatabase().db, () => {}, confirm);
    await expect(
      handlers.get(NEW_PII_ERASURE_CHANNELS.authorize)!(TRUSTED),
    ).rejects.toThrow(/user_cancelled/);
    expect(confirm).toHaveBeenCalledOnce();
    expect(fs.existsSync(path.join(dir, "new-pii-erasure-journal.json"))).toBe(
      false,
    );

    await expect(
      Promise.resolve().then(() =>
        handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(TRUSTED, "guessed-token"),
      ),
    ).rejects.toThrow(/no_request/);
  });

  it("rejects a mismatched token even when start is invoked directly over IPC", async () => {
    const { handlers } = register(makeDatabase(seeded()).db);
    const authorization = (await handlers.get(
      NEW_PII_ERASURE_CHANNELS.authorize,
    )!(TRUSTED)) as { token: string };
    await expect(
      Promise.resolve().then(() =>
        handlers.get(NEW_PII_ERASURE_CHANNELS.start)!(TRUSTED, "foreign-token"),
      ),
    ).rejects.toThrow(/binding_mismatch/);
    expect(authorization.token).not.toBe("foreign-token");
  });
});
