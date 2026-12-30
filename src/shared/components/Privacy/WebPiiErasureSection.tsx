import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  webPiiErasureApi,
  type WebPiiErasureStatus,
} from "@/shared/lib/webPiiErasure";

export function WebPiiErasureSection(): React.ReactElement {
  const { t } = useTranslation();
  const [status, setStatus] = useState<WebPiiErasureStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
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

  const erase = useCallback(async (): Promise<void> => {
    const isRetry = status?.active === true;
    if (!isRetry) {
      const origin = window.location.origin;
      if (!window.confirm(t("privacy.webErasure.confirm", { origin }))) return;
    }
    setBusy(true);
    setError(null);
    setSuccess(false);
    try {
      const result = isRetry
        ? await webPiiErasureApi.retry()
        : await webPiiErasureApi.start(true);
      if (result.state === "completed") setSuccess(true);
      await refresh();
    } catch {
      setError(t("privacy.webErasure.failed"));
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [refresh, status?.active, t]);

  const unavailable = status?.available !== true;
  const pending = status?.active === true;
  return (
    <section
      className="bg-surface-raised rounded-2xl p-5 sm:p-6 border border-[var(--color-danger)]/30 space-y-3 shadow-sm"
      data-testid="web-pii-erasure"
      aria-labelledby="web-pii-erasure-title"
    >
      <h3
        id="web-pii-erasure-title"
        className="text-sm font-bold text-[var(--color-text-primary)]"
      >
        {t("privacy.webErasure.title")}
      </h3>
      <p className="text-xs text-[var(--color-text-secondary)]">
        {t("privacy.webErasure.description")}
      </p>
      <p className="text-[11px] text-[var(--color-text-muted)]">
        {t("privacy.webErasure.limitations")}
      </p>
      {unavailable && (
        <p
          role="status"
          data-testid="web-erasure-unavailable"
          className="text-xs text-[var(--color-warning)]"
        >
          {t("privacy.webErasure.unavailable")}
        </p>
      )}
      {status?.blockerCodes.length ? (
        <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums break-words">
          {t("privacy.webErasure.blockers")}: {status.blockerCodes.join(", ")}
        </p>
      ) : null}
      {pending && (
        <p
          role="status"
          data-testid="web-erasure-pending"
          className="text-xs text-[var(--color-warning)]"
        >
          {t("privacy.webErasure.pending")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          data-testid="web-erasure-complete"
          className="text-xs text-[var(--color-success)]"
        >
          {t("privacy.webErasure.done")}
        </p>
      )}
      <button
        type="button"
        onClick={() => void erase()}
        disabled={busy || unavailable}
        className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--color-danger-fill)] text-[var(--color-danger-fill-fg)] hover:bg-[var(--color-danger-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
      >
        {busy
          ? t("privacy.webErasure.working")
          : pending
            ? t("privacy.webErasure.retry")
            : t("privacy.webErasure.button")}
      </button>
    </section>
  );
}
