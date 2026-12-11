import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudioPrinterView } from "./StudioPrinterView";

describe("StudioPrinterView", () => {
  it("renders fleet list, filters by tech/status/search, adds and selects a printer", () => {
    const onSelectPrinterForCalc = vi.fn();
    const onTabChange = vi.fn();

    render(
      <StudioPrinterView
        onSelectPrinterForCalc={onSelectPrinterForCalc}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.getByText("Frota de Impressoras 3D")).toBeInTheDocument();

    // Filter by technology
    fireEvent.click(screen.getByRole("button", { name: /FDM \(Filamento\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Resina \(MSLA\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Todas$/i }));

    // Filter by status
    fireEvent.click(screen.getByRole("button", { name: /^Disponível$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Imprimindo$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Manutenção$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Todos os status$/i }));

    // Search
    const searchInput = screen.getByPlaceholderText(/Buscar modelo ou marca/i);
    fireEvent.change(searchInput, { target: { value: "zzzz-no-match" } });
    fireEvent.change(searchInput, { target: { value: "" } });

    // Add printer
    fireEvent.click(
      screen.getByRole("button", { name: /Cadastrar Impressora/i }),
    );
    expect(screen.getByText("Nova Impressora 3D")).toBeInTheDocument();

    // Select printer for calculation
    const useButtons = screen.getAllByRole("button", {
      name: /Vincular ao Cálculo/i,
    });
    if (useButtons.length > 0) {
      fireEvent.click(useButtons[0]);
      expect(onSelectPrinterForCalc).toHaveBeenCalled();
      expect(onTabChange).toHaveBeenCalledWith("calculator");
    }
  });
});
