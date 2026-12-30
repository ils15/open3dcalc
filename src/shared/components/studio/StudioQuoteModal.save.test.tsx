import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("canvas-confetti", () => ({ default: () => {} }));

import i18n from "@/shared/i18n/i18n";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { StudioQuoteModal } from "./StudioQuoteModal";

beforeAll(async () => {
  await i18n.changeLanguage("pt-BR");
});
beforeEach(() => useQuoteStore.setState({ quotes: [] }));

describe("StudioQuoteModal save to the list", () => {
  it("keeps the proposal as a draft quote, once", () => {
    render(
      <StudioQuoteModal
        isOpen
        onClose={() => {}}
        projectName="Vaso"
        material="PLA"
        sellPrice={61.05}
      />,
    );
    const save = screen.getByRole("button", { name: "Salvar na lista" });
    fireEvent.click(save);
    expect(screen.getByText("Salvo em Orçamentos!")).toBeInTheDocument();
    // The sample name in the preview is not a customer.
    expect(useQuoteStore.getState().quotes[0].customerSnapshot).toBeUndefined();
    fireEvent.change(screen.getByPlaceholderText("Ex: João da Silva"), {
      target: { value: "Ana" },
    });
    fireEvent.click(save);

    const { quotes } = useQuoteStore.getState();
    expect(quotes).toHaveLength(1);
    expect(quotes[0]).toMatchObject({
      title: "Vaso",
      status: "draft",
      total: 61.05,
      customerSnapshot: { name: "Ana" },
    });
    expect(quotes[0].validUntil).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
