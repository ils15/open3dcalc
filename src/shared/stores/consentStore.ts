import { create } from "zustand";
import { persist } from "zustand/middleware";
import { manifestStorage } from "@/shared/lib/manifestStorage";
import {
  annotateWithdrawn,
  issueReceipt,
  type ConsentReceipt,
} from "@/shared/lib/consentReceipt";
import { evaluateReceipt, receiptDigest } from "@/shared/lib/consentReceipt";
import {
  isWithdrawalPending,
  registerWebErasureScrubber,
  registerWithdrawalScrubber,
  setWithdrawalPending,
} from "@/shared/lib/localDataLifecycle";
import {
  isWebPiiErasureLocked,
  WEB_PII_ERASURE_CONSENT_KEY,
} from "@/shared/lib/webPiiErasureJournal";
import { hasWebPiiErasureJournal } from "@/shared/lib/webPiiErasure";
import { isBetaChannel } from "@/shared/config/betaChannel";
import {
  webPiiDatabase,
  WebPiiDatabaseError,
} from "@/shared/lib/webPiiDatabase";
import { setDemoPersistenceSuppressed } from "@/shared/lib/manifestStorage";
import { withoutWebPiiPersistence } from "@/shared/lib/webPiiPersistence";
import { useCustomerStore } from "./customerStore";
import { useQuoteStore } from "./quoteStore";
import { useHistoryStore } from "./historyStore";
import { useCalculatorStore } from "./calculatorStore";
import { useDemoModeStore } from "./demoModeStore";
import { useWizardStore } from "./wizardStore";

/**
 * Consent store (D1.1 S8) — SPEC-04.
 *
 * The PROOF of consent is the tamper-evident receipt bound to the exact
 * policy hash — `consentGiven` is derived from a valid receipt, never from
 * tutorial/onboarding/migration flags or banner dismissal (SPEC-04 §2).
 * Stored via the gated storage (manifest key `open3dcalc_consent_v1`:
 * class consent_record, sync never, export never — it never leaves the
 * device).
 *
 * T5.1: migration consent is a SEPARATE grant from the first-run one. It
 * carries its own scope/purpose, issues its own receipt, and lives beside the
 * first-run grant without sharing its state — so withdrawing or resetting one
 * never touches the other.
 */

/** T5.1: scope of the migration grant — the migrated history only. */
export const MIGRATION_CONSENT_SCOPE: string[] = ["history"];

/** T5.1: purpose of the migration grant — the legacy-history import. */
export const MIGRATION_CONSENT_PURPOSES: string[] = [
  "legacy_history_migration",
];

interface ConsentStore {
  privacyBannerDismissed: boolean;
  /** Derived mirror of the receipt state (UI convenience only). */
  consentGiven: boolean;
  consentDate: number | null;
  receipt: ConsentReceipt | null;
  receiptDigest: string | null;
  /** §6: withdrawn receipts are kept as the audit record. */
  withdrawnReceipts: ConsentReceipt[];

  /** T5.1: derived mirror of the migration receipt (UI convenience only). */
  migrationConsentGiven: boolean;
  migrationConsentDate: number | null;
  migrationReceipt: ConsentReceipt | null;
  migrationReceiptDigest: string | null;
  /** §6: withdrawn migration receipts are kept as the audit record. */
  withdrawnMigrationReceipts: ConsentReceipt[];

  dismissBanner(): void;
  giveConsent(): Promise<void>;
  /** §6 withdrawal: revoke consent while preserving every stored data record. */
  withdrawConsent(): Promise<void>;
  resetConsent(): void;
  needsConsent(): boolean;

  /**
   * T5.1: grant migration consent under its own scope/purpose. Emits a
   * distinct receipt and never reuses `giveConsent`/`consentGiven`.
   */
  grantMigrationConsent(): Promise<void>;
  /** T5.1: withdraw the migration grant, keeping the receipt as audit. */
  withdrawMigrationConsent(): Promise<void>;
  resetMigrationConsent(): void;
  needsMigrationConsent(): boolean;
}

const CONSENT_STORAGE_KEY = "open3dcalc_consent_v1";

type ConsentPersistedData = Pick<
  ConsentStore,
  | "privacyBannerDismissed"
  | "consentGiven"
  | "consentDate"
  | "receipt"
  | "receiptDigest"
  | "withdrawnReceipts"
  | "migrationConsentGiven"
  | "migrationConsentDate"
  | "migrationReceipt"
  | "migrationReceiptDigest"
  | "withdrawnMigrationReceipts"
