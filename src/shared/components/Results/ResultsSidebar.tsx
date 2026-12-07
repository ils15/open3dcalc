import { useState, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { BarChart3, ListChecks, type LucideIcon } from "lucide-react";
import { useLayoutStore } from "@/shared/stores/layoutStore";
import { ResultsPanel, type ResultsSidebarTab } from "./ResultsPanel";

export interface ResultsSidebarProps {
  readonly onExportBlocked?: (message: string) => void;
  /** Keep one mounted result tree while the calculator relocates its grid cell. */
  readonly presentation?: "inline" | "sidebar";
}

interface SidebarTabOption {
  readonly tab: ResultsSidebarTab;
  readonly labelKey: string;
  readonly icon: LucideIcon;
}

const TAB_OPTIONS: readonly SidebarTabOption[] = [
  { tab: "chart", labelKey: "results.sidebar.chart", icon: BarChart3 },
  { tab: "bars", labelKey: "results.sidebar.bars", icon: BarChart3 },
  { tab: "actions", labelKey: "results.sidebar.actions", icon: ListChecks },
];

function controlClass(active: boolean): string {
  return `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all active:translate-y-[1px] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none ${
    active
      ? "bg-[var(--accent-fill)] text-[var(--accent-fill-fg)] shadow-[0_1px_0_0_var(--border)]"
      : "text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]"
  }`;
}

/**
 * Presentation shell for the classic results inspector.
 *
 * The global calculator layout remains in `layoutMode`; this component reads
 * `sidebarMode` and `compactView` from the same layout store (configured in
 * Settings). The content region remains a normal scrollable sidebar when
 * content exceeds the available height; no overflow status is presented to the
 * user.
 */
export function ResultsSidebar({
  onExportBlocked,
  presentation = "sidebar",
}: ResultsSidebarProps): ReactElement {
  const { t } = useTranslation();
  const sidebarMode = useLayoutStore((state) => state.sidebarMode);
  const compactView = useLayoutStore((state) => state.compactView ?? "chart");
  const [activeTab, setActiveTab] = useState<ResultsSidebarTab>("chart");

  return (
    <div
      role="complementary"
      aria-label={t("results.sidebar.modeLabel")}
      data-testid="results-sidebar-shell"
      data-sidebar-mode={sidebarMode}
      data-presentation={presentation}
      className="flex min-h-0 flex-1 lg:flex-none lg:min-h-fit flex-col gap-2.5"
    >
      {sidebarMode === "tabs" && (
        <div
          role="tablist"
          aria-label={t("results.sidebar.viewLabel")}
          className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--surface-sunken)] p-1"
        >
          {TAB_OPTIONS.map(({ tab, labelKey, icon: Icon }) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`results-sidebar-tab-${tab}`}
                data-testid={`sidebar-tab-${tab}`}
                aria-selected={active}
                aria-controls="results-sidebar-panel"
                onClick={() => setActiveTab(tab)}
                className={controlClass(active)}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {t(labelKey)}
              </button>
            );
          })}
        </div>
      )}

      <div
        id="results-sidebar-panel"
        data-testid="results-sidebar-scroll-region"
        className="min-h-0 flex-1 overflow-y-auto lg:overflow-y-visible pr-1"
        // Only the tabs mode owns a tablist, so only then is this region a
        // tabpanel. `aria-controls` above points here, and an ARIA tabpanel
        // without `role` + `aria-labelledby` breaks the tabs pattern (WCAG
        // 4.1.2): the tab would announce a relationship to nothing.
        {...(sidebarMode === "tabs"
          ? {
              role: "tabpanel" as const,
              "aria-labelledby": `results-sidebar-tab-${activeTab}`,
            }
          : {})}
      >
        <ResultsPanel
          variant={presentation === "inline" ? "mobile" : "sidebar"}
          onExportBlocked={onExportBlocked}
          sidebarMode={sidebarMode}
          sidebarTab={activeTab}
          compactView={compactView}
        />
      </div>
    </div>
  );
}
