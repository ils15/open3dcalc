import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import i18n from "@/shared/i18n/i18n";

/**
 * Who owns the web App's destination — after the Studio layout refactor (#260).
 *
 * The old spec here asserted that the web App hands its destination to the
 * shared `AppShell` and that the transition travels through the shared
 * navigation store. Refactor #260 deleted `AppShell` from the web tree —
 * `App.tsx` renders `StudioLayout` alone, which owns `activeTab` in its own
 * `useState`. There is no shared owner to hand anything to any more, so the
 * previous assertions were testing a contract that no longer exists.
 *
 * The App opens on the calculator and the sidebar is the single owner for
 * module navigation. Calculator presentation controls live with calculator
 * content; global chrome owns navigation/status/actions. This spec drives the
 * real Studio shell and stubs the other destination views to keep assertions
 * focused on routing.
 * The stub pattern mirrors `StudioLayout.exportGuard.test.tsx`, the sibling
 * suite for the same component.
 *
 * The destination swap goes through `AnimatePresence mode="wait"`, so it lands
 * a frame after the click: every post-navigation assertion is awaited.
 */

vi.mock("@/shared/hooks/useAppInit", () => ({ useAppInit: vi.fn() }));
vi.mock("@/shared/hooks/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));

vi.mock("@/shared/components/studio/StudioDashboardView", () => ({
  StudioDashboardView: () => <div data-testid="view-dashboard" />,
}));
vi.mock("@/shared/components/studio/StudioSpoolView", () => ({
  StudioSpoolView: () => <div data-testid="view-inventory" />,
}));
vi.mock("@/shared/components/studio/StudioHistoryView", () => ({
  StudioHistoryView: () => <div data-testid="view-history" />,
}));
vi.mock("@/shared/components/studio/StudioCustomerView", () => ({
  StudioCustomerView: () => <div data-testid="view-customers" />,
}));
vi.mock("@/shared/components/studio/StudioQuotesView", () => ({
  StudioQuotesView: () => <div data-testid="view-quotes" />,
}));
vi.mock("@/shared/components/studio/StudioProductsView", () => ({
  StudioProductsView: () => <div data-testid="view-products" />,
}));
vi.mock("@/shared/components/studio/StudioMiniDashOverlay", () => ({
  StudioMiniDashOverlay: () => null,
}));
vi.mock("@/shared/components/studio/StudioShortcutsModal", () => ({
  StudioShortcutsModal: () => null,
}));
vi.mock("@/shared/components/studio/StudioQuoteModal", () => ({
  StudioQuoteModal: () => null,
}));
// Infill, Catalog, Wiki, Changelog, Privacy, Bento and Guided are reachable
// only by navigating to them, so they never render from the calculator. They
// are deliberately left unmocked: stubbing them would buy nothing and would
// take their module initialisation out of this suite's reach.
vi.mock("@/shared/components/DemoMode/DemoModeIndicator", () => ({
  DemoModeIndicator: () => null,
}));
vi.mock("@/shared/components/DemoMode/DemoExportBlockedToast", () => ({
  DemoExportBlockedToast: () => null,
}));
vi.mock("@/shared/components/Privacy/PrivacyOnboarding", () => ({
  PrivacyOnboarding: () => null,
}));
import App from "./App";

/** The two Studio rails, scoped so their shared labels cannot collide. */
interface Rails {
  sidebar: HTMLElement;
  header: HTMLElement;
}

function rails(container: HTMLElement): Rails {
  const header = container.querySelector("header");
  const sidebar = container.querySelector("aside");
  if (!header || !sidebar) {
    throw new Error("Studio chrome did not render a header and sidebar");
  }
  return { sidebar, header };
}

/**
 * Which destination the workspace is showing.
 *
 * Every destination except the calculator is stubbed above and announces
 * itself with a `view-*` test id. The calculator renders for real, so it is
 * identified by the `StudioHeader` breadcrumb — the signal a user actually
 * reads to know where they are.
 */
function currentView(): string | null {
  const views = screen
    .queryAllByTestId(/^view-/)
    .map((el) => el.getAttribute("data-testid"));
  if (views.length === 1) return views[0];
  if (views.length > 1) return views.join("+");
  return screen.queryByText("Calculadora 3D") ? "calculator" : null;
}

describe("web App navigation owner", () => {
  // The sidebar resolves labels through the shared nav.* keys; pin pt-BR so
  // literal assertions below do not depend on the detector's jsdom defaults.
  const previousLanguage = i18n.language;
  beforeAll(() => {
    void i18n.changeLanguage("pt-BR");
  });
  afterAll(() => {
    void i18n.changeLanguage(previousLanguage);
  });

  it("opens on the calculator", () => {
    render(<App />);

    expect(currentView()).toBe("calculator");
  });

  it("moves the workspace when a sidebar module is picked", async () => {
    render(<App />);

    fireEvent.click(screen.getByTitle("Histórico"));

    expect(await screen.findByTestId("view-history")).toBeInTheDocument();
    expect(currentView()).toBe("view-history");
  });

  it("keeps navigation in the sidebar and opens settings from sidebar or header", async () => {
    const { container } = render(<App />);
    const { sidebar, header } = rails(container);

    expect(
      within(sidebar).getByRole("button", { name: "Orçamentos" }),
    ).toBeInTheDocument();
    expect(
      within(header).queryByRole("button", { name: "Orçamentos" }),
    ).not.toBeInTheDocument();
    expect(
      within(header).queryByRole("button", { name: "Clássico" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(sidebar).getByRole("button", { name: "Configurações" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Configurações" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("main")).getByRole("button", {
        name: "Clássico",
      }),
    ).toBeInTheDocument();
  });

  it("marks the selected module only in the sidebar", async () => {
    const { container } = render(<App />);
    const { sidebar, header } = rails(container);

    fireEvent.click(within(sidebar).getByRole("button", { name: "Clientes" }));
    expect(await screen.findByTestId("view-customers")).toBeInTheDocument();

    expect(
      within(sidebar).getByRole("button", { name: "Clientes" }).className,
    ).toContain("bg-[var(--color-accent-subtle)]");
    expect(
      within(sidebar).getByRole("button", { name: "Calculadora" }).className,
    ).not.toContain("bg-[var(--color-accent-subtle)]");
    expect(
      within(header).queryByRole("button", { name: "Clientes" }),
    ).not.toBeInTheDocument();
  });

  it("switches destination from the keyboard shortcuts", async () => {
    render(<App />);

    // StudioLayout keeps the old shortcuts, but printer and stock routes now
    // open sections inside Minha Oficina rather than standalone destinations.
    fireEvent.keyDown(window, { key: "3" });
    const printerTab = await screen.findByRole("tab", {
      name: /Printers|Impressoras/,
    });
    expect(printerTab).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(window, { key: "4" });
    await vi.waitFor(() => {
      expect(
        screen
          .getAllByRole("tab", { name: /Stock|Estoque/ })
          .some((tab) => tab.getAttribute("aria-selected") === "true"),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole("tab", { name: /Materials|Materiais/ }));
    await vi.waitFor(() => {
      expect(
        screen
          .getAllByRole("tab", { name: /Materials|Materiais/ })
          .some((tab) => tab.getAttribute("aria-selected") === "true"),
      ).toBe(true);
    });

    fireEvent.keyDown(window, { key: "2" });
    expect(await screen.findByText("Dashboard Geral")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "1" });
    expect(await screen.findByText("Calculadora 3D")).toBeInTheDocument();
    expect(currentView()).toBe("calculator");
  });

  it("ignores shortcuts typed into a field", async () => {
    render(<App />);

    fireEvent.click(screen.getByTitle("Histórico"));
    expect(await screen.findByTestId("view-history")).toBeInTheDocument();

    const input: ReactElement = <input aria-label="cena" />;
    const { container } = render(input);
    fireEvent.keyDown(container.querySelector("input") as HTMLInputElement, {
      key: "1",
    });

    expect(currentView()).toBe("view-history");
  });
});
