import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/shared/i18n/i18n";
import { PreferenceProvider } from "@/shared/contexts/PreferenceProvider";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import {
  DEFAULT_COMPACT_VIEW,
  DEFAULT_SIDEBAR_MODE,
  DEFAULT_WORKSPACE_WIDTH,
  useLayoutStore,
} from "@/shared/stores/layoutStore";
import { StudioHeader } from "./StudioHeader";
import { StudioMobileNav } from "./StudioMobileNav";
import { StudioSettingsView } from "./StudioSettingsView";
import { StudioSidebar } from "./StudioSidebar";
import { APP_VERSION } from "@/shared/version";
import { useUpdaterStore } from "@/platform/desktop/components/UpdateNotification/UpdaterStore";

describe("StudioSettingsView", () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage("pt-BR");
    useLayoutStore.setState({
      layoutMode: "classic",
      sidebarMode: DEFAULT_SIDEBAR_MODE,
      compactView: DEFAULT_COMPACT_VIEW,
      workspaceWidth: DEFAULT_WORKSPACE_WIDTH,
    });
    useCalculatorStore.setState({
      currency: "BRL",
      lastAppliedPresetId: null,
    });
    useDemoModeStore.setState({ isActive: false, snapshot: null });
  });

  afterEach(() => {
    useDemoModeStore.setState({ isActive: false, snapshot: null });
  });

  it("switches calculator layout, results layout, default compact view, and applies quick presets", () => {
    const onTabChange = vi.fn();
    render(
      <PreferenceProvider>
        <StudioSettingsView onTabChange={onTabChange} />
      </PreferenceProvider>,
    );

    const calcGroup = screen.getByRole("group", {
      name: /Layout da Calculadora/i,
    });
    fireEvent.click(within(calcGroup).getByRole("button", { name: "Bento" }));
    expect(useLayoutStore.getState().layoutMode).toBe("bento");

    const resultsGroup = screen.getByRole("group", {
      name: i18n.t("results.sidebar.modeLabel"),
    });
    fireEvent.click(within(resultsGroup).getByRole("button", { name: "Abas" }));
    expect(useLayoutStore.getState().sidebarMode).toBe("tabs");

    const viewGroup = screen.getByRole("group", {
      name: i18n.t("results.sidebar.viewLabel"),
    });
    fireEvent.click(within(viewGroup).getByRole("button", { name: "Barras" }));
    expect(useLayoutStore.getState().compactView).toBe("bars");

    const presetsGroup = screen.getByRole("group", {
      name: /Perfis rápidos/i,
    });
    fireEvent.click(
      within(presetsGroup).getByRole("button", { name: /PETG Funcional/i }),
    );
    expect(useCalculatorStore.getState().lastAppliedPresetId).toBe(
      "petg_functional",
    );

    fireEvent.click(screen.getByRole("button", { name: /Abrir Calculadora/i }));
    expect(onTabChange).toHaveBeenCalledWith("calculator");
  });

  it("updates theme, language, base currency, and workspace width", async () => {
    render(
      <PreferenceProvider>
        <StudioSettingsView onTabChange={vi.fn()} />
      </PreferenceProvider>,
    );

    const widthGroup = screen.getByRole("group", {
      name: /Largura da área de trabalho/i,
    });
    expect(widthGroup.parentElement).toHaveClass("hidden", "md:block");
    fireEvent.click(within(widthGroup).getByRole("button", { name: "Amplo" }));
    expect(useLayoutStore.getState().workspaceWidth).toBe("wide");

    fireEvent.change(screen.getByRole("combobox", { name: "Moeda base" }), {
      target: { value: "EUR" },
    });
    expect(useCalculatorStore.getState().currency).toBe("EUR");

    const langGroup = screen.getByRole("group", {
      name: /Idioma|Mudar idioma/i,
    });
    fireEvent.click(within(langGroup).getByRole("button", { name: "EN-US" }));
    expect(i18n.language).toBe("en-US");
  });

  it("renders local-first disclosure, backup action, demo toggle, and privacy link", () => {
    const onTabChange = vi.fn();
    render(
      <PreferenceProvider>
        <StudioSettingsView onTabChange={onTabChange} />
      </PreferenceProvider>,
    );

    expect(screen.getByText("Local-First")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: i18n.t("sync.title") }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: i18n.t("demo.button.ariaLabel") }),
    ).toBeInTheDocument();

    const privacyBtn = screen.getByRole("button", {
      name: /Abrir Política de Privacidade/i,
    });
    expect(privacyBtn).toHaveClass("min-h-11");
    fireEvent.click(privacyBtn);
    expect(onTabChange).toHaveBeenCalledWith("privacy");
  });

  it("uses semantic tokens only (no raw hex or palette utility classes)", () => {
    const { container } = render(
      <PreferenceProvider>
        <StudioSettingsView />
      </PreferenceProvider>,
    );
    expect(container.innerHTML).toMatch(/var\(--color-/);
    expect(container.innerHTML).not.toMatch(
      /\b(?:bg|text|border)-(?:slate|gray|zinc|neutral|blue|indigo|purple|green|red|yellow|amber)-\d{2,3}\b|\[#[0-9a-f]{3,8}\]/i,
    );
  });
});

