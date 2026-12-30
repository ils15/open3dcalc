import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Tab } from "@/shared/components/AppShell/tabs";
import { WorkshopHub } from "../WorkshopHub";
import { ptBR } from "@/shared/test/ptBR";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => (key.startsWith("businessProfile.") ? ptBR(key) : key),
  }),
}));

vi.mock("../CatalogTab", () => ({
  CatalogTab: ({ activeSection }: { activeSection: string }) => (
    <div data-testid="catalog-section">{activeSection}</div>
  ),
}));

const setStockView = vi.fn();
let fakeStockView: "shelf" | "manager" | undefined = undefined;

vi.mock("@/shared/stores/layoutStore", () => ({
  useLayoutStore: Object.assign(
    vi.fn((selector: (s: unknown) => unknown) =>
      selector({
        stockView: fakeStockView,
        setStockView,
      }),
    ),
    { getState: vi.fn() },
  ),
}));

vi.mock("@/shared/components/SpoolShelf", () => ({
  SpoolShelf: () => <div data-testid="shelf-section" />,
  SpoolManagerView: () => <div data-testid="manager-section" />,
}));

function renderHub(activeTab: Tab) {
  return render(<WorkshopHub activeTab={activeTab} onTabChange={vi.fn()} />);
}

describe("WorkshopHub", () => {
  it("opens stock from the legacy inventory route", () => {
    renderHub("inventory");

    expect(screen.getByRole("tab", { name: "workshop.stock" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // The full management view is the default stock presentation.
    expect(screen.getByTestId("manager-section")).toBeInTheDocument();
  });

  it("toggles stock between management and shelf, persisting the choice", () => {
    renderHub("inventory");

    const shelfToggle = screen.getByRole("button", {
      name: "workshop.stockViewShelf",
    });
    expect(shelfToggle).toHaveClass("min-h-10", "sm:min-h-9");
    fireEvent.click(shelfToggle);

    expect(setStockView).toHaveBeenCalledWith("shelf");

    fakeStockView = "shelf";
    render(<WorkshopHub activeTab="inventory" onTabChange={vi.fn()} />);
    expect(screen.getByTestId("shelf-section")).toBeInTheDocument();
    fakeStockView = undefined;
  });

  it("opens seller fee profiles from the legacy Marketplace route", () => {
    renderHub("marketplace");

    expect(
      screen.getByRole("tab", { name: "workshop.salesChannels" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("catalog-section")).toHaveTextContent(
      "marketplaces",
    );
  });

  it("switches to materials inside the same workshop destination", () => {
    const onTabChange = vi.fn();
    render(<WorkshopHub activeTab="catalog" onTabChange={onTabChange} />);

    fireEvent.click(screen.getByRole("tab", { name: "workshop.materials" }));

    expect(onTabChange).toHaveBeenCalledWith("catalog");
    expect(screen.getByTestId("catalog-section")).toHaveTextContent(
      "materials",
    );
  });

  it("switches to business profile section", () => {
    const onTabChange = vi.fn();
    render(<WorkshopHub activeTab="catalog" onTabChange={onTabChange} />);

    fireEvent.click(
      screen.getByRole("tab", { name: "workshop.businessProfile" }),
    );

    expect(onTabChange).toHaveBeenCalledWith("catalog");
    expect(
      screen.getByRole("tab", { name: "workshop.businessProfile" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(/identidade visual & logotipo/i),
    ).toBeInTheDocument();
  });
});
