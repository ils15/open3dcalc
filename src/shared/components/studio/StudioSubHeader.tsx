import React from "react";
import { Briefcase } from "lucide-react";
import { useTranslation } from "react-i18next";

interface StudioSubHeaderProps {
  onOpenQuoteModal: () => void;
}

export const StudioSubHeader: React.FC<StudioSubHeaderProps> = ({
  onOpenQuoteModal,
}) => {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={onOpenQuoteModal}
      aria-label={t("studio.header.quote")}
      title={t("studio.header.quoteTitle")}
      className="max-md:border-4 max-md:border-transparent max-md:bg-clip-padding max-md:rounded-xl flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-hover)] bg-surface-raised px-2.5 py-1 text-[13px] font-semibold text-[var(--color-text-primary)] transition-all active:translate-y-[1px] hover:border-[var(--color-accent)] hover:bg-[var(--color-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] font-display"
    >
      <Briefcase className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">{t("studio.header.quote")}</span>
    </button>
  );
};
