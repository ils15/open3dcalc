import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  PRIMARY_TABS,
  holdsDemotedSurface,
  isNavigationTabActive,
  type Tab,
} from "./tabs";
import { MoreMenu } from "./MoreMenu";
import { SidebarGroup } from "./SidebarGroup";
import { useVisiblePrimaryTabs } from "./useVisibleNavigation";

/**
 * Navigation sidebars shared by both platforms (V2.0 Wave 1, reshaped by
 * Phase 7o s3).
 *
 * The visible items are the four always-available primary destinations the user
 * has not hidden; everything else demoted sits behind the shared "More"
 * disclosure. The only real difference between platforms is the inactive-item
 * hover token on the tablet strip (web uses text-primary, desktop
 * text-secondary), so that and the desktop footer content are passed as props.
 */
interface SidebarProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  /** Desktop sidebar bottom content (web: SecondaryNavigation; desktop: brand links). */
  footer?: ReactNode;
  /** Additional destinations rendered at the end of the More disclosure. */
  moreMenuFooter?: (onNavigate: (tab: Tab) => void) => ReactNode;
  /** Route keys owned by `moreMenuFooter` for current-page semantics. */
  moreActiveTabs?: readonly Tab[];
  /** Inactive-item hover token on the tablet strip — differs per platform. */
  tabletInactiveHoverClassName?: string;
}

export function TabletSidebar({
  activeTab,
  onTabChange,
  moreMenuFooter,
  moreActiveTabs,
  tabletInactiveHoverClassName,
}: Omit<SidebarProps, "footer">): React.ReactElement {
  const { t } = useTranslation();
  const visiblePrimary = useVisiblePrimaryTabs();

  return (
    <aside className="hidden md:flex lg:hidden flex-col gap-1 w-16 shrink-0 bg-[var(--surface-raised)] px-2 py-4 sticky top-[56px] h-[calc(100dvh-56px)] overflow-y-auto border-r border-[var(--border-subtle)]">
      {/* The w-16 strip has ~47px of usable width, which cannot hold
          "Navegação" without truncating to noise, so the group label is exposed
          to assistive technology only and the strip stays icon-only. That also
          replaces the hardcoded, untranslated "Nav" literal. */}
      <SidebarGroup label={t("nav.navigation")} labelVisible={false}>
        {visiblePrimary.map((id) => {
          const tab = PRIMARY_TABS.find((entry) => entry.id === id)!;
          const isActive = isNavigationTabActive(activeTab, tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`w-full flex items-center justify-center p-2.5 rounded-xl transition-all active:translate-y-[1px] focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none ${
                isActive
                  ? "bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent-subtle)] shadow-[0_1px_0_0_var(--border)]"
                  : `text-[var(--text-muted)] ${tabletInactiveHoverClassName ?? "hover:text-[var(--text-primary)]"} hover:bg-[var(--surface-sunken)] border border-transparent`
              }`}
              title={t(tab.labelKey)}
              aria-label={t(tab.labelKey)}
            >
              {tab.icon}
            </button>
          );
        })}
        <MoreMenu
          activeTab={activeTab}
          onTabChange={onTabChange}
          footer={moreMenuFooter}
          currentTabs={moreActiveTabs}
          showLabel={false}
          triggerClassName={`w-full flex items-center justify-center p-2.5 rounded-xl transition-all focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none ${
            holdsDemotedSurface(activeTab) ||
            moreActiveTabs?.includes(activeTab)
              ? "bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent-subtle)]"
              : `text-[var(--text-muted)] ${tabletInactiveHoverClassName ?? "hover:text-[var(--text-primary)]"} hover:bg-[var(--surface-sunken)] border border-transparent`
          }`}
          itemClassName="nav-item"
        />
      </SidebarGroup>
    </aside>
  );
}

export function DesktopSidebar({
  activeTab,
  onTabChange,
  footer,
  moreMenuFooter,
  moreActiveTabs,
}: SidebarProps): React.ReactElement {
  const { t } = useTranslation();
  const visiblePrimary = useVisiblePrimaryTabs();

  return (
    <aside className="hidden lg:flex flex-col gap-1 w-60 shrink-0 bg-[var(--surface-raised)] px-4 py-4 sticky top-[56px] h-[calc(100dvh-56px)] overflow-y-auto border-r border-[var(--border-subtle)]">
      <SidebarGroup label={t("nav.navigation")}>
        {visiblePrimary.map((id) => {
          const tab = PRIMARY_TABS.find((entry) => entry.id === id)!;
          const isActive = isNavigationTabActive(activeTab, tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`nav-item w-full text-left focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none ${isActive ? "active" : ""}`}
            >
              {tab.icon}
              <span>{t(tab.labelKey)}</span>
            </button>
          );
        })}

        <MoreMenu
          activeTab={activeTab}
          onTabChange={onTabChange}
          footer={moreMenuFooter}
          currentTabs={moreActiveTabs}
          triggerClassName={`nav-item w-full text-left focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:outline-none ${moreActiveTabs?.includes(activeTab) ? "active" : ""}`}
          itemClassName="nav-item"
        />
      </SidebarGroup>

      {/* Resources (wiki, changelog, GitHub, Telegram) are grouped by the
          platform footers, which already own those items — not repeated here. */}
      {footer}
    </aside>
  );
}
