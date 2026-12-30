import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  webPiiErasureApi,
  type WebPiiErasureStatus,
} from "@/shared/lib/webPiiErasure";

export function WebErasureRecovery(): React.ReactElement {
  const { t } = useTranslation();
  const [status, setStatus] = useState<WebPiiErasureStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setStatus(await webPiiErasureApi.status());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void webPiiErasureApi
      .status()
      .then((nextStatus) => {
        if (mounted) setStatus(nextStatus);
      })
      .catch(() => {
        if (mounted) setStatus(null);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const retry = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await webPiiErasureApi.retry();
      if (result.state === "completed") {
        await refresh();
        setMessage(t("privacy.webErasure.done"));
      } else {
        setMessage(t("privacy.webErasure.pending"));
      }
    } catch {
      setError(t("privacy.webErasure.failed"));
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [refresh, t]);

  return (
    <section
      className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm w-full max-w-xl space-y-4"
      aria-labelledby="web-erasure-recovery-title"
    >
      <h2
        id="web-erasure-recovery-title"
        className="text-lg font-bold text-[var(--color-text-primary)]"
      >
        {t("privacy.webErasure.recoveryTitle")}
      </h2>
      <p role="status" className="text-sm text-[var(--color-text-secondary)]">
        {status?.available === false
          ? t("privacy.webErasure.unavailable")
          : t("privacy.webErasure.pending")}
      </p>
      {status?.blockerCodes.length ? (
        <p className="text-xs text-[var(--color-text-muted)] tabular-nums break-words">
          {t("privacy.webErasure.blockers")}: {status.blockerCodes.join(", ")}
        </p>
      ) : null}
      {message && (
        <p role="status" className="text-sm text-[var(--color-success)]">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void retry()}
        disabled={busy || status?.available !== true}
        className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
      >
        {busy ? t("privacy.webErasure.working") : t("privacy.webErasure.retry")}
      </button>
    </section>
  );
}
