import { useTranslation } from "react-i18next";

interface WebPiiStartupFailureProps {
  readonly onRetry: () => void;
  readonly mode?: "startup" | "write";
}

export function WebPiiStartupFailure({
  onRetry,
  mode = "startup",
}: WebPiiStartupFailureProps): React.ReactElement {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-4 py-8">
      <section
        role="alert"
        aria-labelledby="web-pii-startup-title"
        className="surface w-full space-y-3 rounded-xl border border-[var(--color-danger)]/40 p-5 text-[var(--color-text-primary)]"
      >
        <h1 id="web-pii-startup-title" className="text-lg font-bold">
          {t(
            mode === "write"
              ? "privacy.betaImport.writeFailureTitle"
              : "privacy.betaImport.startupFailureTitle",
          )}
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          {t(
            mode === "write"
              ? "privacy.betaImport.writeFailureBody"
              : "privacy.betaImport.startupFailureBody",
          )}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-lg bg-[var(--color-danger)] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
        >
          {t("privacy.betaImport.retryStartup")}
        </button>
      </section>
    </main>
  );
}
