import React from "react";
import { Briefcase } from "lucide-react";

interface StudioSubHeaderProps {
  onOpenQuoteModal: () => void;
}

export const StudioSubHeader: React.FC<StudioSubHeaderProps> = ({
  onOpenQuoteModal,
}) => (
  <button
    type="button"
    onClick={onOpenQuoteModal}
    aria-label="Orçamento"
    title="Gerar Proposta & Orçamento"
    className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-hover)] bg-surface-raised px-2.5 py-1 text-[13px] font-semibold text-[var(--color-text-primary)] transition-all active:translate-y-[1px] hover:border-[var(--color-accent)] hover:bg-[var(--color-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] font-display"
  >
    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
    <span className="hidden sm:inline">Orçamento</span>
  </button>
);
