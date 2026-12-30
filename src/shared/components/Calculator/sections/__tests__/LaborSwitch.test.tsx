import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { LaborSection } from "../LaborSection";
import { HardwareSection } from "../HardwareSection";

const t = (key: string) => key;
const handleInput = (value: string, set: (v: number) => void) =>
  set(Number(value));

function Labor() {
  const store = useCalculatorStore();
  return (
    <LaborSection
      renderSectionHeader={() => null}
      t={t}
      currencySymbol="R$"
      handleInput={handleInput}
      isFDM={store.activeTab === "fdm"}
      store={store}
    />
  );
}

const results = () => useCalculatorStore.getState().results!;

describe("cost switches that used to be unreachable", () => {
  beforeEach(() =>
    act(() => {
      useCalculatorStore.getState().setActiveTab("fdm");
      useCalculatorStore.getState().resetCalculator();
    }),
  );

  it.each(["fdm", "resin"] as const)(
    "lets the user add labor to the %s price",
    (tab) => {
      act(() => useCalculatorStore.getState().setActiveTab(tab));
      render(<Labor />);
      const rate = screen.getByLabelText("calc.hourlyRate");
      expect(rate).toBeDisabled();
      const before = results();
      expect(before.laborCost).toBe(0);

      fireEvent.click(screen.getByRole("switch", { name: "calc.laborInclude" }));
      expect(rate).toBeEnabled();
      fireEvent.change(rate, { target: { value: "60" } });

      const labor =
        useCalculatorStore.getState()[tab === "fdm" ? "fdmLabor" : "resinLabor"];
      const minutes = labor.setupTimeMinutes + labor.postProcessingTimeMinutes;
      expect(results().laborCost).toBeCloseTo(minutes, 5);
      expect(results().sellPrice).toBeGreaterThan(before.sellPrice);
    },
  );

  it("lets the user add finishing supplies to the price", () => {
    render(<HardwareSection />);
    const before = results().totalCost;
    fireEvent.click(
      screen.getByRole("switch", { name: /finishingInclude|acabamento no preço/ }),
    );
    fireEvent.change(screen.getByLabelText(/finishingSupplies|Insumos Acabamento/), {
      target: { value: "10" },
    });
    expect(results().totalCost).toBeGreaterThanOrEqual(before + 10);
  });
});
