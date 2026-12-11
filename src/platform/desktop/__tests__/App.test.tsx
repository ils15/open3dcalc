import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";

// ─── Mock desktop-only & heavy Studio view dependencies ───
vi.mock(
  "@/platform/desktop/components/UpdateNotification/UpdateNotification",
  () => ({
    UpdateNotification: () => (
      <div data-testid="update-notification">UpdateNotification</div>
    ),
  }),
);
const mockUseUpdaterAutoCheck = vi.fn();
vi.mock("@/platform/desktop/hooks/useUpdaterAutoCheck", () => ({
  useUpdaterAutoCheck: () => mockUseUpdaterAutoCheck(),
}));
vi.mock(
  "@/platform/desktop/components/PasswordlessPiiStatus/PasswordlessPiiStatus",
  () => ({
    PasswordlessPiiStatus: () => (
      <div data-testid="passwordless-pii-status">PasswordlessPiiStatus</div>
    ),
  }),
);
vi.mock("@/shared/components/Privacy/PrivacyOnboarding", () => ({
  PrivacyOnboarding: () => (
    <div data-testid="privacy-onboarding">PrivacyOnboarding</div>
  ),
}));
vi.mock("@/shared/components/ui/Tutorial", () => ({
  Tutorial: () => <div data-testid="tutorial">Tutorial</div>,
}));
vi.mock("@/shared/hooks/useAppInit", () => ({ useAppInit: vi.fn() }));
vi.mock("@/shared/hooks/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));

vi.mock("@/shared/components/studio/StudioDashboardView", () => ({
  StudioDashboardView: () => <div data-testid="view-dashboard" />,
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
vi.mock("@/shared/components/Catalog/WorkshopHub", () => ({
  WorkshopHub: ({ activeTab }: { activeTab: string }) => (
    <div data-testid="workshop-hub">{activeTab}</div>
  ),
}));
vi.mock("@/shared/components/Wiki/WikiPage", () => ({
  WikiPage: () => <div data-testid="view-wiki">WikiPage</div>,
}));
vi.mock("@/shared/components/Changelog/ChangelogPage", () => ({
  ChangelogPage: () => <div data-testid="view-changelog">ChangelogPage</div>,
}));
vi.mock("@/shared/stores/storeBridge", () => ({
  restoreAutoSnapshot: vi.fn(),
}));
vi.mock("@/shared/stores/historyStore", () => {
  const state = { entries: [], addEntry: vi.fn() };
  return {
    useHistoryStore: Object.assign(
      vi.fn((selector?: (s: typeof state) => unknown) =>
        selector ? selector(state) : state,
      ),
      {
        getState: vi.fn(() => state),
        persist: { setOptions: vi.fn() },
      },
    ),
  };
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "pt-BR", changeLanguage: vi.fn() },
  }),
  Trans: ({ children }: { children: ReactNode }) => children,
  I18nextProvider: ({ children }: { children: ReactNode }) => children,
  initReactI18next: { type: "3rdParty", init: vi.fn() },
}));

// ─── Import after mocks ───
import App from "@/platform/desktop/App";
import { useLayoutStore } from "@/shared/stores/layoutStore";

describe("desktop App shell (StudioLayout parity)", () => {
  beforeEach(() => {
    mockUseUpdaterAutoCheck.mockClear();
    useLayoutStore.setState({ layoutMode: "classic" });
  });

  it("renders Studio chrome alongside desktop-only notices and auto-update hook", () => {
    const { container } = render(<App />);

    expect(container.querySelector("header")).toBeInTheDocument();
    expect(container.querySelector("aside")).toBeInTheDocument();
    expect(screen.getByTestId("update-notification")).toBeInTheDocument();
    expect(screen.getByTestId("privacy-onboarding")).toBeInTheDocument();
    expect(screen.getByTestId("passwordless-pii-status")).toBeInTheDocument();
    expect(mockUseUpdaterAutoCheck).toHaveBeenCalledTimes(1);
  });

  it("mounts Tutorial only in classic layout mode", () => {
    const { rerender } = render(<App />);
    expect(screen.getByTestId("tutorial")).toBeInTheDocument();

    useLayoutStore.setState({ layoutMode: "bento" });
    rerender(<App />);
    expect(screen.queryByTestId("tutorial")).toBeNull();
  });

  it("switches Studio views from the desktop sidebar", async () => {
    const { container } = render(<App />);
    const sidebar = container.querySelector("aside")!;

    fireEvent.click(
      within(sidebar).getByRole("button", { name: "nav.dashboard" }),
    );
    expect(await screen.findByTestId("view-dashboard")).toBeInTheDocument();

    fireEvent.click(
      within(sidebar).getByRole("button", { name: "nav.history" }),
    );
    expect(await screen.findByTestId("view-history")).toBeInTheDocument();

    fireEvent.click(
      within(sidebar).getByRole("button", { name: "nav.catalog" }),
    );
    expect(await screen.findByTestId("workshop-hub")).toHaveTextContent(
      "catalog",
    );
  });

  it("keeps Wiki and Changelog reachable from the Studio sidebar resources", async () => {
    const { container } = render(<App />);
    const sidebar = container.querySelector("aside")!;

    fireEvent.click(
      within(sidebar).getByRole("button", { name: "nav.docsWiki" }),
    );
    expect(await screen.findByTestId("view-wiki")).toBeInTheDocument();

    fireEvent.click(
      within(sidebar).getByRole("button", { name: "nav.releaseNotes" }),
    );
    expect(await screen.findByTestId("view-changelog")).toBeInTheDocument();
  });
});
