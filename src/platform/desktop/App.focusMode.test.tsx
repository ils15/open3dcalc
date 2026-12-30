import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { shellPtBR } from "@/shared/test/ptBR";
import { fireEvent, render, screen } from "@testing-library/react";

import { useLayoutStore } from "@/shared/stores/layoutStore";

vi.mock(
  "@/platform/desktop/components/UpdateNotification/UpdateNotification",
  () => ({
    UpdateNotification: () => (
      <div data-testid="update-notification">UpdateNotification</div>
    ),
  }),
);
vi.mock("@/platform/desktop/hooks/useUpdaterAutoCheck", () => ({
  useUpdaterAutoCheck: vi.fn(),
}));
vi.mock(
  "@/platform/desktop/components/PasswordlessPiiStatus/PasswordlessPiiStatus",
  () => ({
    PasswordlessPiiStatus: () => (
      <div data-testid="passwordless-pii-status">PasswordlessPiiStatus</div>
    ),
  }),
);
vi.mock("@/shared/components/DemoMode/DemoModeIndicator", () => ({
  DemoModeIndicator: () => <div data-testid="demo-indicator" />,
}));
vi.mock("@/shared/components/DemoMode/DemoExportBlockedToast", () => ({
  DemoExportBlockedToast: () => <div data-testid="demo-toast" />,
}));
vi.mock("@/shared/components/Privacy/PrivacyOnboarding", () => ({
  PrivacyOnboarding: () => <div data-testid="privacy-onboarding" />,
}));
vi.mock("@/shared/components/ui/Tutorial", () => ({
  Tutorial: () => <div data-testid="tutorial" />,
}));
vi.mock("@/shared/hooks/useAppInit", () => ({ useAppInit: vi.fn() }));
vi.mock("@/shared/hooks/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));

vi.mock("@/shared/components/studio/StudioDashboardView", () => ({
  StudioDashboardView: () => null,
}));
vi.mock("@/shared/components/studio/StudioHistoryView", () => ({
  StudioHistoryView: () => null,
}));
vi.mock("@/shared/components/studio/StudioCustomerView", () => ({
  StudioCustomerView: () => null,
}));
vi.mock("@/shared/components/studio/StudioQuotesView", () => ({
  StudioQuotesView: () => null,
}));
vi.mock("@/shared/components/studio/StudioProductsView", () => ({
  StudioProductsView: () => null,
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

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: shellPtBR,
    i18n: { language: "pt-BR", changeLanguage: vi.fn() },
  }),
  initReactI18next: { type: "3rdParty", init: vi.fn() },
}));

import App from "@/platform/desktop/App";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  useLayoutStore.setState({ layoutMode: "classic" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("desktop App — Focus Mode chrome (StudioLayout)", () => {
  it("shows the Studio header, sidebar, dock and desktop update notice", () => {
    const { container } = render(<App />);

    expect(container.querySelector("header")).toBeInTheDocument();
    expect(container.querySelector("aside")).toBeInTheDocument();
    expect(screen.getByTitle("Modo Foco")).toBeInTheDocument();
    expect(screen.getByTestId("update-notification")).toBeInTheDocument();
  });

  it("takes the header, sidebar and dock away when Focus Mode is entered", () => {
    const { container } = render(<App />);

    fireEvent.click(screen.getByTitle("Modo Foco"));

    expect(container.querySelector("header")).toBeNull();
    expect(container.querySelector("aside")).toBeNull();
    expect(screen.queryByTitle("Modo Foco")).toBeNull();
  });

  it("keeps desktop update notice, indicators, privacy onboarding and tutorial visible in Focus Mode", () => {
    render(<App />);
    fireEvent.click(screen.getByTitle("Modo Foco"));

    expect(screen.getByTestId("update-notification")).toBeInTheDocument();
    expect(screen.getByTestId("demo-toast")).toBeInTheDocument();
    expect(screen.getByTestId("privacy-onboarding")).toBeInTheDocument();
    expect(screen.getByTestId("passwordless-pii-status")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial")).toBeInTheDocument();
  });

  it("brings the chrome back when Focus Mode ends", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByTitle("Modo Foco"));
    fireEvent.click(screen.getByRole("button", { name: /Sair do Modo Foco/ }));

    expect(container.querySelector("header")).toBeInTheDocument();
    expect(container.querySelector("aside")).toBeInTheDocument();
    expect(screen.getByTitle("Modo Foco")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Sair do Modo Foco/ }),
    ).toBeNull();
  });
});
