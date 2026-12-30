import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

type NewPiiErasureApi = NonNullable<Window["electronAPI"]>["erasure"]["newPii"];

interface NewPiiErasureStatus {
  active: boolean;
  available: boolean;
  blockerCodes: string[];
  state?: string;
  targets: Array<{ surface: string; id: string }>;
}

const STATUS_POLL_INTERVAL_MS = 200;
const STATUS_POLL_TIMEOUT_MS = 30_000;

function getNewPiiErasureApi(): NewPiiErasureApi | null {
  return window.electronAPI?.erasure?.newPii ?? null;
}

function isCompletedResult(
  result: Awaited<ReturnType<NewPiiErasureApi["start"]>>,
): boolean {
  return (
    result?.state === "completed" &&
    typeof result.receipt?.request_id === "string" &&
    typeof result.receipt.completed_at === "string" &&
    Array.isArray(result.receipt.purged)
  );
}

async function waitForFinalReceipt(
  api: NewPiiErasureApi,
  token: string,
  onStatus: (status: NewPiiErasureStatus) => void,
): Promise<Awaited<ReturnType<NewPiiErasureApi["start"]>> | null> {
  const deadline = Date.now() + STATUS_POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const status = await api.status();
    onStatus(status);
    if (!status.available) return null;
    if (status.state === "completed") {
      // Status is only metadata. Ask main to repeat its completed-token rescan
      // and require the final receipt response before exposing success.
      return api.start(token);
    }
    if (!status.active) return null;
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, STATUS_POLL_INTERVAL_MS);
    });
  }
  return null;
}

export function NewPiiErasureSection(): React.ReactElement {
  const { t } = useTranslation();
  const api = getNewPiiErasureApi();
  const [status, setStatus] = useState<NewPiiErasureStatus | null>(null);
  const [erasing, setErasing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<
    Awaited<ReturnType<NewPiiErasureApi["start"]>>["receipt"] | null
  >(null);

  const refreshStatus =
    useCallback(async (): Promise<NewPiiErasureStatus | null> => {
      if (!api) return null;
      try {
        const current = await api.status();
        setStatus(current);
        return current;
      } catch {
        setStatus(null);
        return null;
      }
    }, [api]);

  useEffect(() => {
    if (!api) return;
    let mounted = true;
    void api
      .status()
      .then((current) => {
        if (mounted) setStatus(current);
      })
      .catch(() => {
        if (mounted) setStatus(null);
      });
    return () => {
      mounted = false;
    };
  }, [api]);

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!api) return;
    if (status?.available !== true) {
      setError(t("privacy.erasure.newPiiUnavailable"));
      return;
    }
    if (!window.confirm(t("privacy.erasure.newPiiConfirm"))) return;

    setErasing(true);
    setError(null);
    setReceipt(null);
    try {
      const currentStatus = await api.status();
      setStatus(currentStatus);
      if (!currentStatus.available) {
        setError(t("privacy.erasure.newPiiUnavailable"));
        return;
      }
      // `authorize` invokes a native main-process confirmation and persists the
      // durable request. The renderer confirmation above is only an additional
      // localized safeguard; it never authorizes or widens the target plan.
      const authorization = await api.authorize();
      if (!authorization || typeof authorization.token !== "string") {
        throw new Error("new-PII erasure authorization unavailable");
      }
      const plan = await api.claim(authorization.token);
      if (!plan || !Array.isArray(plan.targets)) {
        throw new Error("new-PII erasure target plan unavailable");
      }

      try {
        const final = await api.start(authorization.token);
        if (!isCompletedResult(final)) {
          throw new Error("new-PII erasure final receipt unavailable");
        }
        const finalStatus = await api.status();
        setStatus(finalStatus);
        if (!finalStatus.available) {
          setError(t("privacy.erasure.newPiiUnavailable"));
          return;
        }
        setReceipt(final.receipt);
        return;
      } catch {
        const current = await refreshStatus();
        if (current?.state !== "erase_pending_renderer_clear")
          throw new Error();
        const final = await waitForFinalReceipt(
          api,
          authorization.token,
          setStatus,
        );
        if (!final || !isCompletedResult(final)) {
          setError(t("privacy.erasure.newPiiPending"));
          return;
        }
        const finalStatus = await api.status();
        setStatus(finalStatus);
        if (!finalStatus.available) {
          setError(t("privacy.erasure.newPiiUnavailable"));
          return;
        }
        setReceipt(final.receipt);
      }
    } catch {
      const current = await refreshStatus();
      if (current?.state === "erase_pending_renderer_clear") {
        setError(t("privacy.erasure.newPiiPending"));
      } else {
        setError(t("privacy.erasure.newPiiFailed"));
      }
    } finally {
      setErasing(false);
    }
  }, [api, refreshStatus, status?.available, t]);

  const pending =
    (status?.active === true && status.state !== "completed") ||
    (erasing && !receipt && status?.state === "completed");
  const blocked = status?.available === false;

  return (
    <section
      className="bg-surface-raised rounded-2xl p-5 sm:p-6 border border-[var(--color-danger)]/30 space-y-3 shadow-sm"
      data-testid="new-pii-erasure"
      aria-labelledby="new-pii-erasure-title"
    >
      <h3
        id="new-pii-erasure-title"
        className="text-sm font-bold text-[var(--color-text-primary)]"
      >
        {t("privacy.erasure.newPiiTitle")}
      </h3>
      <p className="text-xs text-[var(--color-text-secondary)]">
        {t("privacy.erasure.newPiiDescription")}
      </p>
      {blocked && (
        <div className="space-y-1">
          <p
            data-testid="new-pii-unavailable"
            className="text-xs text-[var(--color-warning)]"
          >
            {t("privacy.erasure.newPiiUnavailable")}
          </p>
          {status.blockerCodes.length > 0 && (
            <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums break-words">
              {t("privacy.erasure.blockersLabel")}{" "}
              {status.blockerCodes.join(", ")}
            </p>
          )}
        </div>
      )}
      {pending && (
        <p
          role="status"
          data-testid="new-pii-erasure-pending"
          className="text-xs text-[var(--color-warning)]"
        >
          {t("privacy.erasure.newPiiPending")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {error}
        </p>
      )}
      {receipt && (
        <div
          role="status"
          className="text-xs rounded-lg px-3 py-2 border border-[var(--color-success)]/30 bg-[var(--color-success-muted)] text-[var(--color-success)]"
        >
          {t("privacy.erasure.newPiiDone")}
        </div>
      )}
      <button
        type="button"
        onClick={() => void handleDelete()}
        disabled={erasing || !api || status?.available !== true}
        className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--color-danger-fill)] text-[var(--color-danger-fill-fg)] hover:bg-[var(--color-danger-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
      >
        {erasing
          ? t("privacy.erasure.newPiiWorking")
          : pending
            ? t("privacy.erasure.newPiiRetry")
            : t("privacy.erasure.newPiiButton")}
      </button>
    </section>
  );
}
