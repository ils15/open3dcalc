/** @vitest-environment node */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fixture from "../../docs/privacy/SPEC-01-manifest-fixture.json";
import { canonicalJson } from "../../src/shared/lib/canonicalJson.js";
import {
  createNewPiiErasureJournal,
  newPiiErasureTargets,
} from "../../src/shared/lib/localData/newPiiErasureJournal.js";
import { isValidConsentRecordValue } from "../consentRecord.js";
import { registerDatabaseStorageHandlers } from "../databaseIpc.js";
import {
  CONSENT_IPC_CHANNELS,
  registerConsentHandlers,
} from "../consentIpc.js";
import {
  newPiiErasureJournalPath,
  newPiiErasureLocksPii,
} from "../newPiiErasure.js";
import {
  clearConsentWithdrawalLock,
  consentWithdrawalLockPath,
  consentWithdrawalLocksPii,
  persistConsentWithdrawalLock,
} from "../consentWithdrawalGate.js";
import {
  registerPasswordlessPiiHandlers,
  NEW_PII_CHANNELS,
} from "../newPiiIpc.js";
import {
  LEGACY_MIGRATION_CHANNELS,
  registerLegacyDesktopMigrationHandlers,
} from "../legacyDesktopMigration.js";
import { requestWithdrawal } from "../withdrawalJournal.js";
import type { MinimalStorageDb } from "../storageRows.js";

const PROFILE = "f".repeat(64);
const CUSTOMER_KEY = "open3dcalc_pwless_customers_v1";
const TRUSTED_EVENTS = [
  { sender: { id: 11 }, senderFrame: { url: "synthetic trusted frame" } },
  { sender: { id: 22 }, senderFrame: { url: "synthetic trusted frame" } },
];

function digest(value: unknown): string {
  return `sha256:${createHash("sha256")
    .update(canonicalJson(value), "utf8")
    .digest("hex")}`;
}

function makeReceipt(receiptId: string, grantedAt = new Date().toISOString()) {
  return {
    receipt_id: receiptId,
    receipt_version: "1.0",
    policy_version: fixture.policy_version,
    policy_hash: digest(fixture),
    granted_at: grantedAt,
    scope: ["customers", "quotes", "history"],
    legal_basis: "consent" as const,
    purposes: ["issue_quotes"],
    withdrawn_at: null,
  };
}

function envelope(state: Record<string, unknown>): string {
  return JSON.stringify({ state, version: 1 });
}

function makeDatabase(seed: Array<[string, string]> = []) {
  const rows = new Map<string, string>(seed);
  const calls: string[] = [];
  let failConsentWrite = false;
  const db = {
    prepare(sql: string) {
      return {
        get(...params: unknown[]) {
          calls.push(`get:${sql}`);
          if (sql.includes("SELECT value FROM storage")) {
            const value = rows.get(String(params[0]));
            return value === undefined ? undefined : { value };
          }
          if (sql.includes("SELECT value, updated_at FROM storage")) {
            const value = rows.get(String(params[0]));
            return value === undefined ? undefined : { value, updated_at: 1 };
          }
          return undefined;
        },
        run(...params: unknown[]) {
          calls.push(`run:${sql}`);
          if (failConsentWrite && params[0] === "open3dcalc_consent_v1") {
            throw new Error("synthetic consent write failure");
          }
          if (sql.includes("INSERT INTO storage")) {
            rows.set(String(params[0]), String(params[1]));
          } else if (sql.includes("DELETE FROM storage")) {
            rows.delete(String(params[0]));
          }
          return undefined;
        },
        all() {
          calls.push(`all:${sql}`);
          return [];
        },
      };
    },
  };
  return {
    db: db as MinimalStorageDb,
    rows,
    calls,
    failConsentWrite: (value: boolean) => (failConsentWrite = value),
  };
}

