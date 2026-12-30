import { FlaskConical, Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useShallow } from "zustand/react/shallow";

interface TechToggleProps {
  wrapOnNarrow?: boolean;
}

export function TechToggle({
  wrapOnNarrow = false,
}: TechToggleProps): React.ReactElement {
  const { t } = useTranslation();
  const { activeTab, setActiveTab } = useCalculatorStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      setActiveTab: s.setActiveTab,
    })),
  );

  return (
    <div
      className={`${
        wrapOnNarrow ? "flex w-full sm:inline-flex sm:w-auto" : "inline-flex"
      } items-center rounded-xl max-sm:p-0 p-1 bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]`}
    >
      <button
        type="button"
        onClick={() => setActiveTab("fdm")}
        aria-label={t("calc.fdm")}
        aria-pressed={activeTab === "fdm"}
        className={`min-h-[44px] min-w-[44px] flex items-center gap-2 rounded-lg py-1.5 text-[13px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
          wrapOnNarrow
            ? "flex-1 justify-center px-2.5 sm:flex-none sm:px-4"
            : "px-4"
        } ${
          activeTab === "fdm"
            ? "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] shadow-md shadow-[var(--color-accent-muted)]"
            : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
        }`}
      >
        <Printer className="hidden w-3.5 h-3.5 shrink-0 sm:block" />
        <span className="sm:hidden">{t("catalog.fdm")}</span>
        <span className="hidden sm:inline">{t("calc.fdm")}</span>
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("resin")}
        aria-label={t("calc.resin")}
        aria-pressed={activeTab === "resin"}
        className={`min-h-[44px] min-w-[44px] flex items-center gap-2 rounded-lg py-1.5 text-[13px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none ${
          wrapOnNarrow
            ? "flex-1 justify-center px-2.5 sm:flex-none sm:px-4"
            : "px-4"
        } ${
          activeTab === "resin"
            ? "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] shadow-md shadow-[var(--color-accent-muted)]"
            : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
        }`}
      >
        <FlaskConical className="hidden w-3.5 h-3.5 shrink-0 sm:block" />
        <span className="sm:hidden">{t("catalog.resin")}</span>
        <span className="hidden sm:inline">{t("calc.resin")}</span>
      </button>
    </div>
  );
}