>;

function persistedConsentValue(data: ConsentPersistedData): string {
  return JSON.stringify({ state: data, version: 1 });
}

function isDesktopRuntime(): boolean {
  return (
    typeof navigator !== "undefined" && navigator.userAgent.includes("Electron")
  );
}

/** Persist a consent transition to Desktop SQLite and verify the durable bytes. */
async function persistDesktopConsent(
  data: ConsentPersistedData,
): Promise<void> {
  if (!isDesktopRuntime()) return;
  const db = window.electronAPI?.db;
  if (!db) throw new Error("Desktop consent persistence unavailable");
  const value = persistedConsentValue(data);
  await db.save(CONSENT_STORAGE_KEY, value);
  const persisted = await db.load(CONSENT_STORAGE_KEY);
  if (persisted !== value) {
    throw new Error("Desktop consent persistence could not be verified");
  }
}

async function persistAndVerifyConsent(
  data: ConsentPersistedData,
  receipt: ConsentReceipt,
  digest: string,
  set: (data: Partial<ConsentStore>) => void,
): Promise<void> {
  if (isDesktopRuntime()) {
    await persistDesktopConsent(data);
    set(data);
  } else {
    set(data);
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw !== persistedConsentValue(data)) {
      throw new Error("Consent persistence could not be verified");
    }
  }

  const evaluation = await evaluateReceipt({ receipt, digest });
  if (!evaluation.consentGiven) {
    throw new Error("Persisted consent receipt could not be verified");
  }
}

function hasPriorWithdrawal(receipts: readonly ConsentReceipt[]): boolean {
  return receipts.some((receipt) => receipt.withdrawn_at !== null);
}

function consentStorage(): ReturnType<
  typeof manifestStorage<ConsentPersistedData>
> {
  const storage = manifestStorage<ConsentPersistedData>();
  if (!storage) return storage;
  return {
    getItem: (name) =>
      isWebPiiErasureLocked() && name === WEB_PII_ERASURE_CONSENT_KEY
        ? null
        : storage.getItem(name),
    setItem: (name, value) => {
      if (isWebPiiErasureLocked()) return;
      return storage.setItem(name, value);
    },
    removeItem: (name) => {
      if (isWebPiiErasureLocked()) return;
      return storage.removeItem(name);
    },
  };
}

async function unlockStableWebAfterReconsent(): Promise<void> {
  if (isBetaChannel || isDesktopRuntime()) return;
  try {
    setWithdrawalPending(true);
    if (!(await webPiiDatabase.isPiiDeletionLocked())) {
      await webPiiDatabase.setPiiDeletionLock(true);
    }
    if (!(await webPiiDatabase.isPiiDeletionLocked())) {
      throw new Error("Web PII deletion lock could not be confirmed");
    }
    const { initWebPiiPersistence } =
      await import("@/shared/lib/webPiiStartup");
    await initWebPiiPersistence(webPiiDatabase, {
      allowLockedReadOnlyBootstrap: true,
    });
    if (!(await webPiiDatabase.isPiiDeletionLocked())) {
      throw new Error("Web PII lock changed during reconsent hydration");
    }
    await webPiiDatabase.setPiiDeletionLock(false);
    if (await webPiiDatabase.isPiiDeletionLocked()) {
      throw new Error("Web PII deletion lock could not be released");
    }
    // Keep the in-memory gate closed until the caller persists the active
    // consent mirror, then releases that gate as its final activation step.
  } catch (error) {
    setWithdrawalPending(true);
    await webPiiDatabase.setPiiDeletionLock(true).catch(() => undefined);
    throw error;
  }
}

/** Clear renderer-held PII without changing any persisted user records. */
function scrubRendererPiiState(): void {
  withoutWebPiiPersistence(() => {
    setDemoPersistenceSuppressed(true);
    try {
      useDemoModeStore.setState({ isActive: false, snapshot: null });
      useCalculatorStore.setState({
        productName: "",
        history: [],
        lastHistoryKey: null,
      });
      const { draft } = useWizardStore.getState();
      useWizardStore.setState({ draft: { ...draft, productName: "" } });
      useCustomerStore.setState({ customers: [], searchQuery: "" });
      useQuoteStore.setState({ quotes: [], nextNumber: 1, searchQuery: "" });
      useHistoryStore.setState({ entries: [], search: "" });
    } finally {
      setDemoPersistenceSuppressed(false);
    }
  });
}

