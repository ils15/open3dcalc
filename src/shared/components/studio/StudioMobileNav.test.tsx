import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Tab } from "@/shared/components/AppShell/tabs";
import i18n from "@/shared/i18n/i18n";
import { StudioMobileNav } from "./StudioMobileNav";

const DESTINATIONS = [
  { tab: "calculator", key: "nav.calculator" },
  { tab: "history", key: "nav.history" },
  { tab: "quotes", key: "nav.quotes" },
  { tab: "catalog", key: "studio.mobileWorkshop" },
] as const;

const renderNav = (activeTab: Tab, menuOpen = false) => {
  const onTabChange = vi.fn();
  const onOpenMenu = vi.fn();
  render(
    <StudioMobileNav
      activeTab={activeTab}
      onTabChange={onTabChange}
      onOpenMenu={onOpenMenu}
      menuOpen={menuOpen}
    />,
  );
  const nav = screen.getByTestId("studio-mobile-nav");
  return {
    nav,
    buttons: within(nav).getAllByRole("button"),
    onTabChange,
    onOpenMenu,
  };
};

const currentLabels = (buttons: HTMLElement[]) =>
  buttons
    .filter((button) => button.getAttribute("aria-current") === "page")
    .map((button) => button.textContent);

describe("StudioMobileNav", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("pt-BR");
  });

  it("offers five destinations in order, each at least 44px tall", () => {
    const { nav, buttons } = renderNav("calculator");

    expect(nav).toHaveAccessibleName(i18n.t("nav.mainNavigation"));
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Calculadora",
      "Histórico",
      "Orçamentos",
      "Oficina",
      "Mais",
    ]);
    for (const button of buttons) {
      expect(button).toHaveClass("min-h-[52px]");
    }
  });

  it.each(DESTINATIONS)(
    "marks only the $tab destination as the current page",
    ({ tab, key }) => {
      const { buttons } = renderNav(tab);

      expect(currentLabels(buttons)).toEqual([i18n.t(key)]);
      expect(buttons[4]).not.toHaveClass("text-[var(--color-accent)]");
    },
  );

  it.each(["inventory", "marketplace"] as const)(
    "marks Oficina on the workshop route %s",
    (tab) => {
      const { buttons } = renderNav(tab);

      expect(currentLabels(buttons)).toEqual(["Oficina"]);
      expect(buttons[4]).not.toHaveClass("text-[var(--color-accent)]");
    },
  );

  it.each(["dashboard", "settings", "wiki"] as const)(
    "marks no destination on %s and highlights Mais",
    (tab) => {
      const { buttons } = renderNav(tab);

      expect(currentLabels(buttons)).toEqual([]);
      expect(buttons[4]).toHaveClass("text-[var(--color-accent)]");
      for (const button of buttons.slice(0, 4)) {
        expect(button).not.toHaveClass("text-[var(--color-accent)]");
      }
    },
  );

  it("navigates to the chosen destination", () => {
    const { buttons, onTabChange, onOpenMenu } = renderNav("dashboard");

    DESTINATIONS.forEach(({ tab }, index) => {
      fireEvent.click(buttons[index]);
      expect(onTabChange).toHaveBeenLastCalledWith(tab);
    });
    expect(onTabChange).toHaveBeenCalledTimes(4);
    expect(onOpenMenu).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "opens the menu from Mais, announcing a dialog (open: %s)",
    (menuOpen) => {
      const { buttons, onTabChange, onOpenMenu } = renderNav(
        "calculator",
        menuOpen,
      );
      const more = buttons[4];

      expect(more).toHaveAttribute("aria-haspopup", "dialog");
      expect(more).toHaveAttribute("aria-expanded", String(menuOpen));
      fireEvent.click(more);
      expect(onOpenMenu).toHaveBeenCalledOnce();
      expect(onTabChange).not.toHaveBeenCalled();
    },
  );
});
