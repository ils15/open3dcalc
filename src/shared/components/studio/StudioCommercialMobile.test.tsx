import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  beforeAll,
} from "vitest";
import { DollarSign } from "lucide-react";

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));
vi.mock("@/shared/lib/demoExportGuard", () => ({ guardExport: () => false }));

import { StudioKpiStrip } from "./StudioKpiStrip";
import { StudioSplitInspector } from "./StudioSplitInspector";
import { StudioQuotesView } from "./StudioQuotesView";
import { StudioProductsView } from "./StudioProductsView";
import { StudioHistoryView } from "./StudioHistoryView";
import { StudioWhatsAppModal } from "./StudioWhatsAppModal";
import { StudioQuoteModal } from "./StudioQuoteModal";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { useProductInventory } from "@/shared/stores/productInventory";
import { useWorkshopProfileStore } from "@/shared/stores/workshopProfileStore";
import i18n from "@/shared/i18n/i18n";

beforeAll(async () => {
  await i18n.changeLanguage("pt-BR");
});

const originalMatchMedia = window.matchMedia;

function mockViewportWidth(isDesktop: boolean): void {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(min-width: 768px)" ? isDesktop : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe("Studio commercial mobile P0/P1 optimizations", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockViewportWidth(false);
    useQuoteStore.setState({
      quotes: [],
      nextNumber: 1,
      searchQuery: "",
      statusFilter: "all",
    });
    useCustomerStore.setState({ customers: [], searchQuery: "" });
    useHistoryStore.setState({ entries: [] });
    useProductInventory.setState({ products: [] });
    useWorkshopProfileStore.getState().resetAll();
  });

  afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it("StudioKpiStrip clamps labels to one line on phones, two from sm, instead of truncate", () => {
    render(
      <StudioKpiStrip
        items={[
          {
            id: "quotes",
            label: "TOTAL DE ORÇAMENTOS",
            value: 12,
            icon: <DollarSign className="w-4 h-4" />,
          },
        ]}
      />,
    );

    const title = screen.getByText("TOTAL DE ORÇAMENTOS");
    expect(title).toHaveClass(
      "leading-tight",
      "line-clamp-1",
      "sm:line-clamp-2",
    );
    // The icon gives its width to the label below sm.
    expect(title.nextElementSibling).toHaveClass("hidden", "sm:block");
    expect(title).not.toHaveClass("truncate");
  });

  it("StudioSplitInspector renders bottom-sheet overlay with backdrop and closes on backdrop, close button, and Escape", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <StudioSplitInspector
        isOpen
        onClose={onClose}
        title="Ana Paula Souza"
        inspectorContent={<div>Detalhes do cliente</div>}
      >
        <div>Lista</div>
      </StudioSplitInspector>,
    );

    const aside = screen.getByTestId("studio-split-inspector");
    expect(aside).toHaveClass(
      "fixed",
      "inset-x-0",
      "bottom-0",
      "top-14",
      "rounded-t-2xl",
    );

    fireEvent.click(screen.getByTestId("studio-split-inspector-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Fechar painel de detalhes" }),
    );
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);

    // Does not close when an aria-modal dialog is open on top
    rerender(
      <>
        <StudioSplitInspector
          isOpen
          onClose={onClose}
          title="Ana Paula Souza"
          inspectorContent={<div>Detalhes do cliente</div>}
        >
          <div>Lista</div>
        </StudioSplitInspector>
        <div role="dialog" aria-modal="true" />
      </>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("StudioQuotesView wraps status filter pills and renders mobile cards below md vs table on md+", () => {
    useQuoteStore.getState().addQuote({
      title: "Suporte Articulado",
      status: "draft",
      validUntil: "2026-12-31",
      paymentTerms: "PIX",
      deliveryEstimate: "3 dias",
      items: [
        {
          historyEntryId: "h1",
          name: "Suporte",
          quantity: 1,
          unitPrice: 50,
          discountPercent: 0,
        },
      ],
      globalDiscountPercent: 0,
    });

    const { unmount } = render(<StudioQuotesView />);
    const todosBtn = screen.getByRole("button", { name: /Todos/i });
    expect(todosBtn.parentElement).toHaveClass("flex-wrap");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("Suporte Articulado")).toBeInTheDocument();
    unmount();

    mockViewportWidth(true);
    render(<StudioQuotesView />);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("StudioProductsView renders mobile cards below md and table on md+", () => {
    useProductInventory.getState().addProduct({
      name: "Vaso Geométrico",
      weightGrams: 85,
      filamentType: "PLA",
      costPrice: 12,
      salePrice: 36,
    });

    const { unmount } = render(<StudioProductsView />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("Vaso Geométrico")).toBeInTheDocument();
    unmount();

    mockViewportWidth(true);
    render(<StudioProductsView />);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("StudioWhatsAppModal provides concise mobile template labels with flex-wrap", () => {
    render(<StudioWhatsAppModal isOpen onClose={vi.fn()} />);

    const quickMobile = screen.getByText("Rápida");
    const fullMobile = screen.getByText("Completa");
    expect(quickMobile).toHaveClass("sm:hidden");
    expect(fullMobile).toHaveClass("sm:hidden");
    expect(screen.getByText("Orçamento Comercial Completo")).toHaveClass(
      "hidden",
      "sm:inline",
    );
    const tabButton = quickMobile.closest("button");
    expect(tabButton?.parentElement).toHaveClass("flex-wrap");
  });

  it("StudioQuoteModal renders [Editar | Prévia] switcher tabs below lg with pinned action buttons", () => {
    render(<StudioQuoteModal isOpen onClose={vi.fn()} />);

    const editTab = screen.getByRole("tab", { name: "Editar" });
    const previewTab = screen.getByRole("tab", { name: "Prévia" });
    expect(editTab).toHaveAttribute("aria-selected", "true");
    expect(previewTab).toHaveAttribute("aria-selected", "false");

    fireEvent.click(previewTab);
    expect(editTab).toHaveAttribute("aria-selected", "false");
    expect(previewTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("button", { name: "Enviar no WhatsApp" }),
    ).toBeInTheDocument();
  });

  it("StudioHistoryView renders KPI strip and opens SplitInspector bottom-sheet when entry is selected", () => {
    useHistoryStore.setState({
      entries: [
        {
          id: "hist-1",
          timestamp: Date.now(),
          name: "Engrenagem Helical",
          summary: "PLA • 40g",
          type: "fdm",
          totalCost: 15,
          sellPrice: 45,
          profit: 30,
          result: {
            materialCost: 8,
            energyCost: 1,
            machineCost: 2,
            hardwareCost: 0,
            consumablesCost: 0,
            laborCost: 4,
            softwareCost: 0,
            failureCost: 0,
            extrasCost: 0,
            postProcessingCost: 0,
            subtotal: 15,
            totalCost: 15,
            sellPrice: 45,
            profit: 30,
            marketplaceFee: 0,
            taxAmount: 0,
            costPerGram: 0.375,
            costPerUnit: 15,
            unitWeight: 40,
            estimatedPrintTime: 2,
            targetMarginPercent: 200,
            breakEvenPrice: 15,
            actualMargin: 200,
            carbonFootprintGrams: 50,
          },
          snapshot: null,
        },
      ],
    });

    render(
      <StudioHistoryView onTabChange={vi.fn()} onOpenQuoteModal={vi.fn()} />,
    );

    expect(screen.getByText("LUCRO LÍQUIDO ACUMULADO")).toHaveClass(
      "leading-tight",
      "line-clamp-1",
      "sm:line-clamp-2",
    );
    fireEvent.click(screen.getByText("Engrenagem Helical"));
    expect(screen.getByTestId("studio-split-inspector")).toHaveClass(
      "fixed",
      "inset-x-0",
      "bottom-0",
      "top-14",
      "rounded-t-2xl",
    );
  });
});
