import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NEW_PII_RENDERER_CLEAR_RESULT_EVENT } from "@/platform/desktop/newPiiErasureRenderer";

interface ClearResultDetail {
  state?: unknown;
  waitingRenderers?: unknown;
  requestId?: unknown;
  receipt?: {
    request_id?: unknown;
    completed_at?: unknown;
    purged?: unknown;
  };
}

/** Minimal PII-free terminal view rendered after the whole Desktop root unmounts. */
export function ErasureRendererLockedScreen(): React.ReactElement {
  const { t } = useTranslation();
  const [completed, setCompleted] = useState(false);
  const [receiptUnavailable, setReceiptUnavailable] = useState(false);
  const [waitingRenderers, setWaitingRenderers] = useState<number | null>(null);
  const [status, setStatus] = useState<
    | { state: "checking" }
    | { state: "unavailable" }
    | { state: "loaded"; value?: string }
  >({ state: window.electronAPI?.erasure.newPii ? "checking" : "unavailable" });
  const api = window.electronAPI?.erasure.newPii;

  const refreshStatus = useCallback(async (): Promise<void> => {
    if (!api) {
      setStatus({ state: "unavailable" });
      return;
    }
    setStatus({ state: "checking" });
    try {
      const current = await api.status();
      setStatus({
        state: "loaded",
        ...(current.state ? { value: current.state } : {}),
      });
      if (current.active || current.state !== "completed") {
        setReceiptUnavailable(false);
      } else {
        // A terminal status is metadata, not a completion receipt. After a
        // restart the lock screen must not infer success from status alone.
        setReceiptUnavailable(true);
      }
    } catch {
      setStatus({ state: "unavailable" });
    }
  }, [api]);

  useEffect(() => {
    if (!api) return;
    let mounted = true;
    void api
      .status()
      .then((current) => {
        if (!mounted) return;
        setStatus({
          state: "loaded",
          ...(current.state ? { value: current.state } : {}),
        });
        setReceiptUnavailable(!current.active && current.state === "completed");
      })
      .catch(() => {
        if (mounted) setStatus({ state: "unavailable" });
      });
    return () => {
      mounted = false;
    };
  }, [api]);

  useLayoutEffect(() => {
    const onResult = (event: Event): void => {
      const detail = (event as CustomEvent<ClearResultDetail>).detail;
      if (
        detail?.state === "erase_pending_renderer_clear" &&
        Number.isSafeInteger(detail.waitingRenderers) &&
        typeof detail.waitingRenderers === "number" &&
        detail.waitingRenderers >= 0
      ) {
        setWaitingRenderers(detail.waitingRenderers);
        return;
      }
      if (
        detail?.state === "completed" &&
        typeof detail.requestId === "string" &&
        detail.requestId.length > 0 &&
        typeof detail.receipt?.request_id === "string" &&
        detail.receipt.request_id === detail.requestId &&
        typeof detail.receipt.completed_at === "string" &&
        Number.isFinite(Date.parse(detail.receipt.completed_at)) &&
        Array.isArray(detail.receipt.purged) &&
        detail.receipt.purged.every((target) => typeof target === "string")
      ) {
        if (!api) return;
        void api
          .status()
          .then((status) => {
            setStatus({
              state: "loaded",
              ...(status.state ? { value: status.state } : {}),
            });
            if (status.available && status.state === "completed") {
              setReceiptUnavailable(false);
              setCompleted(true);
              setWaitingRenderers(null);
            } else {
              setReceiptUnavailable(false);
            }
          })
          .catch(() => setStatus({ state: "unavailable" }));
      }
    };
    window.addEventListener(NEW_PII_RENDERER_CLEAR_RESULT_EVENT, onResult);
    return () => {
      window.removeEventListener(NEW_PII_RENDERER_CLEAR_RESULT_EVENT, onResult);
    };
  }, [api]);

  const message = completed
    ? t("privacy.erasure.newPiiDescription")
    : waitingRenderers !== null && waitingRenderers > 0
      ? t("privacy.erasure.recoveryResumeWaiting", {
          count: waitingRenderers,
        })
      : receiptUnavailable
        ? t("privacy.erasure.rendererLockedReceiptUnavailable")
        : status.state === "loaded" && status.value === "completed"
          ? t("privacy.erasure.rendererLockedReceiptUnavailable")
          : t("privacy.erasure.rendererLockedPending");

  return (
    <main className="min-h-dvh grid place-items-center p-4 sm:p-6">
      <section
        className="bg-surface-raised border border-border-subtle rounded-2xl p-5 sm:p-6 shadow-sm w-full max-w-xl space-y-3"
        aria-labelledby="renderer-erasure-locked-title"
        role={completed ? "status" : "alert"}
      >
        <h1
          id="renderer-erasure-locked-title"
          className="text-lg font-bold text-[var(--color-text-primary)]"
        >
          {completed
            ? t("privacy.erasure.newPiiDone")
            : t("privacy.erasure.rendererLockedTitle")}
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{message}</p>
        {!completed && (
          <button
            type="button"
            onClick={() => void refreshStatus()}
            disabled={status.state === "checking"}
            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
          >
            {t("privacy.erasure.recoveryRefresh")}
          </button>
        )}
      </section>
    </main>
  );
}
