import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutStore } from "@/shared/stores/layoutStore";
import { ResultsSidebar } from "../ResultsSidebar";

vi.mock("../ResultsPanel", () => ({
  ResultsPanel: ({
    sidebarMode,
    sidebarTab,
    compactView,
  }: {
    sidebarMode?: string;
    sidebarTab?: string;
    compactView?: string;
  }) => (
    <div
      data-testid="shared-results-panel"
      data-sidebar-mode={sidebarMode}
      data-sidebar-tab={sidebarTab}
      data-compact-view={compactView}
    />
  ),
}));

describe("ResultsSidebar", () => {
  beforeEach(() => {
    localStorage.clear();
    useLayoutStore.setState({
      layoutMode: "classic",
      sidebarMode: "compact",
      compactView: "chart",
    });
  });

  it("omits the mode and compact view switcher bars now housed in Settings", () => {
    render(<ResultsSidebar />);

    for (const mode of ["compact", "tabs", "dock", "expanded"]) {
      expect(
        screen.queryByTestId(`sidebar-mode-${mode}`),
      ).not.toBeInTheDocument();
    }
    expect(
      screen.queryByTestId("sidebar-compact-chart"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("sidebar-compact-bars"),
    ).not.toBeInTheDocument();
  });

  it("reads sidebarMode and compactView from layoutStore and forwards them to the panel", () => {
    render(<ResultsSidebar />);

    expect(screen.getByTestId("shared-results-panel")).toHaveAttribute(
      "data-sidebar-mode",
      "compact",
    );
    expect(screen.getByTestId("shared-results-panel")).toHaveAttribute(
      "data-compact-view",
      "chart",
    );

    act(() => {
      useLayoutStore.setState({ sidebarMode: "dock", compactView: "bars" });
    });

    expect(screen.getByTestId("results-sidebar-shell")).toHaveAttribute(
      "data-sidebar-mode",
      "dock",
    );
    expect(screen.getByTestId("shared-results-panel")).toHaveAttribute(
      "data-sidebar-mode",
      "dock",
    );
    expect(screen.getByTestId("shared-results-panel")).toHaveAttribute(
      "data-compact-view",
      "bars",
    );
  });

  it("flows with the page as a sidebar and scrolls only inside the sheet", () => {
    const { rerender } = render(<ResultsSidebar />);

    expect(
      screen.queryByTestId("sidebar-overflow-badge"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("results-sidebar-scroll-region").className,
    ).not.toContain("overflow-y");

    rerender(<ResultsSidebar presentation="inline" />);
    expect(
      screen.getByTestId("results-sidebar-scroll-region").className,
    ).toContain("overflow-y-auto");
  });

  // The tag shipped `aria-controls="results-sidebar-panel"` on every tab while
  // the region it pointed at had no `role="tabpanel"` and no `aria-labelledby`,
  // so the tabs announced a relationship to nothing (WCAG 4.1.2).
  it("wires the tabs mode as a complete tablist/tabpanel relationship", async () => {
    const user = userEvent.setup();
    useLayoutStore.setState({ sidebarMode: "tabs" });
    render(<ResultsSidebar />);

    const panel = screen.getByTestId("results-sidebar-scroll-region");
    const chartTab = screen.getByTestId("sidebar-tab-chart");

    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", chartTab.id);
    expect(chartTab).toHaveAttribute("role", "tab");
    expect(chartTab).toHaveAttribute("aria-selected", "true");
    expect(chartTab).toHaveAttribute("aria-controls", panel.id);

    // Following the relationship keeps labelling in sync with the active tab.
    await user.click(screen.getByTestId("sidebar-tab-actions"));

    expect(panel).toHaveAttribute(
      "aria-labelledby",
      screen.getByTestId("sidebar-tab-actions").id,
    );
    expect(screen.getByTestId("sidebar-tab-actions")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("does not claim a tabpanel relationship outside the tabs mode", () => {
    render(<ResultsSidebar />);

    const panel = screen.getByTestId("results-sidebar-scroll-region");
    expect(panel).not.toHaveAttribute("role");
    expect(panel).not.toHaveAttribute("aria-labelledby");
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });
});
