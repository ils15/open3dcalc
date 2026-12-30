import { fireEvent, render, screen } from "@testing-library/react";
import { shellPtBR } from "@/shared/test/ptBR";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Studio shell contract for the global top-bar region.
 *
 * The owner's reference is the My Workshop tab: a
 * breadcrumb + title, pill-shaped filters, aligned actions, and cards whose
 * colours come exclusively from semantic tokens so both themes render
 * correctly. These tests lock the BEHAVIOUR of that pattern on the Studio
 * shell — contextual mode pills, module navigation, global currency, quick
 * actions — and its theme-responsiveness contract: a rendered className may
 * not contain a raw palette step, raw ink, or arbitrary hex, because none of
 * those flip with the theme (same rule as tokenOnlyColors.test.ts, asserted
 * at component level so a regression is caught where it renders).
 *
 * Behaviour tests only — no snapshots.
 */

vi.mock("@/shared/config/betaChannel", () => ({ isBetaChannel: false }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: shellPtBR,
    i18n: { language: "pt-BR" },
  }),
}));

vi.mock("@/shared/hooks/useDemoMode", () => ({
  useIsDemoMode: () => false,
}));

vi.mock("@/shared/components/DemoMode/DemoModeButton", () => ({
  DemoModeButton: () => null,
}));

import { StudioHeader } from "./StudioHeader";
import { StudioSidebar } from "./StudioSidebar";
import { StudioSubHeader } from "./StudioSubHeader";
import { StudioCalculatorModeSelector } from "./StudioCalculatorModeSelector";
import { StudioCockpitDock } from "./StudioCockpitDock";
import { StudioSettingsView } from "./StudioSettingsView";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";

beforeEach(() => {
  localStorage.clear();
  useCalculatorStore.setState({ currency: "BRL" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function CurrencyValueProbe(): ReactElement {
  const { format } = useCurrency();
  return <output aria-label="Valor formatado">{format(1234.56)}</output>;
}

/** Palette/ink/hex literal — must not appear in any rendered className. */
const PALETTE_LITERAL =
  /\b(?:bg|text|border|ring|fill|stroke|from|via|to|divide|outline|decoration|accent|caret|shadow|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-?\d|-(?:white|black)\b|\[#[0-9a-f]{3,8}\]/i;

function expectThemeTokenOnly(container: HTMLElement): void {
  expect(container.innerHTML).toMatch(/var\(--/);
  expect(container.innerHTML).not.toMatch(PALETTE_LITERAL);
}

function renderSidebar(): {
  onTabChange: ReturnType<typeof vi.fn>;
  container: HTMLElement;
} {
  const onTabChange = vi.fn();
  const { container } = render(
    <StudioSidebar
      activeTab="calculator"
      onTabChange={onTabChange}
      collapsed={false}
      onToggleCollapse={vi.fn()}
    />,
  );
  return { onTabChange, container };
}

describe("StudioCalculatorModeSelector (slim calculator utility strip)", () => {
  it("exposes A/B baseline pinning, reset, and optional settings shortcut", () => {
    const onOpenSettings = vi.fn();
    render(
      <StudioCalculatorModeSelector
        mode="classic"
        onOpenSettings={onOpenSettings}
      />,
    );

    expect(
      screen.getByRole("button", { name: /Fixar Cenário Base/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Resetar/i }),
    ).toBeInTheDocument();

    const prefsBtn = screen.getByRole("button", { name: /Preferências/i });
    fireEvent.click(prefsBtn);
    expect(onOpenSettings).toHaveBeenCalledOnce();
  });

  it("renders the Orçamento action as outline, so WhatsApp stays the primary", () => {
    const onOpenQuoteModal = vi.fn();
    render(<StudioSubHeader onOpenQuoteModal={onOpenQuoteModal} />);

    const quote = screen.getByRole("button", { name: "Orçamento" });
    fireEvent.click(quote);
    expect(onOpenQuoteModal).toHaveBeenCalledOnce();
    expect(quote.className).toContain("border-[var(--color-border-hover)]");
    expect(quote.className).not.toContain("bg-[var(--color-accent-fill)]");
  });

  it("renders with semantic tokens only (no hardcoded dark)", () => {
    const { container } = render(
      <StudioSubHeader onOpenQuoteModal={vi.fn()} />,
    );
    expectThemeTokenOnly(container);
  });
});

describe("StudioSidebar shell (Frota breadcrumb-and-pill pattern)", () => {
  it("navigates modules on click and marks the active destination", () => {
    const { onTabChange } = renderSidebar();

    const catalog = screen.getByRole("button", { name: "nav.catalog" });
    fireEvent.click(catalog);
    expect(onTabChange).toHaveBeenCalledWith("catalog");

    const calculator = screen.getByRole("button", { name: "nav.calculator" });
    expect(calculator).toHaveAttribute("aria-current", "page");
  });

  it("renders with semantic tokens only (no hardcoded navy palette)", () => {
    const { container } = renderSidebar();
    expectThemeTokenOnly(container);
  });
});

describe("StudioSettingsView global currency control", () => {
  it("updates calculator formatting and persists a selected currency", () => {
    render(
      <>
        <StudioSettingsView />
        <CurrencyValueProbe />
      </>,
    );

    expect(screen.getByLabelText("Valor formatado")).toHaveTextContent("R$");

    fireEvent.change(screen.getByRole("combobox", { name: "Moeda base" }), {
      target: { value: "USD" },
    });

    expect(useCalculatorStore.getState().currency).toBe("USD");
    expect(screen.getByLabelText("Valor formatado")).toHaveTextContent("$");
    expect(
      JSON.parse(localStorage.getItem("open3dcalc_settings_v2") ?? "{}"),
    ).toMatchObject({ currency: "USD" });
  });
});

describe("StudioCockpitDock quick actions (Frota aligned-action pattern)", () => {
  it("navigates to a module from the quick actions popup", () => {
    const onTabChange = vi.fn();
    render(
      <StudioCockpitDock
        onOpenMiniDash={vi.fn()}
        onToggleFocusMode={vi.fn()}
        onOpenShortcuts={vi.fn()}
        onTabChange={onTabChange}
        onOpenNewQuote={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Ações Rápidas/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Adicionar Impressora" }),
    );
    expect(onTabChange).toHaveBeenCalledWith("catalog");
  });

  it("renders with semantic tokens only (no hardcoded dark)", () => {
    const { container } = render(
      <StudioCockpitDock
        onOpenMiniDash={vi.fn()}
        onToggleFocusMode={vi.fn()}
        onOpenShortcuts={vi.fn()}
        onTabChange={vi.fn()}
        onOpenNewQuote={vi.fn()}
      />,
    );
    expectThemeTokenOnly(container);
  });
});

describe("StudioHeader breadcrumb (Frota title pattern)", () => {
  it("shows the module title for the active tab", () => {
    render(
      <StudioHeader
        activeTab="catalog"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );

    expect(screen.getByText("workshop.title")).toBeInTheDocument();
  });

  it("leaves module navigation to the sidebar, with no duplicate home button", () => {
    render(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Ir para o Dashboard" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Calculadora 3D" }),
    ).toBeInTheDocument();
  });

  it("renders with semantic tokens only (no palette icons)", () => {
    const { container } = render(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );
    expectThemeTokenOnly(container);
  });
});
