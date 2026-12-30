import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PreferenceProvider } from "@/shared/contexts/PreferenceProvider";
import { enUS } from "@/shared/test/ptBR";
import { StudioCommandPalette } from "./StudioCommandPalette";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => enUS(key, options),
    i18n: { language: "en-US", changeLanguage: vi.fn() },
  }),
}));

function renderPalette() {
  return render(
    <PreferenceProvider>
      <StudioCommandPalette
        isOpen
        onClose={vi.fn()}
        activeTab="calculator"
        onTabChange={vi.fn()}
        onOpenQuoteModal={vi.fn()}
        onOpenWhatsAppModal={vi.fn()}
        onOpenMiniDash={vi.fn()}
        onToggleFocusMode={vi.fn()}
        onOpenShortcuts={vi.fn()}
      />
    </PreferenceProvider>,
  );
}

describe("StudioCommandPalette in en-US", () => {
  it("shows no Portuguese titles", () => {
    renderPalette();

    // The language switch is written in the target language on purpose.
    const visible = screen
      .getAllByRole("option")
      .map((option) => option.textContent ?? "")
      .filter((text) => !text.startsWith("Mudar idioma"))
      .join("\n");

    expect(visible).toContain("Quotes & Proposals");
    expect(visible).not.toMatch(
      /[ãõáéíóúâêôç]|Calculadora|Oficina|Estoque|Canais|Clientes|Modo |Largura|Alternar|Abrir|Ver /,
    );
    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      "Navigation & Commands",
    );
  });

  it.each(["quotes", "orçamento"])("finds the quotes entry by %s", (query) => {
    renderPalette();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: query },
    });

    expect(
      screen.getByRole("option", { name: /Quotes & Proposals/ }),
    ).toBeInTheDocument();
  });
});
