import { Calculator, Clock, FileText, Menu, Warehouse } from "lucide-react";
import { useTranslation } from "react-i18next";

import { isWorkshopRoute, type Tab } from "@/shared/components/AppShell/tabs";
import { cn } from "@/shared/lib/cn";

/** Below Tailwind's `md`: phones in portrait, where this bar is the navigation. */
export const MOBILE_NAV_QUERY = "(max-width: 767px)";

/** Room at the end of the page for the pill, so the last control clears it. */
export const MOBILE_NAV_CLEARANCE =
  "pb-[calc(5.25rem+env(safe-area-inset-bottom))]";

interface StudioMobileNavProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  /** Opens the drawer with every other screen. */
  onOpenMenu: () => void;
  menuOpen: boolean;
}

const DESTINATIONS = [
  { id: "calculator", labelKey: "nav.calculator", Icon: Calculator },
  { id: "history", labelKey: "nav.history", Icon: Clock },
  { id: "quotes", labelKey: "nav.quotes", Icon: FileText },
  { id: "catalog", labelKey: "studio.mobileWorkshop", Icon: Warehouse },
] as const satisfies readonly { id: Tab; labelKey: string; Icon: unknown }[];

/**
 * The phone's navigation: the four screens of the daily flow (price a part,
 * find it again, quote it, look after the stock) within thumb reach, and
 * "Mais" for the rest. The floating pill is the family's phone menu (same
 * shape as the OfertaChina site): content stays visible around it.
 */
export function StudioMobileNav({
  activeTab,
  onTabChange,
  onOpenMenu,
  menuOpen,
}: StudioMobileNavProps) {
  const { t } = useTranslation();

  const isActive = (id: Tab) =>
    id === activeTab || (id === "catalog" && isWorkshopRoute(activeTab));
  const anyActive = DESTINATIONS.some(({ id }) => isActive(id));

  const itemClass = (active: boolean) =>
    cn(
      "flex min-h-[52px] min-w-0 flex-auto flex-col items-center justify-center gap-0.5 rounded-[22px] font-display text-[11px] font-semibold leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]",
      active
        ? "text-[var(--color-accent)]"
        : "text-[var(--color-text-secondary)]",
    );
  const iconClass = (active: boolean) =>
    cn(
      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
      active && "bg-[var(--color-accent-wash-strong)]",
    );

  return (
    <nav
      data-testid="studio-mobile-nav"
      aria-label={t("nav.mainNavigation")}
      className="studio-mobile-nav fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] flex select-none rounded-[28px] border border-[var(--color-border)] bg-surface-chrome px-1.5 py-1 shadow-[var(--shadow-lg)]"
      style={{ zIndex: "var(--z-passive)" }}
    >
      {DESTINATIONS.map(({ id, labelKey, Icon }) => {
        const active = isActive(id);
        return (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            aria-current={active ? "page" : undefined}
            className={itemClass(active)}
          >
            <span aria-hidden="true" className={iconClass(active)}>
              <Icon className="h-5 w-5" />
            </span>
            <span className="max-w-full truncate">{t(labelKey)}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenMenu}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        className={itemClass(!anyActive)}
      >
        <span aria-hidden="true" className={iconClass(!anyActive)}>
          <Menu className="h-5 w-5" />
        </span>
        <span>{t("studio.mobileMore")}</span>
      </button>
    </nav>
  );
}
