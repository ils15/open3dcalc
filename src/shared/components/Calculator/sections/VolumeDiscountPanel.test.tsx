import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import i18n from "@/shared/i18n/i18n";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { SalesSection } from "./SalesSection";

beforeAll(async () => {
  await i18n.changeLanguage("pt-BR");
});
beforeEach(() => {
  useCalculatorStore.setState(useCalculatorStore.getInitialState(), true);
});

const name = "Dar desconto por quantidade no preço";

describe("quantity discount in the sales section", () => {
  it("shows up only when there is more than one part", () => {
    const { unmount } = render(<SalesSection />);
    expect(screen.queryByRole("switch", { name })).toBeNull();
    unmount();
    useCalculatorStore.getState().setQuantity(10);
    render(<SalesSection />);
    expect(screen.getByRole("switch", { name })).not.toBeChecked();
  });

  it("applies the tier the owner edits to the price", () => {
    useCalculatorStore.getState().setQuantity(10);
    render(<SalesSection />);
    fireEvent.click(screen.getByRole("switch", { name }));
    const before = useCalculatorStore.getState().results!.sellPrice;
    fireEvent.change(screen.getAllByLabelText(/^Desconto/)[1], {
      target: { value: "20" },
    });
    expect(useCalculatorStore.getState().results!.sellPrice).toBeCloseTo(
      (before / 0.9) * 0.8,
      2,
    );
    expect(
      screen.getByText("Com 10 peças: 20% de desconto no preço"),
    ).toBeInTheDocument();
  });
});
