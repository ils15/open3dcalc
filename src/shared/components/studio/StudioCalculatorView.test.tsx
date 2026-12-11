import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudioCalculatorView } from "./StudioCalculatorView";

describe("StudioCalculatorView", () => {
  it("renders FDM and Resin calculator views", () => {
    const onOpenQuoteModal = vi.fn();
    const onTechnologyChange = vi.fn();
    const onTabChange = vi.fn();

    const { rerender } = render(
      <StudioCalculatorView
        onOpenQuoteModal={onOpenQuoteModal}
        activeTechnology="fdm"
        onTechnologyChange={onTechnologyChange}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.getAllByText(/FDM|Filamento/i).length).toBeGreaterThan(0);

    rerender(
      <StudioCalculatorView
        onOpenQuoteModal={onOpenQuoteModal}
        activeTechnology="resin"
        onTechnologyChange={onTechnologyChange}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.getAllByText(/Resina|MSLA/i).length).toBeGreaterThan(0);
  });
});