function scrubConsentForWebErasure(): void {
  useConsentStore.setState({
    privacyBannerDismissed: false,
    consentGiven: false,
    consentDate: null,
    receipt: null,
    receiptDigest: null,
    withdrawnReceipts: [],
    migrationConsentGiven: false,
    migrationConsentDate: null,
    migrationReceipt: null,
    migrationReceiptDigest: null,
    withdrawnMigrationReceipts: [],
  });
}

registerWithdrawalScrubber(scrubRendererPiiState);
registerWebErasureScrubber(scrubConsentForWebErasure);

export const useConsentStore = create<ConsentStore>()(
  persist(
    (set, get) => ({
      privacyBannerDismissed: false,
      consentGiven: false,
      consentDate: null,
      receipt: null,
      receiptDigest: null,
      withdrawnReceipts: [],

      migrationConsentGiven: false,
      migrationConsentDate: null,
      migrationReceipt: null,
      migrationReceiptDigest: null,
      withdrawnMigrationReceipts: [],

      dismissBanner: () => set({ privacyBannerDismissed: true }),

      giveConsent: async () => {
        if (!isDesktopRuntime() && !isBetaChannel && isWebPiiErasureLocked()) {
          throw new Error("Web PII erasure is pending");
        }
        if (
          !isDesktopRuntime() &&
          !isBetaChannel &&
          hasWebPiiErasureJournal()
        ) {
          let erasurePending: boolean;
          try {
            erasurePending = await webPiiDatabase.isPiiErasurePending();
          } catch {
            throw new Error("Web PII erasure status is unavailable");
          }
          if (erasurePending) {
            throw new Error("Web PII erasure is pending");
          }
        }
        const state = get();
        const hasWithdrawn = hasPriorWithdrawal(state.withdrawnReceipts);
        const unresolvedWithdrawal =
          hasUnresolvedConsentWithdrawal() || isWithdrawalPending();
        // A Web reload may have crashed after the user explicitly granted a new
        // receipt but before the IndexedDB write lock was released. Reuse only
        // that valid, post-withdrawal receipt for the CURRENT policy when the
        // user explicitly retries; never reuse a prior-policy receipt across a
        // policy upgrade (e.g. 1.8/1.9 -> 2.0).
        let receipt: ConsentReceipt;
        let digest: string;
        const latestWithdrawalAt = state.withdrawnReceipts
          .map((item) => item.withdrawn_at)
          .filter((at): at is string => at !== null)
          .sort()
          .at(-1);
        const pendingReceipt = state.receipt;
        const canReusePendingReceipt =
          hasWithdrawn &&
          pendingReceipt !== null &&
          latestWithdrawalAt !== undefined &&
          pendingReceipt.granted_at > latestWithdrawalAt &&
          state.receiptDigest !== null &&
          (
            await evaluateReceipt({
              receipt: pendingReceipt,
              digest: state.receiptDigest,
            })
          ).consentGiven;
        if (canReusePendingReceipt) {
          receipt = pendingReceipt;
          digest = state.receiptDigest!;
        } else {
          // §3: issue a receipt bound to the CURRENT policy (SPEC-01).
          const issued = await issueReceipt(
            ["customers", "quotes", "history", "dashboard"],
            ["issue_quotes", "cross_device_sync"],
          );
          receipt = issued.receipt;
          digest = issued.digest;
        }

        const evaluation = await evaluateReceipt({ receipt, digest });
        if (!evaluation.consentGiven) return;

        if (isDesktopRuntime()) {
          const api = window.electronAPI?.consent;
          const mainLocked =
            unresolvedWithdrawal ||
            (hasWithdrawn &&
              typeof api?.status === "function" &&
              (await api.status().then(
                (status) => status?.locked === true,
                () => false,
              )));
          if (mainLocked) {
            if (receipt.withdrawn_at !== null) {
              throw new Error("withdrawn consent receipts cannot be reused");
            }
            const activeReceipt: ConsentReceipt & { withdrawn_at: null } = {
              ...receipt,
              withdrawn_at: null,
            };
            if (!api) {
              throw new Error("main-process consent reconsent is unavailable");
            }
            // Main validates the policy-bound receipt, persists and reads it
            // back, then clears the durable lock. Never write an active receipt
            // from the renderer or infer that a failed IPC released the lock.
            const result = await api.reconsent(activeReceipt, digest);
            if (
              result?.state !== "reconsented" ||
              result.locked !== false ||
              result.receiptId !== activeReceipt.receipt_id ||
              result.grantedAt !== activeReceipt.granted_at
            ) {
              throw new Error("Desktop reconsent was not verified by main");
            }
            setWithdrawalPending(false);
            set({
              ...state,
              privacyBannerDismissed: true,
              consentGiven: true,
              consentDate: Date.parse(activeReceipt.granted_at),
              receipt: activeReceipt,
              receiptDigest: digest,
            });
            return;
          }
        }

        const needsWebUnlock =
          !isDesktopRuntime() &&
          !isBetaChannel &&
          (isWithdrawalPending() ||
            (hasWithdrawn &&
              (hasUnresolvedConsentWithdrawal() ||
                (await webPiiDatabase
                  .isPiiDeletionLocked()
                  .catch((error: unknown) => {
                    if (
                      error instanceof WebPiiDatabaseError &&
                      error.code === "indexeddb_unavailable"
                    ) {
                      return false;
                    }
                    throw error;
                  })))));

        const grantedAtMs = Date.parse(receipt.granted_at);
        const consentDate = Number.isFinite(grantedAtMs)
          ? grantedAtMs
          : Date.now();
        // A post-withdrawal receipt is durable and verified while the write lock
        // remains engaged. Only then may the Web lock be released. Keep the
        // mirror false until release and data hydration both succeed.
        const next: ConsentPersistedData = {
          privacyBannerDismissed: true,
          consentGiven: !needsWebUnlock,
          consentDate: needsWebUnlock ? null : consentDate,
          receipt,
          receiptDigest: digest,
          withdrawnReceipts: state.withdrawnReceipts,
          migrationConsentGiven: state.migrationConsentGiven,
          migrationConsentDate: state.migrationConsentDate,
          migrationReceipt: state.migrationReceipt,
          migrationReceiptDigest: state.migrationReceiptDigest,
          withdrawnMigrationReceipts: state.withdrawnMigrationReceipts,
        };
        await persistAndVerifyConsent(next, receipt, digest, set);
        if (needsWebUnlock) {
          await unlockStableWebAfterReconsent();
          set({ consentGiven: true, consentDate: Date.now() });
          setWithdrawalPending(false);
        } else if (isWithdrawalPending()) {
          setWithdrawalPending(false);
        }
      },

      withdrawConsent: async () => {
        const state = get();
        const active = state.receipt;
        const anchor =
          active && active.withdrawn_at === null
            ? active
            : (state.withdrawnReceipts.at(-1) ?? null);
        if (!anchor) return;

        // Close the renderer gate and scrub singleton/transient state before
        // IPC or receipt readback can fail. The active receipt is retained
        // until main confirms the withdrawal, so a retry can finish safely.
        setWithdrawalPending(true);
        set({ consentGiven: false, consentDate: null });

        if (isDesktopRuntime()) {
          const api = window.electronAPI?.consent;
          if (!api) {
            throw new Error("main-process consent withdrawal is unavailable");
          }
          let result: Awaited<ReturnType<typeof api.withdraw>>;
          try {
            result = await api.withdraw(anchor.receipt_id);
            if (
              result?.state !== "withdrawn" ||
              result.locked !== true ||
              result.receiptId !== anchor.receipt_id ||
              typeof result.withdrawnAt !== "string" ||
              !Number.isFinite(Date.parse(result.withdrawnAt))
            ) {
              throw new Error("Desktop withdrawal was not verified by main");
            }
          } catch (error) {
            // Status is metadata for reconciliation only. It must never reopen
            // the renderer or turn an ambiguous withdrawal into success.
            if (typeof api.status === "function") {
              await api.status().catch(() => undefined);
            }
            throw error;
          }

          const withdrawn = annotateWithdrawn(anchor, result.withdrawnAt);
          const prior = state.withdrawnReceipts.filter(
            (receipt) => receipt.receipt_id !== withdrawn.receipt_id,
          );
          const next: ConsentPersistedData = {
            privacyBannerDismissed: state.privacyBannerDismissed,
            consentGiven: false,
            consentDate: null,
            receipt: null,
            receiptDigest: null,
            withdrawnReceipts: [...prior, withdrawn],
            migrationConsentGiven: state.migrationConsentGiven,
            migrationConsentDate: state.migrationConsentDate,
            migrationReceipt: state.migrationReceipt,
            migrationReceiptDigest: state.migrationReceiptDigest,
            withdrawnMigrationReceipts: state.withdrawnMigrationReceipts,
          };
          set(next);
          return;
        }

        const withdrawn =
          active && active.withdrawn_at === null
            ? annotateWithdrawn(active, new Date().toISOString())
            : null;
        const next: ConsentPersistedData = {
          privacyBannerDismissed: state.privacyBannerDismissed,
          consentGiven: false,
          consentDate: null,
          receipt: null,
          receiptDigest: null,
          withdrawnReceipts: withdrawn
            ? [...state.withdrawnReceipts, withdrawn]
            : state.withdrawnReceipts,
          migrationConsentGiven: state.migrationConsentGiven,
          migrationConsentDate: state.migrationConsentDate,
          migrationReceipt: state.migrationReceipt,
          migrationReceiptDigest: state.migrationReceiptDigest,
          withdrawnMigrationReceipts: state.withdrawnMigrationReceipts,
        };
        // Commit the cross-tab writer barrier before annotating the receipt.
        // Every IndexedDB writer checks this durable metadata row inside its
        // write transaction, so no peer tab can report a post-withdrawal save.
        if (!isDesktopRuntime() && !isBetaChannel) {
          await webPiiDatabase.setPiiDeletionLock(true);
        }
        if (withdrawn) {
          const expectedDigest = await receiptDigest(withdrawn);
          set(next);
          const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
          if (raw !== persistedConsentValue(next)) {
            throw new Error(
              "Consent withdrawal persistence could not be verified",
            );
          }
          const evaluation = await evaluateReceipt({
            receipt: withdrawn,
            digest: expectedDigest,
          });
          if (evaluation.status !== "withdrawn") {
            throw new Error("Consent withdrawal could not be verified");
          }
        }

        // Withdrawal stops consent-based use but preserves every data record.
      },

      resetConsent: () =>
        set({
          privacyBannerDismissed: false,
          consentGiven: false,
          consentDate: null,
        }),

      needsConsent: () => !get().consentGiven,

      grantMigrationConsent: async () => {
        // T5.1: the migration grant is bound to its OWN scope/purpose — it
        // never reuses the first-run fields above or its receipt.
        const { receipt, digest } = await issueReceipt(
          MIGRATION_CONSENT_SCOPE,
          MIGRATION_CONSENT_PURPOSES,
        );
        // Default-deny: only mark the grant after the receipt verifies.
        const evaluation = await evaluateReceipt({ receipt, digest });
        if (!evaluation.consentGiven) return;
        set({
          migrationReceipt: receipt,
          migrationReceiptDigest: digest,
          migrationConsentGiven: true,
          migrationConsentDate: Date.now(),
        });
      },

      withdrawMigrationConsent: async () => {
        const current = get().migrationReceipt;
        if (!current || current.withdrawn_at !== null) return;
        // §6.3: annotate — the receipt is kept, never re-usable. Data erasure
        // for the migration scope is a separate erasure flow, so withdrawing
        // this grant never erases data nor touches the first-run grant.
        const withdrawn = annotateWithdrawn(current, new Date().toISOString());
        set({
          migrationReceipt: null,
          migrationReceiptDigest: null,
          migrationConsentGiven: false,
          migrationConsentDate: null,
          withdrawnMigrationReceipts: [
            ...get().withdrawnMigrationReceipts,
            withdrawn,
          ],
        });
      },

      resetMigrationConsent: () =>
        set({
          migrationConsentGiven: false,
          migrationConsentDate: null,
          migrationReceipt: null,
          migrationReceiptDigest: null,
        }),

      needsMigrationConsent: () => !get().migrationConsentGiven,
    }),
    {
      name: "open3dcalc_consent_v1",
      version: 1,
      storage: consentStorage(),
    },
  ),
);

/** Whether a withdrawal or consent transition still requires explicit recovery. */
export function hasUnresolvedConsentWithdrawal(): boolean {
  const { consentGiven, receipt, withdrawnReceipts } =
    useConsentStore.getState();
  if (receipt?.withdrawn_at === null && !consentGiven) return true;
  const latestWithdrawalAt = withdrawnReceipts
    .map((item) => item.withdrawn_at)
    .filter((at): at is string => at !== null)
    .sort()
    .at(-1);
  if (!latestWithdrawalAt) return false;
  return (
    !receipt ||
    receipt.withdrawn_at !== null ||
    receipt.granted_at <= latestWithdrawalAt
  );
}
