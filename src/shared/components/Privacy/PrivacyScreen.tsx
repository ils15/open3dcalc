import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { ShieldCheck, AlertCircle } from "lucide-react";
import { LegacyResidueDisclosure } from "@/shared/components/Privacy/LegacyResidueDisclosure";
import { DataSyncButton } from "@/shared/components/ui/DataSyncButton";
import { NewPiiErasureSection } from "./NewPiiErasureSection";
import { LegacyFullErasureSection } from "./LegacyFullErasureSection";
import { BetaDataImportSection } from "./BetaDataImportSection";
import { WebPiiErasureSection } from "./WebPiiErasureSection";
import { isWithdrawalPending } from "@/shared/lib/localDataLifecycle";

/**
 * Privacy screen (D1.1 S4) — ADR-002 §2.2.4.
 *
 * The privacy surface retains consent controls. Legacy inspection and
 * full-device erasure stay unavailable; the separate Desktop-profile PII
 * action uses its own exact target plan and durable authorization path.
 */

export function PrivacyScreen() {
  if (isBetaChannel) return null;
  return <StablePrivacyScreen />;
}

function StablePrivacyScreen() {
  const { t } = useTranslation();
  const isDesktopRuntime =
    typeof navigator !== "undefined" &&
    navigator.userAgent.includes("Electron");

  // ── SPEC-04 consent receipt (D1.1 S8) ───────────────────────────────
  const [consentStatus, setConsentStatus] = useState<{
    status: string;
    consentGiven: boolean;
    currentPolicyVersion: string;
    withdrawnPreviously: boolean;
    reconsentPending: boolean;
    reconsentUnavailable: boolean;
  } | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);

  const loadConsentStatus = useCallback(async () => {
    const { useConsentStore } = await import("@/shared/stores/consentStore");
    const {
      receipt,
      receiptDigest: digest,
      withdrawnReceipts,
    } = useConsentStore.getState();
    const { evaluateReceipt } = await import("@/shared/lib/consentReceipt");
    const evaluation = await evaluateReceipt(
      receipt && digest ? { receipt, digest } : null,
    );
    const withdrawnPreviously = withdrawnReceipts.some(
      (item) => item.withdrawn_at !== null,
    );
    const reconsentPending = withdrawnPreviously && isWithdrawalPending();
    const reconsentUnavailable = reconsentPending && isDesktopRuntime;
    setConsentStatus({
      status: evaluation.status,
      consentGiven: evaluation.consentGiven && !reconsentPending,
      currentPolicyVersion: evaluation.currentPolicyVersion,
      withdrawnPreviously,
      reconsentPending,
      reconsentUnavailable,
    });
  }, [isDesktopRuntime]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadConsentStatus();
    });
  }, [loadConsentStatus]);

  const handleGrant = useCallback(async () => {
    setConsentBusy(true);
    setGrantError(null);
    try {
      const { useConsentStore } = await import("@/shared/stores/consentStore");
      await useConsentStore.getState().giveConsent();
      await loadConsentStatus();
    } catch {
      setGrantError(
        isDesktopRuntime
          ? t("privacy.consent_receipt.reconsentUnavailable")
          : t("privacy.consent_receipt.reconsentFailed"),
      );
    } finally {
      setConsentBusy(false);
    }
  }, [isDesktopRuntime, loadConsentStatus, t]);

  const handleWithdraw = useCallback(async () => {
    setConsentBusy(true);
    setWithdrawError(null);
    try {
      const { useConsentStore } = await import("@/shared/stores/consentStore");
      await useConsentStore.getState().withdrawConsent();
      await loadConsentStatus();
    } catch {
      // Honest failure: no erasure is claimed, and the retry is offered.
      setWithdrawError(t("privacy.consent_receipt.withdrawFailed"));
    } finally {
      setConsentBusy(false);
    }
  }, [loadConsentStatus, t]);

  if (!isDesktopRuntime) {
    return (
      <div className="p-4 sm:p-6 w-full space-y-5">
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm flex items-start gap-3.5">
          <AlertCircle className="w-5 h-5 text-[var(--color-text-muted)] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-semibold text-base text-[var(--color-text-primary)]">
              {t("privacy.quarantine.title")}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              {t("privacy.quarantine.desktopOnly")}
            </p>
          </div>
        </div>
        <WebPiiErasureSection />
        {/* T5.3 — the browser residue exists on web too: disclose it here. */}
        {/* S1 — local data portability matters MOST on web: the readable
            JSON export/import is the only backup path the browser profile
            has. */}
        <section
          className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm space-y-3"
          data-testid="local-data-sync"
        >
          <h3 className="text-sm sm:text-base font-bold text-[var(--color-text-primary)]">
            {t("privacy.localData.syncTitle")}
          </h3>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
            {t("privacy.localData.syncDescription")}
          </p>
          <DataSyncButton variant="menu" />
        </section>
        <BetaDataImportSection />
        <LegacyResidueDisclosure />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 w-full space-y-5">
      <section className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm space-y-2">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-[var(--color-accent)] shrink-0 mt-1" />
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
              {t("privacy.quarantine.title")}
            </h2>
          </div>
        </div>
        <p
          role="status"
          className="text-sm text-[var(--color-warning)] flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          {t("privacy.quarantine.inspectionPaused")}
        </p>
      </section>

      {/* ── Local data portability (S1): readable JSON export/import ── */}
      <section
        className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm space-y-3"
        data-testid="local-data-sync"
      >
        <h3 className="text-sm sm:text-base font-bold text-[var(--color-text-primary)]">
          {t("privacy.localData.syncTitle")}
        </h3>
        <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
          {t("privacy.localData.syncDescription")}
        </p>
        <DataSyncButton variant="menu" />
      </section>

      <BetaDataImportSection />

      {/* ── Legacy data and migration-marker disclosure ──────────────── */}
      <LegacyResidueDisclosure />

      {/* ── SPEC-04 consent receipt ─────────────────────────────────── */}
      <div className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm space-y-3">
        <h3 className="text-sm sm:text-base font-bold text-[var(--color-text-primary)]">
          {t("privacy.consent_receipt.title")}
        </h3>
        {consentStatus === null ? (
          <p className="text-xs text-[var(--color-text-muted)]">…</p>
        ) : consentStatus.consentGiven ? (
          <div className="space-y-2">
            <p className="text-xs text-[var(--color-success)]">
              {t("privacy.consent_receipt.granted", {
                version: consentStatus.currentPolicyVersion,
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(t("privacy.consent_receipt.withdrawConfirm"))
                ) {
                  void handleWithdraw();
                }
              }}
              disabled={consentBusy}
              className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-danger)] hover:bg-[var(--color-bg-hover)] border border-[var(--color-danger)]/30 transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
            >
              {t("privacy.consent_receipt.withdraw")}
            </button>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              {t("privacy.consent_receipt.withdrawScopeNote")}
            </p>
            {withdrawError && (
              <div className="space-y-2">
                <p role="alert" className="text-xs text-[var(--color-danger)]">
                  {withdrawError}
                </p>
                <button
                  type="button"
                  onClick={() => void handleWithdraw()}
                  disabled={consentBusy}
                  className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] border border-[var(--color-border)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
                >
                  {t("privacy.consent_receipt.withdrawRetry")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-[var(--color-text-secondary)]">
              {consentStatus.reconsentUnavailable
                ? t("privacy.consent_receipt.reconsentUnavailable")
                : consentStatus.reconsentPending
                  ? t("privacy.consent_receipt.reconsentPending")
                  : t("privacy.consent_receipt.absent")}
            </p>
            {!consentStatus.reconsentUnavailable && (
              <button
                type="button"
                onClick={() => void handleGrant()}
                disabled={consentBusy}
                className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] hover:bg-[var(--accent-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60 font-display"
              >
                {consentStatus.withdrawnPreviously
                  ? t("privacy.consent_receipt.reconsent")
                  : t("privacy.consent_receipt.grant")}
              </button>
            )}
            {grantError && (
              <p role="alert" className="text-xs text-[var(--color-danger)]">
                {grantError}
              </p>
            )}
          </div>
        )}
        <p className="text-[11px] text-[var(--color-text-muted)]">
          {t("privacy.consent_receipt.flagsNote")}
        </p>
      </div>

      <NewPiiErasureSection />

      <LegacyFullErasureSection />
    </div>
  );
}
