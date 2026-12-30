import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export function LegacyFullErasureSection(): React.ReactElement {
  const { t } = useTranslation();
  const api = window.electronAPI?.erasure;
  const [erasing, setErasing] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(
    api ? null : false,
  );
  const [blockers, setBlockers] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<{
    stores_completed: string[];
    external_copies_notice: string[];
    rollback_unavailable?: { reason: string; at: string };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!api) return;
    let mounted = true;
    void api
      .status()
      .then((status) => {
        if (!mounted) return;
        setAvailable(status.available === true);
        setBlockers(
          Array.isArray(status.blockerCodes) ? status.blockerCodes : [],
        );
      })
      .catch(() => {
        if (!mounted) return;
        setAvailable(false);
        setBlockers([]);
      });
    return () => {
      mounted = false;
    };
  }, [api]);

  const handleErase = useCallback(async (): Promise<void> => {
    if (!api) return;
    if (available !== true) {
      setError(t("privacy.erasure.unavailable"));
      return;
    }
    if (!window.confirm(t("privacy.erasure.confirm"))) return;
    setErasing(true);
    setError(null);
    try {
      const authorization = await api.authorize();
      if (!authorization || typeof authorization.token !== "string") {
        throw new Error("erasure authorization unavailable");
      }
      const plan = await api.claim(authorization.token);
      if (!plan || !Array.isArray(plan.targets)) {
        throw new Error("erasure target plan unavailable");
      }
      const { purgeRendererStores } =
        await import("@/shared/lib/erasureSaga/rendererSweep");
      const rendererReport = await purgeRendererStores(plan.targets);
      const result = await api.start(authorization.token, rendererReport);
      setReceipt(result.receipt);
    } catch {
      setError(t("privacy.erasure.unavailable"));
    } finally {
      setErasing(false);
    }
  }, [api, available, t]);

  return (
    <section className="bg-surface-raised rounded-2xl p-5 sm:p-6 border border-[var(--color-danger)]/30 space-y-3 shadow-sm">
      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
        {t("privacy.erasure.legacyScopeTitle")}
      </h3>
      <p className="text-xs text-[var(--color-text-secondary)]">
        {t("privacy.erasure.description")}
      </p>
      <p className="text-[11px] text-[var(--color-text-muted)]">
        {t("privacy.erasure.legacyScopeNote")}
      </p>
      {available === false && (
        <div className="space-y-1">
          <p
            data-testid="erasure-unavailable"
            className="text-xs text-[var(--color-warning)]"
          >
            {t("privacy.erasure.unavailable")}
          </p>
          {blockers.length > 0 && (
            <p
              data-testid="erasure-blockers"
              className="text-[11px] text-[var(--color-text-muted)] tabular-nums break-words"
            >
              {t("privacy.erasure.blockersLabel")} {blockers.join(", ")}
            </p>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-[var(--color-danger)]">
          {error}
        </p>
      )}
      {receipt && (
        <div
          role="status"
          className="text-xs rounded-lg px-3 py-2 border border-[var(--color-success)]/30 bg-[var(--color-success-muted)] text-[var(--color-success)] space-y-1"
        >
          <p>{t("privacy.erasure.done")}</p>
          <p className="text-[var(--color-text-secondary)]">
            {t("privacy.erasure.externalCopies")}
          </p>
          <ul className="list-disc list-inside">
            {receipt.external_copies_notice.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        onClick={() => void handleErase()}
        disabled={erasing || !api || available !== true}
        className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--color-danger-fill)] text-[var(--color-danger-fill-fg)] hover:bg-[var(--color-danger-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none disabled:opacity-60"
      >
        {erasing ? t("privacy.erasure.working") : t("privacy.erasure.button")}
      </button>
    </section>
  );
}
