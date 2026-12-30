import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { DesktopErasureStatusState } from "./useDesktopErasureStatus";

type NewPiiErasureApi = NonNullable<Window["electronAPI"]>["erasure"]["newPii"];
type ResumeResult = Awaited<ReturnType<NewPiiErasureApi["resume"]>>;

interface DesktopErasureRecoveryProps {
  state: DesktopErasureStatusState;
  onRefresh: () => void;
  busy: boolean;
}

type ResumeOutcome =
  | { state: "pending"; waitingRenderers: number | null }
  | { state: "completed" }
  | { state: "blocked" };

const RESUMABLE_STATES = new Set([
  "pending",
  "incomplete",
  "erase_pending_renderer_clear",
  "erase_finalizing",
]);

function canResume(state: DesktopErasureStatusState): boolean {
  return (
    state.status === "loaded" &&
    state.value.active &&
    state.value.available &&
    state.value.blockerCodes.length === 0 &&
    typeof state.value.state === "string" &&
    RESUMABLE_STATES.has(state.value.state)
  );
}

function hasFinalReceipt(result: ResumeResult): boolean {
  return (
    result.state === "completed" &&
    typeof result.receipt?.request_id === "string" &&
    result.receipt.request_id.length > 0 &&
    typeof result.receipt.completed_at === "string" &&
    Number.isFinite(Date.parse(result.receipt.completed_at)) &&
    Array.isArray(result.receipt.purged) &&
    result.receipt.purged.every((target) => typeof target === "string")
  );
}

export function DesktopErasureRecovery({
  state,
  onRefresh,
  busy,
}: DesktopErasureRecoveryProps): React.ReactElement {
  const { t } = useTranslation();
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeOutcome, setResumeOutcome] = useState<ResumeOutcome | null>(
    null,
  );
  const resumeAvailable = canResume(state);

  const handleResume = async (): Promise<void> => {
    if (!resumeAvailable || resumeBusy) return;
    const api = window.electronAPI?.erasure?.newPii;
    if (!api) {
      setResumeOutcome({ state: "blocked" });
      return;
    }
    setResumeBusy(true);
    setResumeOutcome(null);
    try {
      const result = await api.resume();
      if (result.state === "pending") {
        setResumeOutcome({
          state: "pending",
          waitingRenderers:
            Number.isSafeInteger(result.waitingRenderers) &&
            result.waitingRenderers >= 0
              ? result.waitingRenderers
              : null,
        });
      } else if (hasFinalReceipt(result)) {
        setResumeOutcome({ state: "completed" });
      } else {
        setResumeOutcome({ state: "blocked" });
      }
    } catch {
      setResumeOutcome({ state: "blocked" });
    } finally {
      setResumeBusy(false);
    }
  };

  const handleRefresh = (): void => {
    setResumeOutcome(null);
    onRefresh();
  };

  return (
    <section
      className="rounded-lg border border-[var(--color-warning)]/40 p-3 space-y-2"
      aria-labelledby="desktop-erasure-recovery-title"
    >
      <h2
        id="desktop-erasure-recovery-title"
        className="text-sm font-semibold text-[var(--color-text-primary)]"
      >
        {t("privacy.erasure.recoveryTitle")}
      </h2>
      <div role="status" aria-live="polite" className="space-y-1 text-xs">
        {state.status === "checking" ? (
          <p className="text-[var(--color-text-secondary)]">
            {t("privacy.erasure.recoveryChecking")}
          </p>
        ) : state.status === "unavailable" ? (
          <p className="text-[var(--color-danger)]">
            {t("privacy.erasure.recoveryUnavailable")}
          </p>
        ) : (
          <>
            <p className="text-[var(--color-text-secondary)]">
              {t(
                state.value.active
                  ? "privacy.erasure.recoveryActive"
                  : "privacy.erasure.recoveryInactive",
              )}
            </p>
            <p className="text-[var(--color-text-muted)]">
              {t(
                state.value.available
                  ? "privacy.erasure.recoveryPolicyAvailable"
                  : "privacy.erasure.recoveryPolicyUnavailable",
              )}
            </p>
            {state.value.state && (
              <p className="break-words text-[var(--color-text-muted)]">
                {t("privacy.erasure.recoveryStateLabel")} {state.value.state}
              </p>
            )}
            {state.value.blockerCodes.length > 0 && (
              <p className="break-words tabular-nums text-[var(--color-text-muted)]">
                {t("privacy.erasure.blockersLabel")}{" "}
                {state.value.blockerCodes.join(", ")}
              </p>
            )}
            {state.value.active && !resumeAvailable && (
              <p className="text-[var(--color-warning)]">
                {t("privacy.erasure.recoveryNoRetry")}
              </p>
            )}
          </>
        )}
        {resumeOutcome?.state === "pending" && (
          <p
            data-testid="desktop-erasure-resume-pending"
            className="text-[var(--color-warning)]"
          >
            {resumeOutcome.waitingRenderers !== null &&
            resumeOutcome.waitingRenderers > 0
              ? t("privacy.erasure.recoveryResumeWaiting", {
                  count: resumeOutcome.waitingRenderers,
                })
              : t("privacy.erasure.recoveryResumePending")}
          </p>
        )}
        {resumeOutcome?.state === "completed" && (
          <p
            data-testid="desktop-erasure-resume-completed"
            className="text-[var(--color-success)]"
          >
            {t("privacy.erasure.recoveryResumeCompleted")}
          </p>
        )}
      </div>
      {resumeOutcome?.state === "blocked" && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {t("privacy.erasure.recoveryResumeBlocked")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {resumeAvailable && (
          <button
            type="button"
            onClick={() => void handleResume()}
            disabled={busy || resumeBusy}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-warning)]/10 text-[var(--color-text-primary)] border border-[var(--color-warning)]/50 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
          >
            {resumeBusy
              ? t("privacy.erasure.recoveryResumeWorking")
              : t("privacy.erasure.recoveryResume")}
          </button>
        )}
        <button
          type="button"
          onClick={handleRefresh}
          disabled={busy || resumeBusy || state.status === "checking"}
          className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
        >
          {t("privacy.erasure.recoveryRefresh")}
        </button>
      </div>
    </section>
  );
}