describe("Mobile navigation drawer & its pill nav trigger", () => {
  it('opens the mobile drawer from "Mais" and closes on selection or Escape', () => {
    const onCloseMobile = vi.fn();
    const onTabChange = vi.fn();

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <StudioHeader
            activeTab="calculator"
            onTabChange={onTabChange}
            activeTechnology="fdm"
            onOpenQuoteModal={vi.fn()}
          />
          <StudioSidebar
            activeTab="calculator"
            onTabChange={onTabChange}
            collapsed={false}
            onToggleCollapse={vi.fn()}
            mobileOpen={open}
            onCloseMobile={() => {
              onCloseMobile();
              setOpen(false);
            }}
          />
          <StudioMobileNav
            activeTab="calculator"
            onTabChange={onTabChange}
            onOpenMenu={() => setOpen(true)}
            menuOpen={open}
          />
        </>
      );
    }
    render(<Harness />);

    // The header no longer carries a hamburger.
    expect(
      screen.queryByRole("button", { name: /Abrir menu de navegação/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const more = screen.getByRole("button", {
      name: i18n.t("studio.mobileMore"),
    });
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");

    const drawer = screen.getByRole("dialog");
    fireEvent.click(
      within(drawer).getByRole("button", { name: i18n.t("nav.settings") }),
    );
    expect(onTabChange).toHaveBeenCalledWith("settings");
    expect(onCloseMobile).toHaveBeenCalledTimes(1);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(more);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCloseMobile).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("StudioSettingsView Desktop & Atualizações section", () => {
  const originalElectronAPI = window.electronAPI;

  afterEach(() => {
    window.electronAPI = originalElectronAPI;
    useUpdaterStore.setState({
      status: "idle",
      version: null,
      progress: 0,
      errorMessage: null,
    });
    vi.restoreAllMocks();
  });

  it("does not render Desktop & Atualizações when window.electronAPI.updater is absent", () => {
    window.electronAPI = undefined;
    render(
      <PreferenceProvider>
        <StudioSettingsView onTabChange={vi.fn()} />
      </PreferenceProvider>,
    );
    expect(
      screen.queryByRole("heading", { name: /Desktop & Atualizações/i }),
    ).not.toBeInTheDocument();
  });

  it("renders version, check button, and mode selector when updater is present", async () => {
    const checkSpy = vi.fn().mockResolvedValue(undefined);
    const setModeSpy = vi.fn().mockResolvedValue(undefined);
    const getModeSpy = vi.fn().mockResolvedValue("notify");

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
        getMode: getModeSpy,
        setMode: setModeSpy,
      },
    } as unknown as Window["electronAPI"];

    useUpdaterStore.setState({
      status: "idle",
      version: null,
      progress: 0,
      checkForUpdates: checkSpy,
    });

    render(
      <PreferenceProvider>
        <StudioSettingsView onTabChange={vi.fn()} />
      </PreferenceProvider>,
    );

    expect(
      screen.getByRole("heading", { name: /Desktop & Atualizações/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(`v${APP_VERSION}`)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Verificar Atualizações/i }),
    );
    expect(checkSpy).toHaveBeenCalledTimes(1);

    const modeGroup = screen.getByRole("group", {
      name: /Modo de atualização/i,
    });
    await waitFor(() => {
      expect(
        within(modeGroup).getByRole("button", { name: /Apenas notificar/i }),
      ).toHaveAttribute("aria-pressed", "true");
    });

    fireEvent.click(within(modeGroup).getByRole("button", { name: /Manual/i }));
    expect(setModeSpy).toHaveBeenCalledWith("manual");

    const downloadSpy = vi.fn().mockResolvedValue(undefined);
    const installSpy = vi.fn().mockResolvedValue(undefined);
    act(() => {
      useUpdaterStore.setState({
        status: "available",
        version: "2.2.0",
        startDownload: downloadSpy,
      });
    });
    fireEvent.click(screen.getByRole("button", { name: /Baixar/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(1);

    act(() => {
      useUpdaterStore.setState({
        status: "downloaded",
        version: "2.2.0",
        installUpdate: installSpy,
      });
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Reiniciar e Instalar/i }),
    );
    expect(installSpy).toHaveBeenCalledTimes(1);

    act(() => {
      useUpdaterStore.setState({
        status: "error",
        errorMessage: "Update error",
      });
    });
    expect(screen.getByText(/Update error/i)).toBeInTheDocument();
  });
});
