import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ptBR } from "@/shared/test/ptBR";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: ptBR,
    i18n: { language: "pt-BR" },
  }),
}));

vi.mock("@/shared/components/Results/ResultsPanel", () => ({
  ResultsPanel: () => <div data-testid="mock-results-panel" />,
}));

import { FarmSurface } from "../FarmSurface";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";

beforeEach(() => {
  localStorage.clear();
  useCatalogStore.setState({
    printers: [
      {
        id: "farm-p1",
        name: "Bambu Lab A1",
        brand: "Bambu Lab",
        power: 150,
        value: 2500,
        usefulLife: 4000,
        maintenancePerHour: 1.5,
        technology: "fdm",
      },
      {
        id: "farm-p2",
        name: "Bambu Lab P1S",
        brand: "Bambu Lab",
        power: 180,
        value: 4500,
        usefulLife: 5000,
        maintenancePerHour: 2.0,
        technology: "fdm",
      },
    ],
  });
  useCalculatorStore.getState().setQuantity(1);
});

describe("FarmSurface (Phase 7e)", () => {
  it("renders fleet KPIs, batch simulator, and updates lead time when shift or maintenance changes", async () => {
    const user = userEvent.setup();
    render(<FarmSurface />);

    expect(screen.getByTestId("farm-surface")).toBeInTheDocument();
    expect(screen.getByTestId("farm-printer-farm-p1")).toBeInTheDocument();
    expect(screen.getByTestId("farm-printer-farm-p2")).toBeInTheDocument();
    expect(screen.getByTestId("farm-lead-time")).toHaveTextContent(
      "1 dia útil",
    );

    // Change shift to 24h and verify button state
    const shift24 = screen.getByRole("button", { name: "24h" });
    await user.click(shift24);
    expect(shift24).toHaveAttribute("aria-pressed", "true");

    // Put both printers in maintenance -> lead time becomes "—"
    const status1 = screen.getByLabelText("Status de Bambu Lab A1");
    const status2 = screen.getByLabelText("Status de Bambu Lab P1S");
    await user.selectOptions(status1, "maintenance");
    await user.selectOptions(status2, "maintenance");

    expect(screen.getByTestId("farm-lead-time")).toHaveTextContent("—");
  });

  it("applies simulated batch quantity to calculatorStore", async () => {
    const user = userEvent.setup();
    render(<FarmSurface />);

    const qtyInput = screen.getByLabelText("Unidades no Lote");
    await user.tripleClick(qtyInput);
    await user.keyboard("12");

    await user.click(
      screen.getByRole("button", { name: /Aplicar 12 un\. na Calculadora/i }),
    );
    expect(useCalculatorStore.getState().quantity).toBe(12);
  });
});