function register(db: MinimalStorageDb, dir: string) {
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  const ipcMain = {
    handle: vi.fn(
      (channel: string, handler: (...args: unknown[]) => unknown) => {
        handlers.set(channel, handler);
      },
    ),
  };
  const assertTrustedSender = (event: unknown): void => {
    if (!event || typeof event !== "object") throw new Error("untrusted");
  };
  registerConsentHandlers(
    ipcMain as never,
    { $client: db },
    assertTrustedSender as never,
    dir,
    PROFILE,
  );
  registerPasswordlessPiiHandlers(
    ipcMain as never,
    { $client: db },
    assertTrustedSender as never,
    dir,
    PROFILE,
  );
  registerLegacyDesktopMigrationHandlers(
    ipcMain as never,
    { $client: db },
    assertTrustedSender as never,
    dir,
    PROFILE,
  );
  return handlers;
}

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "o3dc-consent-ipc-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("Desktop consent withdrawal gate", () => {
  it("does not let an unvalidated legacy withdrawal journal masquerade as the canonical consent lock", () => {
    const active = makeReceipt("synthetic-active-receipt");
    const database = makeDatabase([
      [
        "open3dcalc_consent_v1",
        envelope({
          consentGiven: true,
          consentDate: Date.parse(active.granted_at),
          receipt: active,
          receiptDigest: digest(active),
          withdrawnReceipts: [],
        }),
      ],
    ]);
    requestWithdrawal(dir, {
      requestId: "synthetic-unvalidated-request",
      profile: PROFILE,
      targets: [{ surface: "sqlite_storage_table", id: CUSTOMER_KEY }],
      receiptId: "unvalidated-receipt-id",
      nonce: "synthetic-legacy-nonce",
      issuedAt: "2026-10-07T00:00:00.000Z",
      expiresAt: "2026-10-07T00:10:00.000Z",
    });
    const handlers = register(database.db, dir);

    expect(
      handlers.get(CONSENT_IPC_CHANNELS.status)!(TRUSTED_EVENTS[0]),
    ).toEqual({ locked: false });
    expect(newPiiErasureLocksPii(dir)).toBe(false);
  });

  it("turns a generic consent withdrawal write into a durable main-process lock before persistence", async () => {
    const active = makeReceipt("synthetic-generic-write-receipt");
    const withdrawnAt = new Date().toISOString();
    const withdrawn = { ...active, withdrawn_at: withdrawnAt };
    const pii = JSON.stringify({
      state: { customers: [{ id: "fixture-2" }] },
      version: 1,
    });
    const database = makeDatabase([
      [
        "open3dcalc_consent_v1",
        envelope({
          consentGiven: true,
          consentDate: Date.parse(active.granted_at),
          receipt: active,
          receiptDigest: digest(active),
          withdrawnReceipts: [],
        }),
      ],
      [CUSTOMER_KEY, pii],
    ]);
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    registerDatabaseStorageHandlers(
      {
        handle: (channel, handler) => handlers.set(channel, handler),
      } as never,
      { $client: database.db },
      () => {},
      { piiWriteLockDir: dir, consentWithdrawalProfile: PROFILE },
    );

    const nextConsent = envelope({
      consentGiven: false,
      consentDate: null,
      receipt: null,
      receiptDigest: null,
      withdrawnReceipts: [withdrawn],
    });
    await handlers.get("db:save")!(
      TRUSTED_EVENTS[0],
      "open3dcalc_consent_v1",
      nextConsent,
    );

    expect(fs.existsSync(consentWithdrawalLockPath(dir))).toBe(true);
    expect(database.rows.get("open3dcalc_consent_v1")).toBe(nextConsent);
    expect(database.rows.get(CUSTOMER_KEY)).toBe(pii);
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(true);
  });

  it("withdraws durably before acknowledgement and blocks direct IPC across windows without deleting PII", async () => {
    const active = makeReceipt("synthetic-prior-receipt");
    const pii = JSON.stringify({
      state: { customers: [{ id: "fixture-1" }] },
      version: 1,
    });
    const database = makeDatabase([
      [
        "open3dcalc_consent_v1",
        envelope({
          consentGiven: true,
          consentDate: Date.parse(active.granted_at),
          receipt: active,
          receiptDigest: digest(active),
          withdrawnReceipts: [],
        }),
      ],
      [CUSTOMER_KEY, pii],
    ]);
    const handlers = register(database.db, dir);
    const result = (await handlers.get(CONSENT_IPC_CHANNELS.withdraw)!(
      TRUSTED_EVENTS[0],
      active.receipt_id,
    )) as { state: string; locked: boolean; withdrawnAt: string };

    expect(result).toMatchObject({ state: "withdrawn", locked: true });
    expect(fs.existsSync(consentWithdrawalLockPath(dir))).toBe(true);
    const persistedConsent = database.rows.get("open3dcalc_consent_v1");
    expect(isValidConsentRecordValue(persistedConsent)).toBe(true);
    expect(
      JSON.parse(persistedConsent!).state.withdrawnReceipts[0],
    ).toMatchObject({
      receipt_id: active.receipt_id,
      withdrawn_at: result.withdrawnAt,
    });
    expect(database.rows.get(CUSTOMER_KEY)).toBe(pii);

    for (const event of TRUSTED_EVENTS) {
      await expect(
        handlers.get(NEW_PII_CHANNELS.load)!(event, CUSTOMER_KEY),
      ).rejects.toMatchObject({ reason: "withdrawal_pending" });
      await expect(
        handlers.get(NEW_PII_CHANNELS.save)!(event, CUSTOMER_KEY, pii),
      ).rejects.toMatchObject({ reason: "withdrawal_pending" });
      const preview = handlers.get(LEGACY_MIGRATION_CHANNELS.detect)!(
        event,
      ) as {
        blocked: boolean;
        blockReasons: string[];
      };
      expect(preview).toMatchObject({
        blocked: true,
        blockReasons: ["deletion_lock_active"],
      });
      expect(() =>
        handlers.get(LEGACY_MIGRATION_CHANNELS.apply)!(event),
      ).toThrow(/deletion_lock_active/);
    }

    const afterRestart = register(database.db, dir);
    expect(
      afterRestart.get(CONSENT_IPC_CHANNELS.status)!(TRUSTED_EVENTS[1]),
    ).toEqual({
      locked: true,
    });
    await expect(
      afterRestart.get(NEW_PII_CHANNELS.load)!(TRUSTED_EVENTS[1], CUSTOMER_KEY),
    ).rejects.toMatchObject({ reason: "withdrawal_pending" });
    expect(database.rows.get(CUSTOMER_KEY)).toBe(pii);
  });

  it("persists a valid reconsent receipt before unlocking, and retains the lock on failure or crash retry", async () => {
    const prior = makeReceipt("synthetic-prior-receipt");
    const initial = envelope({
      consentGiven: true,
      consentDate: Date.parse(prior.granted_at),
      receipt: prior,
      receiptDigest: digest(prior),
      withdrawnReceipts: [],
    });
    const database = makeDatabase([["open3dcalc_consent_v1", initial]]);
    let handlers = register(database.db, dir);
    const withdrawn = (await handlers.get(CONSENT_IPC_CHANNELS.withdraw)!(
      TRUSTED_EVENTS[0],
      prior.receipt_id,
    )) as { withdrawnAt: string };
    const replacement = makeReceipt(
      "synthetic-reconsent-receipt",
      new Date(Date.parse(withdrawn.withdrawnAt) + 1000).toISOString(),
    );

    expect(() =>
      handlers.get(CONSENT_IPC_CHANNELS.reconsent)!(TRUSTED_EVENTS[0], {
        receipt: replacement,
        digest: "sha256:invalid",
      }),
    ).toThrow(/receipt_invalid/);
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(true);

    database.failConsentWrite(true);
    expect(() =>
      handlers.get(CONSENT_IPC_CHANNELS.reconsent)!(TRUSTED_EVENTS[0], {
        receipt: replacement,
        digest: digest(replacement),
      }),
    ).toThrow(/synthetic consent write failure/);
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(true);
    database.failConsentWrite(false);

    const unlink = vi.spyOn(fs, "unlinkSync").mockImplementation((file) => {
      if (String(file) === consentWithdrawalLockPath(dir)) {
        const saved = database.rows.get("open3dcalc_consent_v1");
        expect(JSON.parse(saved!).state.receipt).toEqual(replacement);
        throw new Error("synthetic crash before lock removal");
      }
      return;
    });
    expect(() =>
      handlers.get(CONSENT_IPC_CHANNELS.reconsent)!(TRUSTED_EVENTS[0], {
        receipt: replacement,
        digest: digest(replacement),
      }),
    ).toThrow(/synthetic crash before lock removal/);
    expect(unlink).toHaveBeenCalledOnce();
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(true);

    vi.mocked(fs.unlinkSync).mockRestore();
    handlers = register(database.db, dir);
    const ack = handlers.get(CONSENT_IPC_CHANNELS.reconsent)!(
      TRUSTED_EVENTS[1],
      { receipt: replacement, digest: digest(replacement) },
    );
    expect(ack).toMatchObject({
      state: "reconsented",
      locked: false,
      receiptId: replacement.receipt_id,
    });
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(false);
    expect(fs.existsSync(consentWithdrawalLockPath(dir))).toBe(false);
    await expect(
      handlers.get(NEW_PII_CHANNELS.load)!(TRUSTED_EVENTS[1], CUSTOMER_KEY),
    ).resolves.toBeNull();
  });

  it("does not let consent transitions report unlocked or write a receipt during erasure finalization", async () => {
    const prior = makeReceipt("synthetic-prior-receipt");
    const database = makeDatabase([
      [
        "open3dcalc_consent_v1",
        envelope({
          consentGiven: true,
          consentDate: Date.parse(prior.granted_at),
          receipt: prior,
          receiptDigest: digest(prior),
          withdrawnReceipts: [],
        }),
      ],
    ]);
    const handlers = register(database.db, dir);
    const withdrawal = (await handlers.get(CONSENT_IPC_CHANNELS.withdraw)!(
      TRUSTED_EVENTS[0],
      prior.receipt_id,
    )) as { withdrawnAt: string };

    const targets = newPiiErasureTargets();
    const scopeHash = createHash("sha256")
      .update(
        targets
          .map(({ surface, id }) => `${surface}\0${id}`)
          .sort()
          .join("\n"),
        "utf8",
      )
      .digest("hex");
    const journal = createNewPiiErasureJournal({
      requestId: "synthetic-erasure-request",
      profile: PROFILE,
      targets,
      scopeHash,
      confirmedAt: "2026-10-07T00:00:00.000Z",
      nonce: "synthetic-erasure-token",
      issuedAt: "2026-10-07T00:00:00.000Z",
      expiresAt: "2026-10-07T00:10:00.000Z",
    });
    journal.claimed_nonce = journal.nonce;
    journal.state = "erase_finalizing";
    fs.writeFileSync(newPiiErasureJournalPath(dir), JSON.stringify(journal));

    const withdrawnValue = database.rows.get("open3dcalc_consent_v1");
    expect(
      handlers.get(CONSENT_IPC_CHANNELS.status)!(TRUSTED_EVENTS[0]),
    ).toEqual({ locked: true });
    expect(() =>
      handlers.get(CONSENT_IPC_CHANNELS.reconsent)!(TRUSTED_EVENTS[0], {
        receipt: makeReceipt(
          "synthetic-reconsent-during-erasure",
          new Date(Date.parse(withdrawal.withdrawnAt) + 1000).toISOString(),
        ),
        digest: "sha256:unused",
      }),
    ).toThrow(/erasure_pending/);
    expect(() =>
      handlers.get(CONSENT_IPC_CHANNELS.withdraw)!(
        TRUSTED_EVENTS[0],
        prior.receipt_id,
      ),
    ).toThrow(/erasure_pending/);
    expect(database.rows.get("open3dcalc_consent_v1")).toBe(withdrawnValue);
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(true);
  });

  it("does not lock on policy 2.0 upgrade when a prior 1.9 withdrawal was already reconsented", async () => {
    const withdrawn19 = {
      receipt_id: "prior-19-withdrawn",
      receipt_version: "1.0",
      policy_version: "1.9",
      policy_hash: digest({ policy_version: "1.9", keys: [] }),
      granted_at: "2026-09-01T00:00:00.000Z",
      scope: ["customers", "quotes", "history"],
      legal_basis: "consent" as const,
      purposes: ["issue_quotes"],
      withdrawn_at: "2026-09-02T00:00:00.000Z",
    };
    const active19 = {
      receipt_id: "prior-19-reconsented",
      receipt_version: "1.0",
      policy_version: "1.9",
      policy_hash: digest({ policy_version: "1.9", keys: [] }),
      granted_at: "2026-09-03T00:00:00.000Z",
      scope: ["customers", "quotes", "history"],
      legal_basis: "consent" as const,
      purposes: ["issue_quotes"],
      withdrawn_at: null,
    };
    const pii = JSON.stringify({
      state: { customers: [{ id: "existing-customer" }] },
      version: 1,
    });
    const database = makeDatabase([
      [
        "open3dcalc_consent_v1",
        envelope({
          consentGiven: true,
          consentDate: Date.parse(active19.granted_at),
          receipt: active19,
          receiptDigest: digest(active19),
          withdrawnReceipts: [withdrawn19],
        }),
      ],
      [CUSTOMER_KEY, pii],
    ]);
    const handlers = register(database.db, dir);
    registerDatabaseStorageHandlers(
      {
        handle: (channel, handler) => handlers.set(channel, handler),
      } as never,
      { $client: database.db },
      () => {},
      { piiWriteLockDir: dir, consentWithdrawalProfile: PROFILE },
    );

    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(false);
    expect(
      handlers.get(CONSENT_IPC_CHANNELS.status)!(TRUSTED_EVENTS[0]),
    ).toEqual({ locked: false });
    await expect(
      handlers.get(NEW_PII_CHANNELS.load)!(TRUSTED_EVENTS[0], CUSTOMER_KEY),
    ).resolves.toBe(pii);

    const receipt20 = makeReceipt(
      "upgraded-20-receipt",
      "2026-10-15T00:00:00.000Z",
    );
    const upgradedConsent = envelope({
      privacyBannerDismissed: true,
      consentGiven: true,
      consentDate: Date.parse(receipt20.granted_at),
      receipt: receipt20,
      receiptDigest: digest(receipt20),
      withdrawnReceipts: [withdrawn19],
    });
    await expect(
      handlers.get("db:save")!(
        TRUSTED_EVENTS[0],
        "open3dcalc_consent_v1",
        upgradedConsent,
      ),
    ).resolves.toBeUndefined();
    expect(database.rows.get("open3dcalc_consent_v1")).toBe(upgradedConsent);
  });

  it("allows consent:reconsent for a legacy active withdrawal without a lock file", () => {
    const withdrawnLegacy = {
      ...makeReceipt("legacy-withdrawn-id", "2026-09-01T00:00:00.000Z"),
      policy_version: "1.9",
      withdrawn_at: "2026-09-02T00:00:00.000Z",
    };
    const database = makeDatabase([
      [
        "open3dcalc_consent_v1",
        envelope({
          consentGiven: false,
          consentDate: null,
          receipt: null,
          receiptDigest: null,
          withdrawnReceipts: [withdrawnLegacy],
        }),
      ],
    ]);
    const handlers = register(database.db, dir);

    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(true);
    expect(
      handlers.get(CONSENT_IPC_CHANNELS.status)!(TRUSTED_EVENTS[0]),
    ).toEqual({ locked: true });

    const replacement = makeReceipt(
      "legacy-reconsent-id",
      "2026-10-15T00:00:00.000Z",
    );
    const ack = handlers.get(CONSENT_IPC_CHANNELS.reconsent)!(
      TRUSTED_EVENTS[0],
      { receipt: replacement, digest: digest(replacement) },
    );
    expect(ack).toMatchObject({
      state: "reconsented",
      locked: false,
      receiptId: replacement.receipt_id,
    });
    expect(consentWithdrawalLocksPii(database.db, dir, PROFILE)).toBe(false);
  });

  it("skips directory fsync on win32 while still fsyncing the temp lock file", () => {
    const descriptorDescriptor = Object.getOwnPropertyDescriptor(
      process,
      "platform",
    );
    Object.defineProperty(process, "platform", { value: "win32" });
    const realOpen = fs.openSync.bind(fs);
    const realFsync = fs.fsyncSync.bind(fs);
    const syncedFds: number[] = [];
    const openSpy = vi.spyOn(fs, "openSync").mockImplementation(((
      file: fs.PathLike,
      flags: fs.OpenMode,
      mode?: fs.Mode,
    ) => {
      if (path.resolve(String(file)) === path.resolve(dir)) {
        throw Object.assign(new Error("EPERM: operation not permitted"), {
          code: "EPERM",
        });
      }
      return realOpen(file, flags, mode);
    }) as typeof fs.openSync);
    const fsyncSpy = vi.spyOn(fs, "fsyncSync").mockImplementation((fd) => {
      syncedFds.push(fd);
      return realFsync(fd);
    });

    try {
      const lock = persistConsentWithdrawalLock(
        dir,
        PROFILE,
        "win32-receipt",
        "2026-10-07T00:00:00.000Z",
      );
      expect(lock.receiptId).toBe("win32-receipt");
      expect(syncedFds).toHaveLength(1);
      expect(fs.existsSync(consentWithdrawalLockPath(dir))).toBe(true);

      clearConsentWithdrawalLock(dir, PROFILE, "win32-receipt");
      expect(fs.existsSync(consentWithdrawalLockPath(dir))).toBe(false);
      expect(openSpy).not.toHaveBeenCalledWith(dir, "r");
      expect(fsyncSpy).toHaveBeenCalledTimes(1);
    } finally {
      fsyncSpy.mockRestore();
      openSpy.mockRestore();
      if (descriptorDescriptor) {
        Object.defineProperty(process, "platform", descriptorDescriptor);
      }
    }
  });
});
