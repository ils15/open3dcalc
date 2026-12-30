import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

import { StudioQuotesView } from "./StudioQuotesView";
import { StudioCustomerView } from "./StudioCustomerView";
import { StudioProductsView } from "./StudioProductsView";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useProductInventory } from "@/shared/stores/productInventory";
import { resetManifestForTests } from "@/shared/lib/manifestGate";
import { resetLocalPiiPersistenceForTests } from "@/shared/lib/localPiiPersistence";
import i18n from "@/shared/i18n/i18n";

beforeAll(async () => {
  await i18n.changeLanguage("pt-BR");
});

beforeEach(() => {
  window.localStorage.clear();
  resetManifestForTests(undefined);
  resetLocalPiiPersistenceForTests();
  useQuoteStore.setState({ quotes: [], nextNumber: 1 });
  useCustomerStore.setState({ customers: [], searchQuery: "" });
  useProductInventory.setState({ products: [] });
});

afterEach(() => {
  cleanup();
  resetLocalPiiPersistenceForTests();
  window.localStorage.clear();
});

async function openNewQuote() {
  const user = userEvent.setup();
  render(<StudioQuotesView />);
  await user.click(screen.getByRole("button", { name: "Novo Orçamento" }));
  return user;
}

describe("Studio dialogs close on Escape", () => {
  it("closes the new quote dialog", async () => {
    const user = await openNewQuote();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the customer dialog", async () => {
    const user = userEvent.setup();
    render(
      <StudioCustomerView onTabChange={vi.fn()} onOpenQuoteModal={vi.fn()} />,
    );
    await user.click(screen.getByRole("button", { name: "Cadastrar Cliente" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the product dialog", async () => {
    const user = userEvent.setup();
    render(<StudioProductsView />);
    await user.click(screen.getByRole("button", { name: "Novo Produto" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("Studio new quote starting item", () => {
  it("starts with a single empty item", async () => {
    await openNewQuote();
    const names = screen.getAllByPlaceholderText("Nome da peça 3D...");
    expect(names).toHaveLength(1);
    expect(names[0]).toHaveValue("");
    expect(screen.getByDisplayValue("1")).toBeInTheDocument();
    // unit price and global discount are both zero
    expect(screen.getAllByDisplayValue("0")).toHaveLength(2);
  });

  it.each(["", "   "])(
    "refuses to save an item named %j and says why",
    async (name) => {
      const user = await openNewQuote();
      if (name) {
        await user.type(
          screen.getByPlaceholderText("Nome da peça 3D..."),
          name,
        );
      }
      await user.click(screen.getByRole("button", { name: "Criar Orçamento" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Dê um nome a cada item antes de salvar o orçamento.",
      );
      expect(useQuoteStore.getState().quotes).toHaveLength(0);
    },
  );
});
