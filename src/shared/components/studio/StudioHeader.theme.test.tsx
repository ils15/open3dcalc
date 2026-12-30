import { act, fireEvent, render, screen } from "@testing-library/react";
import { shellPtBR } from "@/shared/test/ptBR";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useUpdaterStore } from "@/platform/desktop/components/UpdateNotification/UpdaterStore";
import { StudioHeader } from "./StudioHeader";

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

describe("StudioHeader theme surfaces", () => {
  it("keeps the WhatsApp proposal accessible and labels it above mobile", () => {
    render(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );

    const proposalButton = screen.getByRole("button", {
      name: "Proposta WhatsApp",
    });
    expect(proposalButton.className).toContain("min-h-11");
    expect(proposalButton.querySelector("span")?.className).toContain(
      "hidden sm:inline",
    );
  });

  it.each(["catalog", "marketplace"] as const)(
    "uses semantic surface and text tokens on the %s route",
    (activeTab) => {
      const { container } = render(
        <StudioHeader
          activeTab={activeTab}
          onTabChange={vi.fn()}
          activeTechnology="fdm"
          onOpenQuoteModal={vi.fn()}
        />,
      );

      expect(container.querySelector("header")).toHaveClass(
        "bg-surface-chrome",
        "border-[var(--color-border)]",
        "text-[var(--color-text-primary)]",
      );
    },
  );
});

describe("StudioHeader desktop updater pill", () => {
  const originalElectronAPI = window.electronAPI;

  afterEach(() => {
    window.electronAPI = originalElectronAPI;
    useUpdaterStore.setState({
      status: "idle",
      version: null,
      progress: 0,
    });
    vi.restoreAllMocks();
  });

  it("renders nothing for updates when window.electronAPI.updater is absent (Web)", () => {
    window.electronAPI = undefined;
    render(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", {
        name: /Atualizações|Verificar Atualizações|pronta|Baixando/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("hides idle update pill in header and only shows actionable update states on Desktop", () => {
    const installSpy = vi.fn().mockResolvedValue(undefined);
    const downloadSpy = vi.fn().mockResolvedValue(undefined);
    window.electronAPI = {
      updater: {
        check: vi.fn().mockResolvedValue({ available: false }),
        download: vi.fn(),
        install: vi.fn(),
        skip: vi.fn(),
        getStatus: vi.fn(),
        onProgress: vi.fn(() => () => {}),
        onAvailable: vi.fn(() => () => {}),
        onDownloaded: vi.fn(() => () => {}),
        onError: vi.fn(() => () => {}),
        onNotAvailable: vi.fn(() => () => {}),
        onChecking: vi.fn(() => () => {}),
      },
    } as unknown as Window["electronAPI"];

    useUpdaterStore.setState({
      status: "idle",
      version: null,
      progress: 0,
      startDownload: downloadSpy,
      installUpdate: installSpy,
    });

    const { rerender } = render(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Verificar Atualizações/i }),
    ).not.toBeInTheDocument();

    act(() => {
      useUpdaterStore.setState({ status: "downloading", progress: 42 });
    });
    rerender(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );
    expect(screen.getByText("Baixando 42%")).toBeInTheDocument();

    act(() => {
      useUpdaterStore.setState({ status: "downloaded", version: "2.2.0" });
    });
    rerender(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );
    const readyBtn = screen.getByRole("button", { name: /v2\.2\.0 pronta/i });
    fireEvent.click(readyBtn);
    expect(installSpy).toHaveBeenCalledTimes(1);

    act(() => {
      useUpdaterStore.setState({
        status: "available",
        version: "2.2.0",
        startDownload: downloadSpy,
      });
    });
    rerender(
      <StudioHeader
        activeTab="calculator"
        onTabChange={vi.fn()}
        activeTechnology="fdm"
        onOpenQuoteModal={vi.fn()}
      />,
    );
    const availBtn = screen.getByRole("button", { name: /Baixar v2\.2\.0/i });
    fireEvent.click(availBtn);
    expect(downloadSpy).toHaveBeenCalledTimes(1);
  });
});
