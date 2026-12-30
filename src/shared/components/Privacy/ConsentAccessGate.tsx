import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import {
  hasUnresolvedConsentWithdrawal,
  useConsentStore,
} from "@/shared/stores/consentStore";
import {
  isWebPiiErasurePending,
  isWithdrawalPending,
  startWebWithdrawalReconciliation,
  subscribeLocalDataLifecycle,
} from "@/shared/lib/localDataLifecycle";
import { DesktopErasureRecovery } from "./DesktopErasureRecovery";
import { useDesktopErasureStatus } from "./useDesktopErasureStatus";
import { webPiiDatabase } from "@/shared/lib/webPiiDatabase";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { WebErasureRecovery } from "./WebErasureRecovery";
import { isWebPiiErasureLocked } from "@/shared/lib/webPiiErasureJournal";

interface ConsentAccessGateProps {
  children: React.ReactNode;
}

type MainConsentState = "checking" | "locked" | "open" | "unavailable";

async function readMainConsentState(
  desktop: boolean,
): Promise<MainConsentState> {
  if (!desktop) return "open";
  const api = window.electronAPI?.consent;
  if (!api) return "unavailable";
  try {
    const result = await api.status();
    if (typeof result?.locked !== "boolean") return "unavailable";
    return result.locked ? "locked" : "open";
  } catch {
    return "unavailable";
  }
}

function isDesktopRuntime(): boolean {
  return (
    typeof navigator !== "undefined" && navigator.userAgent.includes("Electron")
  );
}

function subscribeStore(listener: () => void): () => void {
  return useConsentStore.subscribe(listener);
}

function getReceiptLockSnapshot(): boolean {
  return hasUnresolvedConsentWithdrawal();
}

function getLifecycleLockSnapshot(): boolean {
  return isWithdrawalPending();
}

export function ConsentAccessGate({
  children,
}: ConsentAccessGateProps): React.ReactElement {
  const desktop = isDesktopRuntime();
  const receiptLocked = useSyncExternalStore(
    subscribeStore,
    getReceiptLockSnapshot,
    getReceiptLockSnapshot,
  );
  const lifecycleLocked = useSyncExternalStore(
    subscribeLocalDataLifecycle,
    getLifecycleLockSnapshot,
    getLifecycleLockSnapshot,
  );
  const [mainState, setMainState] = useState<MainConsentState>(
    desktop ? "checking" : "open",
  );
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useTranslation();
  const { state: erasureStatus, refresh: refreshErasureStatus } =
    useDesktopErasureStatus(desktop);

  const refreshMainStatus = useCallback(async (): Promise<boolean> => {
    const state = await readMainConsentState(desktop);
    setMainState(state);
    return state === "open";
  }, [desktop]);

  useEffect(() => {
    if (!desktop) return;
    let mounted = true;
    void readMainConsentState(true).then((state) => {
      if (mounted) setMainState(state);
    });
    return () => {
      mounted = false;
    };
  }, [desktop, statusAttempt]);

  useEffect(() => {
    if (desktop || isBetaChannel) return;
    if (import.meta.env.MODE === "test" && typeof indexedDB === "undefined") {
      return;
    }
    return startWebWithdrawalReconciliation(
      () => webPiiDatabase.isPiiDeletionLocked(),
      async () =>
        (await webPiiDatabase.isPiiErasurePending()) || isWebPiiErasureLocked(),
    );
  }, [desktop]);

  const hasReceiptForReconsent = useConsentStore((state) =>
    state.withdrawnReceipts.some((receipt) => receipt.withdrawn_at !== null),
  );
  const pendingWithdrawalReceipt = useConsentStore((state) =>
    !state.consentGiven && state.receipt?.withdrawn_at === null
      ? state.receipt
      : null,
  );
  const erasureLocked =
    desktop &&
    (erasureStatus.status !== "loaded" || erasureStatus.value.active);
  const locked =
    receiptLocked ||
    lifecycleLocked ||
    (desktop && mainState !== "open") ||
    erasureLocked;
  const canReconsent =
    hasReceiptForReconsent &&
    !erasureLocked &&
    (desktop ? mainState === "locked" : receiptLocked || lifecycleLocked);
  const canRetryWithdrawal =
    locked && !erasureLocked && pendingWithdrawalReceipt !== null;

  const handleReconsent = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await useConsentStore.getState().giveConsent();
      if (!(await refreshMainStatus())) {
        throw new Error("Consent lock remains active");
      }
      if (isWithdrawalPending()) {
        throw new Error("Local PII lock remains active");
      }
    } catch {
      setError(t("privacy.consent_receipt.reconsentFailed"));
    } finally {
      setBusy(false);
    }
  }, [refreshMainStatus, t]);

  const handleRetryWithdrawal = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await useConsentStore.getState().withdrawConsent();
      if (desktop) {
        const state = await readMainConsentState(true);
        setMainState(state);
        if (state !== "locked") {
          throw new Error("Desktop withdrawal lock could not be confirmed");
        }
      } else if (!(await webPiiDatabase.isPiiDeletionLocked())) {
        throw new Error("Web withdrawal lock could not be confirmed");
      }
    } catch {
      setError(t("privacy.consent_receipt.withdrawFailed"));
    } finally {
      setBusy(false);
    }
  }, [desktop, t]);

  if (!locked) return <>{children}</>;

  const unavailable =
    !canRetryWithdrawal &&
    (mainState === "unavailable" ||
      (desktop && !canReconsent && !erasureLocked));
  return (
    <main className="min-h-dvh grid place-items-center p-4 sm:p-6">
      <section
        className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm w-full max-w-xl space-y-4"
        aria-labelledby="consent-access-title"
      >
        <h1
          id="consent-access-title"
          className="text-lg font-bold text-[var(--color-text-primary)]"
        >
          {t("privacy.consent_receipt.lockedTitle")}
        </h1>
        <p role="status" className="text-sm text-[var(--color-text-secondary)]">
          {erasureLocked
            ? t("privacy.erasure.recoveryLocked")
            : unavailable
              ? t("privacy.consent_receipt.reconsentUnavailable")
              : canRetryWithdrawal
                ? t("privacy.consent_receipt.withdrawFailed")
                : t("privacy.consent_receipt.reconsentPending")}
        </p>
        {desktop && (
          <DesktopErasureRecovery
            state={erasureStatus}
            onRefresh={() => void refreshErasureStatus()}
            busy={erasureStatus.status === "checking"}
          />
        )}
        {!desktop && isWebPiiErasurePending() && <WebErasureRecovery />}
        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
        {canRetryWithdrawal ? (
          <button
            type="button"
            onClick={() => void handleRetryWithdrawal()}
            disabled={busy}
            className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
          >
            {t("privacy.consent_receipt.withdrawRetry")}
          </button>
        ) : canReconsent ? (
          <button
            type="button"
            onClick={() => void handleReconsent()}
            disabled={busy}
            className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] hover:bg-[var(--accent-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60 font-display"
          >
            {busy
              ? t("privacy.consent_receipt.reconsentWorking")
              : t("privacy.consent_receipt.reconsent")}
          </button>
        ) : (
          desktop && (
            <button
              type="button"
              onClick={() => setStatusAttempt((attempt) => attempt + 1)}
              disabled={mainState === "checking"}
              className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
            >
              {t("privacy.consent_receipt.retryStatus")}
            </button>
          )
        )}
      </section>
    </main>
  );
}
