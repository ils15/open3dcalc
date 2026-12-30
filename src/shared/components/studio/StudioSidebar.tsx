import React, { useEffect } from "react";
import {
  Calculator,
  BarChart3,
  Grid3x3,
  Warehouse,
  Clock,
  Users,
  BookOpen,
  FileText,
  Package,
  Settings,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
  Gauge,
  Globe,
  Moon,
  Sun,
} from "lucide-react";
import { useSafeStudioTheme } from "./useSafeStudioTheme";
import { Tab } from "@/shared/components/AppShell/tabs";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { LogoMark, Wordmark } from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { useTranslation } from "react-i18next";
import { APP_VERSION } from "@/shared/version";

interface StudioSidebarProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** Optional per-module decoration (static hint and/or live count). */
  modules?: StudioModule[];
  /** Mobile (< md) slide-over drawer visibility. */
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  /** Mini-Dash shortcut in the mobile drawer. */
  onOpenMiniDash?: () => void;
}

export interface StudioSubModule {
  id: Tab;
  label: string;
  countBadge?: number;
  badgeCount?: number;
}

export interface StudioModule {
  id: Tab;
  label: string;
  icon: React.ReactElement;
  group?: "production" | "commercial" | "workshop";
  /** Small static hint rendered after the label (e.g. "beta"). */
  badge?: string;
  /** Live count badge, e.g. the number of quotes awaiting action. */
  countBadge?: number;
  /** Optional direct 1-click sub-routes rendered when the sidebar is expanded. */
  subItems?: StudioSubModule[];
}

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  modules,
  mobileOpen = false,
  onCloseMobile,
  onOpenMiniDash,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));
  const { theme, toggleTheme } = useSafeStudioTheme();
  const drawerActionClass =
    "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

  useEffect(() => {
    if (!mobileOpen || !onCloseMobile) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const allModules: StudioModule[] = [
    {
      id: "calculator" as Tab,
      label: t("nav.calculator"),
      icon: <Calculator className="w-4 h-4" />,
      group: "production",
    },
    {
      id: "dashboard" as Tab,
      label: t("nav.dashboard"),
      icon: <BarChart3 className="w-4 h-4" />,
      group: "production",
    },
    {
      id: "infill" as Tab,
      label: t("nav.infill"),
      icon: <Grid3x3 className="w-4 h-4" />,
      group: "production",
    },
    {
      id: "quotes" as Tab,
      label: t("nav.quotes"),
      icon: <FileText className="w-4 h-4" />,
      group: "commercial",
    },
    {
      id: "history" as Tab,
      label: t("nav.history"),
      icon: <Clock className="w-4 h-4" />,
      group: "commercial",
    },
    {
      id: "customers" as Tab,
      label: t("nav.customers"),
      icon: <Users className="w-4 h-4" />,
      group: "commercial",
    },
    {
      id: "products" as Tab,
      label: t("nav.products"),
      icon: <Package className="w-4 h-4" />,
      group: "commercial",
    },
    {
      id: "catalog" as Tab,
      label: t("nav.catalog"),
      icon: <Warehouse className="w-4 h-4" />,
      group: "workshop",
      subItems: [
        {
          id: "catalog" as Tab,
          label: t("nav.workshopSubPrinters"),
        },
        {
          id: "inventory" as Tab,
          label: t("nav.workshopSubInventory"),
        },
        {
          id: "marketplace" as Tab,
          label: t("nav.workshopSubMarketplace"),
        },
      ],
    },
    {
      id: "settings" as Tab,
      label: t("nav.settings"),
      icon: <Settings className="w-4 h-4" />,
      group: "workshop",
    },
    {
      id: "privacy" as Tab,
      label: t("nav.privacy"),
      icon: <ShieldCheck className="w-4 h-4" />,
      group: "workshop",
    },
  ];

  // Beta is a Web-only synthetic channel: the privacy route is gated in
  // StudioLayout (`activeTab === "privacy" && !isBetaChannel`), so leaving the
  // sidebar entry visible would land Beta on a blank view. Mirror
  // StudioSubHeader's filter and hide it here too.
  const visibleModules = isBetaChannel
    ? allModules.filter((m) => m.id !== "privacy")
    : allModules;

  // The caller may override a module to attach a badge/count; unknown ids fall
  // back to the default entry so a typo degrades to a plain item instead of
  // dropping a navigation destination.
  const resolvedModules = visibleModules.map((m) => {
    const override = modules?.find((o) => o.id === m.id);
    if (!override) return m;
    const mergedSubItems = m.subItems?.map((sub) => {
      const subOverride = override.subItems?.find((so) => so.id === sub.id);
      return subOverride ? { ...sub, ...subOverride } : sub;
    });
    return {
      ...m,
      ...override,
      group: m.group,
      subItems: mergedSubItems ?? override.subItems ?? m.subItems,
    };
  });

  const moduleGroups: Array<{
    key: NonNullable<StudioModule["group"]>;
    label: string;
    items: StudioModule[];
  }> = [
    {
      key: "production" as const,
      label: t("nav.groupProduction"),
      items: resolvedModules.filter((m) => m.group === "production"),
    },
    {
      key: "commercial" as const,
      label: t("nav.groupCommercial"),
      items: resolvedModules.filter((m) => m.group === "commercial"),
    },
    {
      key: "workshop" as const,
      label: t("nav.groupWorkshop"),
      items: resolvedModules.filter((m) => m.group === "workshop"),
    },
  ].filter((g) => g.items.length > 0);

  const resources = [
    {
      label: t("nav.docsWiki"),
      icon: <BookOpen className="w-3.5 h-3.5" />,
      tab: "wiki" as Tab,
    },
    {
      label: t("nav.releaseNotes"),
      icon: <FileText className="w-3.5 h-3.5" />,
      tab: "changelog" as Tab,
    },
    {
      label: t("nav.github"),
      icon: <BrandIcon brand="github" className="w-3.5 h-3.5" />,
      href: "https://github.com/ils15/open3dcalc",
    },
    {
      label: t("nav.communityTelegram"),
      icon: <BrandIcon brand="telegram" className="w-3.5 h-3.5" />,
      href: "https://t.me/open3dcalc",
    },
  ];

  // The sidebar is now the only module navigation at every breakpoint, so its
  // collapsed rail and all destinations must remain usable as 44px targets.
  // Alvo de 44px no toque; com mouse a linha fica mais baixa e o menu inteiro
  // cabe na tela.
  const navTarget = "min-h-11 min-w-11 pointer-fine:min-h-9";
  const railWidth = collapsed ? "w-[68px]" : "w-60";
  const sidebarTopClassName = "flex-1 min-h-0 overflow-y-auto";
  const sidebarBottomClassName =
    "shrink-0 p-3 md:p-2 border-t border-[var(--color-border)]";

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const isCollapsed = isMobileDrawer ? false : collapsed;
    const handleSelectTab = (tab: Tab) => {
      onTabChange(tab);
      if (isMobileDrawer) {
        onCloseMobile?.();
      }
    };

    return (
      <>
        {/* A marca fica fora da área que rola. */}
        <div className="h-16 shrink-0 border-b border-[var(--color-border)] px-4 flex items-center gap-2.5">
          <LogoMark size={36} />
          {!isCollapsed && (
            <div className="flex flex-col justify-center min-w-0 flex-1">
              <Wordmark className="text-[17px]" />
              <span className="mt-1 text-[11px] font-medium text-[var(--color-text-muted)] leading-tight truncate">
                {isEn ? "3D print pricing" : "Preço certo na impressão 3D"}
              </span>
            </div>
          )}
          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={isEn ? "Close menu" : "Fechar menu"}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className={sidebarTopClassName}>
          {/* Grouped Modules Navigation */}
          <div className="px-3 py-3">
            <nav
              id={
                isMobileDrawer ? "beta-sidebar-mobile-nav" : "beta-sidebar-nav"
              }
              aria-label={t("nav.mainNavigation")}
              className="flex flex-col gap-4"
            >
              {moduleGroups.map((group, groupIdx) => (
                <div key={group.key} className="flex flex-col gap-0.5 md:gap-0">
                  {!isCollapsed ? (
                    <p className="text-[11px] leading-4 font-bold uppercase tracking-wider text-[var(--color-text-muted)] px-2.5 mb-1.5">
                      {group.label}
                    </p>
                  ) : (
                    groupIdx > 0 && (
                      <div
                        aria-hidden="true"
                        className="h-px bg-[var(--color-border)] mx-2 mb-1.5 md:mb-1"
                      />
                    )
                  )}
                  {group.items.map((m) => {
                    const isActive =
                      activeTab === m.id ||
                      (m.id === "catalog" &&
                        (activeTab === "inventory" ||
                          activeTab === "marketplace"));
                    const hasCount =
                      typeof m.countBadge === "number" && m.countBadge > 0;
                    return (
                      <div
                        key={m.id}
                        className="flex flex-col gap-0.5 md:gap-0"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectTab(m.id)}
                          title={m.label}
                          aria-label={m.label}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "relative w-full flex",
                            navTarget,
                            "items-center",
                            isCollapsed
                              ? "justify-center px-0"
                              : "gap-2.5 px-2.5",
                            "py-1.5 rounded-lg text-[13px] leading-5 font-semibold transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-primary)]",
                            isActive
                              ? "bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)] border border-transparent"
                              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] border border-transparent",
                          )}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-2.5 bottom-2.5 md:top-1 md:bottom-1 w-1 rounded-r-full bg-[var(--color-accent)]"
                            />
                          )}
                          <span
                            className={`relative shrink-0 ${
                              isActive
                                ? "text-[var(--color-accent)]"
                                : "text-[var(--color-text-secondary)]"
                            }`}
                          >
                            {m.icon}
                            {isCollapsed && hasCount && (
                              <span
                                aria-hidden="true"
                                className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[var(--color-accent)] ring-2 ring-[var(--color-bg-surface)]"
                              />
                            )}
                          </span>
                          {!isCollapsed && (
                            <div className="flex-1 flex items-center justify-between gap-1.5 overflow-hidden text-left">
                              <span className="truncate">{m.label}</span>
                              {m.badge && (
                                <span className="text-[10px] leading-none tabular-nums text-[var(--color-text-muted)] bg-[var(--color-bg-secondary)] px-1.5 py-0.5 rounded border border-[var(--color-border)] shrink-0">
                                  {m.badge}
                                </span>
                              )}
                              {hasCount && (
                                <span className="text-[10px] tabular-nums font-bold text-[var(--color-accent)] bg-[var(--color-accent-icon-bg)] px-1.5 py-0.5 rounded-full shrink-0 leading-none">
                                  {m.countBadge! > 99 ? "99+" : m.countBadge}
                                </span>
                              )}
                            </div>
                          )}
                        </button>

                        {!isCollapsed &&
                          m.subItems &&
                          m.subItems.length > 0 && (
                            <div className="ml-4 mt-0.5 md:mt-0 flex flex-col gap-0.5 md:gap-0 border-l border-[var(--color-border)] pl-2.5">
                              {m.subItems.map((sub) => {
                                const isSubActive = activeTab === sub.id;
                                const subBadgeCount =
                                  sub.countBadge ?? sub.badgeCount;
                                const hasSubCount =
                                  typeof subBadgeCount === "number" &&
                                  subBadgeCount > 0;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => handleSelectTab(sub.id)}
                                    title={sub.label}
                                    aria-label={sub.label}
                                    aria-pressed={isSubActive}
                                    className={cn(
                                      "flex min-h-11 pointer-fine:min-h-8 w-full items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs leading-4 transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]",
                                      isSubActive
                                        ? "border-transparent bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)]"
                                        : "border-transparent font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]",
                                    )}
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                                      <span className="truncate">
                                        {sub.label}
                                      </span>
                                    </span>
                                    {hasSubCount && (
                                      <span className="shrink-0 rounded-full bg-[var(--color-accent-icon-bg)] px-1.5 py-0.5 tabular-nums text-[10px] font-bold leading-none text-[var(--color-accent)]">
                                        {subBadgeCount! > 99
                                          ? "99+"
                                          : subBadgeCount}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>

          {/* Resources Section */}
          <div className="px-3 pt-3 pb-2 border-t border-[var(--color-border)]">
            {!isCollapsed && (
              <p className="text-[11px] leading-4 font-bold uppercase tracking-wider text-[var(--color-text-muted)] px-2.5 mb-1.5">
                {t("nav.resources")}
              </p>
            )}
            <nav
              aria-label={t("nav.resources")}
              className="flex flex-col gap-0.5 md:gap-0"
            >
              {resources.map((r, i) => {
                if (r.href) {
                  return (
                    <a
                      key={i}
                      href={r.href}
                      target="_blank"
                      rel="noreferrer"
                      title={r.label}
                      aria-label={r.label}
                      className={`w-full flex ${navTarget} items-center ${
                        isCollapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
                      } py-1.5 rounded-lg text-[13px] leading-5 font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]`}
                    >
                      {r.icon}
                      {!isCollapsed && (
                        <div className="flex-1 flex items-center justify-between text-left min-w-0">
                          <span className="truncate">{r.label}</span>
                          <ExternalLink
                            className="w-3 h-3 shrink-0 text-[var(--color-text-muted)]"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </a>
                  );
                }
                const isActive = activeTab === r.tab;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => r.tab && handleSelectTab(r.tab)}
                    title={r.label}
                    aria-label={r.label}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative w-full flex ${navTarget} items-center ${
                      isCollapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
                    } py-1.5 rounded-lg text-[13px] leading-5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                      isActive
                        ? "text-[var(--color-accent)] bg-[var(--color-accent-subtle)] border border-transparent font-semibold"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] border border-transparent"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2.5 bottom-2.5 md:top-1 md:bottom-1 w-1 rounded-r-full bg-[var(--color-accent)]"
                      />
                    )}
                    {r.icon}
                    {!isCollapsed && (
                      <div className="flex-1 flex items-center justify-between text-left min-w-0">
                        <span className="truncate">{r.label}</span>
                        <ChevronRight
                          className={`w-3 h-3 shrink-0 ${
                            isActive
                              ? "text-[var(--color-accent)]"
                              : "text-[var(--color-text-muted)]"
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bottom: Version + Collapse toggle (desktop rail only). */}
        <div className={sidebarBottomClassName}>
          {isMobileDrawer && (
            <div className="mb-2 grid grid-cols-3 gap-1.5">
              {onOpenMiniDash && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile?.();
                    onOpenMiniDash();
                  }}
                  className={drawerActionClass}
                >
                  <Gauge className="h-4 w-4" aria-hidden="true" />
                  {t("studio.mobileSummary")}
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                className={drawerActionClass}
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
                {t(
                  theme === "dark"
                    ? "studio.mobileThemeLight"
                    : "studio.mobileThemeDark",
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  void i18n.changeLanguage(isEn ? "pt-BR" : "en-US")
                }
                className={drawerActionClass}
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                {isEn ? "Português" : "English"}
              </button>
            </div>
          )}
          {!isCollapsed ? (
            <div className="mb-2 md:mb-1 px-2.5 py-1.5 md:py-1 rounded-xl bg-surface-sunken border border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-positive inline-block shrink-0" />
                <span className="font-mono text-xs font-bold text-text-primary">
                  v{APP_VERSION}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectTab("changelog")}
                className="text-[11px] font-medium text-accent hover:underline"
              >
                {t("nav.releaseNotes")}
              </button>
            </div>
          ) : (
            <div
              className="mb-2 md:mb-1 flex justify-center"
              title={`Open3DCalc v${APP_VERSION}`}
            >
              <span className="px-1.5 py-0.5 rounded-md bg-surface-sunken border border-border-subtle font-mono text-[10px] font-bold text-text-secondary">
                v{APP_VERSION}
              </span>
            </div>
          )}
          {!isMobileDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-controls="beta-sidebar-nav"
              aria-label={
                collapsed ? t("nav.expandPanel") : t("nav.collapsePanel")
              }
              title={
                collapsed
                  ? `v${APP_VERSION} • ${t("nav.expandPanel")}`
                  : undefined
              }
              className={cn(
                "w-full flex",
                navTarget,
                "items-center justify-center gap-2 py-2 md:py-1 rounded-lg text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] border border-[var(--color-border)] bg-[var(--surface)] transition-all active:translate-y-[1px]",
              )}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4" />
                  <span>{t("nav.collapsePanel")}</span>
                </>
              )}
            </button>
          )}
        </div>
      </>
    );
  };

  return (
    <>
      <aside
        className={
          isBetaChannel
            ? `bg-surface-chrome border-r border-border-subtle hidden md:flex flex-col select-none shrink-0 transition-all duration-200 z-30 sticky top-0 h-[calc(100dvh-4rem)] ${railWidth}`
            : `bg-surface-chrome border-r border-border-subtle hidden md:flex flex-col select-none shrink-0 transition-all duration-200 z-30 h-full min-h-0 overflow-hidden ${railWidth}`
        }
      >
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 flex justify-end md:hidden bg-overlay-scrim backdrop-blur-xs"
          style={{ zIndex: "var(--z-panel)" }}
          role="dialog"
          aria-modal="true"
          aria-label={t("nav.mainNavigation")}
          onClick={(event) => {
            if (event.target === event.currentTarget) onCloseMobile?.();
          }}
        >
          <div className="flex h-full min-h-0 w-72 max-w-[85vw] flex-col overflow-hidden border-l border-border-subtle bg-surface-chrome pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-2xl select-none">
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
};
