import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Tab } from "@/shared/components/AppShell/tabs";

vi.mock("@/shared/config/betaChannel", () => ({ isBetaChannel: false }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "pt-BR" },
  }),
}));

import { StudioSidebar } from "./StudioSidebar";

function renderSidebar(collapsed = false) {
  return render(
    <StudioSidebar
      activeTab={"calculator" as Tab}
      onTabChange={vi.fn()}
      collapsed={collapsed}
      onToggleCollapse={vi.fn()}
    />,
  );
}

describe("StudioSidebar Stable layout", () => {
  it("keeps Stable navigation targets at least 44px", () => {
    renderSidebar();
    const btn = screen.getByRole("button", { name: "nav.calculator" });
    expect(btn).toHaveClass("min-h-11", "min-w-11");
    const toggle = screen.getByRole("button", {
      name: /nav\.collapsePanel|nav\.expandPanel/i,
    });
    expect(toggle).toHaveClass("min-h-11", "min-w-11");
  });

  it("keeps the Stable collapsed rail wide enough for 44px targets", () => {
    const { container } = renderSidebar(true);
    const aside = container.querySelector("aside") as HTMLElement;
    expect(aside.className).toMatch(/(^|\s)w-\[68px\](\s|$)/);
  });

  it("scrolls navigation inside the Stable dock-safe workspace", () => {
    const { container } = renderSidebar();
    const aside = container.querySelector("aside") as HTMLElement;
    expect(aside.className).toBe(
      "bg-surface-chrome border-r border-border-subtle hidden md:flex flex-col select-none shrink-0 transition-all duration-200 z-30 h-full min-h-0 overflow-hidden w-60",
    );
    expect(aside.className).toMatch(/(^|\s)h-full(\s|$)/);
    expect(aside.className).toMatch(/(^|\s)overflow-hidden(\s|$)/);
    expect(
      aside.querySelector(".flex-1.min-h-0.overflow-y-auto"),
    ).not.toBeNull();
    // The brand block stays put while the navigation below it scrolls.
    const [brand, navigation] = Array.from(aside.children) as HTMLElement[];
    expect(brand).toHaveClass("h-16", "shrink-0");
    expect(brand.querySelector("svg")).not.toBeNull();
    expect(navigation).toHaveClass("flex-1", "min-h-0", "overflow-y-auto");
    const sidebarBottom = aside.lastElementChild as HTMLElement;
    expect(sidebarBottom).toHaveClass("p-3", "shrink-0");
    expect(screen.queryByText("Moeda Base")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /nav\.collapsePanel/i }),
    ).toBeInTheDocument();
  });
});
