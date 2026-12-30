import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BarChart3,
  Check,
  Columns3,
  Download,
  Factory,
  Globe,
  Layers,
  LayoutGrid,
  ListChecks,
  ListOrdered,
  Monitor,
  Moon,
  MoveHorizontal,
  PanelBottom,
  Palette,
  RefreshCw,
  Rows3,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Zap,
} from "lucide-react";
import { Tab } from "@/shared/components/AppShell/tabs";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { DemoModeButton } from "@/shared/components/DemoMode/DemoModeButton";
import { DataSyncButton } from "@/shared/components/ui/DataSyncButton";
import { useWorkspaceContainerClass } from "./workspaceWidth";
import {
  useCurrencyPreference,
  useSetCurrency,
} from "@/shared/contexts/CurrencyContext";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useIsDemoMode } from "@/shared/hooks/useDemoMode";
import {
  CALCULATOR_PRESETS,
  type CalculatorPresetId,
} from "@/shared/lib/calculatorPresets";
import type { CurrencySetting } from "@/shared/lib/currency";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import {
  useLayoutStore,
  type CompactView,
  type LayoutMode,
  type SidebarMode,
  type WorkspaceWidth,
} from "@/shared/stores/layoutStore";
import { useWizardStore } from "@/shared/stores/wizardStore";
import { APP_VERSION } from "@/shared/version";
import {
  useUpdaterStore,
  type UpdaterStore,
} from "@/platform/desktop/components/UpdateNotification/UpdaterStore";
import { useSafeStudioTheme } from "./useSafeStudioTheme";

type AutoUpdateMode = "auto" | "notify" | "manual";

type UpdaterStoreWithMode = UpdaterStore & {
  autoUpdateMode?: AutoUpdateMode;
  loadMode?: () => Promise<void>;
  setMode?: (mode: AutoUpdateMode) => Promise<void>;
};

type ElectronUpdaterApiWithMode = ElectronUpdaterApi & {
  getMode?: () => Promise<AutoUpdateMode>;
  setMode?: (mode: AutoUpdateMode) => Promise<void>;
};

interface StudioSettingsViewProps {
  onTabChange?: (tab: Tab) => void;
}

/**
 * Unified Preferences & Settings surface.
 * Houses calculator presentation, quick presets, theme/language/currency/width,
 * demo mode, backup sync, and the discrete local-first privacy notice.
 */
export const StudioSettingsView: React.FC<StudioSettingsViewProps> = ({
  onTabChange,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));
  const { theme, toggleTheme } = useSafeStudioTheme();
  const isDark = theme === "dark";

  const layoutMode = useLayoutStore((s) => s.layoutMode);
  const setLayoutMode = useLayoutStore((s) => s.setLayoutMode);
  const sidebarMode = useLayoutStore((s) => s.sidebarMode);
  const setSidebarMode = useLayoutStore((s) => s.setSidebarMode);
  const compactView = useLayoutStore((s) => s.compactView ?? "chart");
  const setCompactView = useLayoutStore((s) => s.setCompactView);
  const workspaceWidth = useLayoutStore((s) => s.workspaceWidth ?? "standard");
  const setWorkspaceWidth = useLayoutStore((s) => s.setWorkspaceWidth);

  const lastAppliedPresetId = useCalculatorStore((s) => s.lastAppliedPresetId);
  const applyCalculatorPreset = useCalculatorStore(
    (s) => s.applyCalculatorPreset,
  );

  const { currencySetting } = useCurrencyPreference();
  const { currency: resolvedCurrency } = useCurrency();
  const setCurrency = useSetCurrency();

  const isDemoMode = useIsDemoMode();
  const [appliedBannerId, setAppliedBannerId] =
    useState<CalculatorPresetId | null>(null);

  const hasDesktopUpdater =
    typeof window !== "undefined" && Boolean(window.electronAPI?.updater);
  const updaterStatus = useUpdaterStore((s) => s.status);
  const updaterVersion = useUpdaterStore((s) => s.version);
  const updaterProgress = useUpdaterStore((s) => s.progress);
  const updaterError = useUpdaterStore((s) => s.errorMessage);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const startDownload = useUpdaterStore((s) => s.startDownload);
  const installUpdate = useUpdaterStore((s) => s.installUpdate);
  const storeAutoUpdateMode = useUpdaterStore(
    (s) => (s as UpdaterStoreWithMode).autoUpdateMode,
  );
  const storeLoadMode = useUpdaterStore(
    (s) => (s as UpdaterStoreWithMode).loadMode,
  );
  const storeSetMode = useUpdaterStore(
    (s) => (s as UpdaterStoreWithMode).setMode,
  );
  const [localUpdateMode, setLocalUpdateMode] =
    useState<AutoUpdateMode>("auto");

  useEffect(() => {
    if (!hasDesktopUpdater) return;
    if (typeof storeLoadMode === "function") {
      void storeLoadMode();
      return;
    }
    const updaterApi = window.electronAPI?.updater as
      ElectronUpdaterApiWithMode | undefined;
    if (typeof updaterApi?.getMode === "function") {
      void updaterApi
        .getMode()
        .then((mode) => {
          if (mode === "auto" || mode === "notify" || mode === "manual") {
            setLocalUpdateMode(mode);
          }
        })
        .catch(() => {
          /* ignore */
        });
    }
  }, [hasDesktopUpdater, storeLoadMode]);

  const activeUpdateMode = storeAutoUpdateMode ?? localUpdateMode;

  const handleSelectUpdateMode = (mode: AutoUpdateMode) => {
    setLocalUpdateMode(mode);
    if (typeof storeSetMode === "function") {
      void storeSetMode(mode);
      return;
    }
    const updaterApi = window.electronAPI?.updater as
      ElectronUpdaterApiWithMode | undefined;
    if (typeof updaterApi?.setMode === "function") {
      void updaterApi.setMode(mode);
    }
  };

  const tr = (key: string, ptFallback: string, enFallback: string): string => {
    const resolved = t(key);
    if (resolved && resolved !== key) return resolved;
    return isEn ? enFallback : ptFallback;
  };

  const handleApplyPreset = (presetId: CalculatorPresetId) => {
    applyCalculatorPreset(presetId);
    if (layoutMode === "guided") {
      const wiz = useWizardStore.getState();
      wiz.reset();
      wiz.start();
    }
    setAppliedBannerId(presetId);
  };

  const segmentedBtn = (active: boolean) =>
    `flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
      active
        ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
    }`;

  const containerClass = useWorkspaceContainerClass();

  return (
    <div
      className={`${containerClass} w-full min-w-0 flex flex-col gap-5 pb-16 text-[var(--color-text-primary)]`}
    >
      {/* Page Title */}
      <div className="hidden items-start gap-3 sm:flex">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
          <Settings className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)]">
            {tr("nav.settings", "Configurações", "Settings")}
          </h1>
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            {tr(
              "studio.settingsSubtitle",
              "Personalize a calculadora, aparência, região, dados e privacidade.",
              "Customize calculator layout, appearance, region, backup, and privacy.",
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-5 items-start">
        {/* Section 1: Calculadora & Visualização */}
        <section
          aria-labelledby="settings-section-calc"
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
            <SlidersHorizontal
              className="h-4 w-4 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <h2
              id="settings-section-calc"
              className="text-base font-bold text-[var(--color-text-primary)]"
            >
              {tr(
                "studio.settingsSectionCalc",
                "Calculadora & Visualização",
                "Calculator & Display",
              )}
            </h2>
          </div>

          {/* Calculator Layout Mode */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {tr(
                  "studio.settingsCalcLayout",
                  "Layout da Calculadora",
                  "Calculator Layout",
                )}
              </span>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                {tr(
                  "studio.modeSub",
                  "Escolha o fluxo que combina com seu cálculo.",
                  "Choose the workflow that fits your calculation.",
                )}
              </span>
            </div>
            <div
              role="group"
              aria-label={tr(
                "studio.settingsCalcLayout",
                "Layout da Calculadora",
                "Calculator Layout",
              )}
              className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
            >
              {(
                [
                  {
                    id: "classic" as LayoutMode,
                    label: tr("studio.modeClassic", "Clássico", "Classic"),
                    icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
                  },
                  {
                    id: "bento" as LayoutMode,
                    label: "Bento",
                    icon: <LayoutGrid className="h-3.5 w-3.5 shrink-0" />,
                  },
                  {
                    id: "guided" as LayoutMode,
                    label: tr("studio.modeGuided", "Guiado", "Guided"),
                    icon: <ListOrdered className="h-3.5 w-3.5 shrink-0" />,
                  },
                  {
                    id: "farm" as LayoutMode,
                    label: tr("layoutSwitcher.farm", "Modo Farm", "Farm Mode"),
                    icon: <Factory className="h-3.5 w-3.5 shrink-0" />,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={layoutMode === opt.id}
                  onClick={() => setLayoutMode(opt.id)}
                  className={segmentedBtn(layoutMode === opt.id)}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Results Sidebar Mode + Default Compact View */}
          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-12">
            <div className="space-y-2 2xl:col-span-8">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {tr(
                  "studio.settingsResultsLayout",
                  "Layout dos Resultados",
                  "Results Layout",
                )}
              </span>
              <div
                role="group"
                aria-label={tr(
                  "results.sidebar.modeLabel",
                  "Layout dos Resultados",
                  "Results Layout",
                )}
                className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1 sm:grid-cols-4"
              >
                {(
                  [
                    {
                      id: "compact" as SidebarMode,
                      label: tr(
                        "results.sidebar.compact",
                        "Compacto",
                        "Compact",
                      ),
                      icon: <LayoutGrid className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: "tabs" as SidebarMode,
                      label: tr("results.sidebar.tabs", "Abas", "Tabs"),
                      icon: <ListChecks className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: "dock" as SidebarMode,
                      label: tr("results.sidebar.dock", "Dock", "Dock"),
                      icon: <PanelBottom className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: "expanded" as SidebarMode,
                      label: tr(
                        "results.sidebar.expanded",
                        "Expandido",
                        "Expanded",
                      ),
                      icon: <Rows3 className="h-3.5 w-3.5 shrink-0" />,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={sidebarMode === opt.id}
                    onClick={() => setSidebarMode(opt.id)}
                    className={segmentedBtn(sidebarMode === opt.id)}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 2xl:col-span-4">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {tr(
                  "studio.settingsResultsDefaultView",
                  "Visualização padrão de Resultados",
                  "Default Results View",
                )}
              </span>
              <div
                role="group"
                aria-label={tr(
                  "results.sidebar.viewLabel",
                  "Visualização padrão de Resultados",
                  "Default Results View",
                )}
                className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
              >
                {(
                  [
                    {
                      id: "chart" as CompactView,
                      label: tr("results.sidebar.chart", "Gráfico", "Chart"),
                    },
                    {
                      id: "bars" as CompactView,
                      label: tr("results.sidebar.bars", "Barras", "Bars"),
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={compactView === opt.id}
                    onClick={() => setCompactView(opt.id)}
                    className={segmentedBtn(compactView === opt.id)}
                  >
                    <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Presets (Perfis Rápidos) */}
          <div className="space-y-2.5 border-t border-[var(--color-border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Zap
                  className="h-3.5 w-3.5 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {tr("studio.presetsLabel", "Perfis Rápidos", "Quick Presets")}
                </span>
              </div>
              {appliedBannerId && onTabChange && (
                <button
                  type="button"
                  onClick={() => onTabChange("calculator")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline"
                >
                  <span>
                    {tr(
                      "studio.presetOpenCalc",
                      "Perfil aplicado • Abrir Calculadora",
                      "Preset applied • Open Calculator",
                    )}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div
              role="group"
              aria-label={tr(
                "studio.presetsGroupLabel",
                "Perfis rápidos de cálculo",
                "Quick calculation presets",
              )}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {CALCULATOR_PRESETS.map((preset) => {
                const isPresetActive = lastAppliedPresetId === preset.id;
                const label = tr(
                  preset.labelKey,
                  preset.ptLabel,
                  preset.enLabel,
                );
                const hint = tr(preset.hintKey, preset.ptHint, preset.enHint);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isPresetActive}
                    onClick={() => handleApplyPreset(preset.id)}
                    className={`flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                      isPresetActive
                        ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                        : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <span>{label}</span>
                        {isPresetActive && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-text-secondary)]">
                        {hint}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 tabular-nums text-[10px] font-semibold ${
                        isPresetActive
                          ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                          : "bg-[var(--color-bg-primary)] text-[var(--color-text-muted)] border border-[var(--color-border)]"
                      }`}
                    >
                      {preset.badgeText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 2: Aparência & Região */}
        <section
          aria-labelledby="settings-section-appearance"
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
            <Palette
              className="h-4 w-4 text-[var(--color-accent)]"
              aria-hidden="true"
            />
            <h2
              id="settings-section-appearance"
              className="text-base font-bold text-[var(--color-text-primary)]"
            >
              {tr(
                "studio.settingsSectionAppearance",
                "Aparência & Região",
                "Appearance & Region",
              )}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Theme */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {tr("studio.settingsTheme", "Tema", "Theme")}
              </span>
              <div
                role="group"
                aria-label={tr("studio.settingsTheme", "Tema", "Theme")}
                className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
              >
                <button
                  type="button"
                  aria-pressed={!isDark}
                  onClick={() => {
                    if (isDark) toggleTheme();
                  }}
                  className={segmentedBtn(!isDark)}
                >
                  <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr("studio.themeLight", "Claro", "Light")}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={isDark}
                  onClick={() => {
                    if (!isDark) toggleTheme();
                  }}
                  className={segmentedBtn(isDark)}
                >
                  <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr("studio.themeDark", "Escuro", "Dark")}</span>
                </button>
              </div>
            </div>

            {/* Language */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {tr("nav.language", "Idioma", "Language")}
              </span>
              <div
                role="group"
                aria-label={tr("nav.language", "Idioma", "Language")}
                className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
              >
                <button
                  type="button"
                  aria-pressed={!isEn}
                  onClick={() => {
                    if (typeof i18n?.changeLanguage === "function") {
                      void i18n.changeLanguage("pt-BR");
                    }
                  }}
                  className={segmentedBtn(!isEn)}
                >
                  <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>PT-BR</span>
                </button>
                <button
                  type="button"
                  aria-pressed={isEn}
                  onClick={() => {
                    if (typeof i18n?.changeLanguage === "function") {
                      void i18n.changeLanguage("en-US");
                    }
                  }}
                  className={segmentedBtn(isEn)}
                >
                  <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>EN-US</span>
                </button>
              </div>
            </div>

            {/* Currency */}
            <div className="space-y-2">
              <label
                htmlFor="studio-settings-currency"
                className="block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                {tr("studio.baseCurrency", "Moeda base", "Base currency")}
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="studio-settings-currency"
                  aria-label="Moeda base"
                  value={currencySetting}
                  onChange={(event) =>
                    setCurrency(event.currentTarget.value as CurrencySetting)
                  }
                  className="min-h-11 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 text-xs font-semibold text-[var(--color-text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <option value="auto">
                    {tr("settings.currencyAuto", "Automático", "Auto")}
                  </option>
                  <option value="BRL">BRL (R$)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
                <span className="shrink-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-2.5 py-2 tabular-nums text-[11px] font-bold text-[var(--color-text-secondary)]">
                  {resolvedCurrency}
                </span>
              </div>
            </div>

            {/* Workspace Width (desktop-only) */}
            <div className="hidden md:block space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {tr(
                    "studio.settingsWorkspaceWidth",
                    "Largura da área de trabalho",
                    "Workspace Width",
                  )}
                </span>
                <span className="tabular-nums text-[10px] text-[var(--color-text-muted)]">
                  Alt+W
                </span>
              </div>
              <div
                role="group"
                aria-label={tr(
                  "studio.settingsWorkspaceWidth",
                  "Largura da área de trabalho",
                  "Workspace Width",
                )}
                className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
              >
                {(
                  [
                    {
                      id: "focused" as WorkspaceWidth,
                      label: tr("studio.widthFocused", "Focado", "Focused"),
                      icon: <Columns3 className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: "standard" as WorkspaceWidth,
                      label: tr("studio.widthStandard", "Padrão", "Standard"),
                      icon: <Monitor className="h-3.5 w-3.5 shrink-0" />,
                    },
                    {
                      id: "wide" as WorkspaceWidth,
                      label: tr("studio.widthWide", "Amplo", "Wide"),
                      icon: <MoveHorizontal className="h-3.5 w-3.5 shrink-0" />,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={workspaceWidth === opt.id}
                    onClick={() => setWorkspaceWidth(opt.id)}
                    className={segmentedBtn(workspaceWidth === opt.id)}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Dados, Demo & Privacidade */}
        <section
          aria-labelledby="settings-section-data"
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
            <ShieldCheck
              className="h-4 w-4 text-[var(--color-positive)]"
              aria-hidden="true"
            />
            <h2
              id="settings-section-data"
              className="text-base font-bold text-[var(--color-text-primary)]"
            >
              {tr(
                "studio.settingsSectionData",
                "Dados, Demo & Privacidade",
                "Data, Demo & Privacy",
              )}
            </h2>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1">
              <DataSyncButton
                variant="menu"
                className="border border-[var(--color-border)] bg-[var(--color-bg-secondary)] hover:bg-[var(--color-bg-hover)]"
              />
            </div>
            <div className="shrink-0">
              {isDemoMode ? (
                <button
                  type="button"
                  onClick={() => useDemoModeStore.getState().exit()}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-4 py-2 text-xs font-bold text-[var(--color-accent)] transition-colors hover:bg-[var(--color-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <span>
                    {tr(
                      "studio.exitDemoMode",
                      "Sair do Modo Demo",
                      "Exit Demo Mode",
                    )}
                  </span>
                </button>
              ) : (
                <DemoModeButton />
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3.5 py-3 text-xs text-[var(--color-text-secondary)]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-positive)]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Local-First
              </p>
              <p className="leading-relaxed">
                {tr(
                  "studio.localFirstNotice",
                  "Seus cálculos, filamentos, clientes e orçamentos ficam salvos localmente neste dispositivo e nunca são enviados para servidores externos. Use o backup acima para exportar ou restaurar seus dados.",
                  "Your calculations, spools, customers, and quotes are stored locally on this device and never sent to external servers. Use the backup tool above to export or restore your data.",
                )}
              </p>
              {!isBetaChannel && onTabChange && (
                <button
                  type="button"
                  onClick={() => onTabChange("privacy")}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg py-2 font-semibold text-[var(--color-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <span>
                    {tr(
                      "studio.openPrivacyPolicy",
                      "Abrir Política de Privacidade & Dados",
                      "Open Privacy & Data Policy",
                    )}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Section 4: Desktop & Atualizações (Desktop only) */}
        {hasDesktopUpdater && (
          <section
            aria-labelledby="settings-section-desktop-updates"
            className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-surface)] p-5 space-y-5"
          >
            <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
              <Download
                className="h-4 w-4 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <h2
                id="settings-section-desktop-updates"
                className="text-base font-bold text-[var(--color-text-primary)]"
              >
                {tr(
                  "studio.settingsSectionDesktopUpdates",
                  "Desktop & Atualizações",
                  "Desktop & Updates",
                )}
              </h2>
            </div>

            {/* Version & Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3.5 py-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {tr(
                      "studio.settingsCurrentVersion",
                      "Versão atual",
                      "Current version",
                    )}
                  </span>
                  <span className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--color-text-primary)]">
                    v{APP_VERSION}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {updaterStatus === "checking"
                    ? tr(
                        "update.checking",
                        "Verificando atualizações…",
                        "Checking for updates…",
                      )
                    : updaterStatus === "not-available"
                      ? tr(
                          "update.upToDate",
                          "Você está atualizado!",
                          "You're up to date!",
                        )
                      : updaterStatus === "available"
                        ? `${updaterVersion ? `v${updaterVersion} — ` : ""}${tr(
                            "update.availableDesc",
                            "Uma nova versão está pronta para download",
                            "A new version is ready to download",
                          )}`
                        : updaterStatus === "downloading"
                          ? `${tr(
                              "update.downloadingProgress",
                              "Baixando atualização…",
                              "Downloading update…",
                            )} ${Math.round(updaterProgress)}%`
                          : updaterStatus === "downloaded"
                            ? `${updaterVersion ? `v${updaterVersion} — ` : ""}${tr(
                                "update.readyDesc",
                                "Reinicie o app para instalar a atualização",
                                "Restart the app to install the update",
                              )}`
                            : updaterStatus === "error"
                              ? updaterError ||
                                tr(
                                  "update.failed",
                                  "Falha na Atualização",
                                  "Update Failed",
                                )
                              : tr(
                                  "update.statusIdle",
                                  "Pronto para verificar",
                                  "Ready to check",
                                )}
                </p>
              </div>

              {updaterStatus === "downloaded" ? (
                <button
                  type="button"
                  onClick={() => void installUpdate()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--color-accent-fill)] px-4 py-2 text-xs font-bold text-[var(--color-accent-fill-fg)] shadow-sm transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] font-display"
                >
                  <Download
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {tr(
                      "update.restartInstall",
                      "Reiniciar e Instalar",
                      "Restart & Install",
                    )}
                  </span>
                </button>
              ) : updaterStatus === "available" ? (
                <button
                  type="button"
                  onClick={() => void startDownload()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--color-accent-fill)] px-4 py-2 text-xs font-bold text-[var(--color-accent-fill-fg)] shadow-sm transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] font-display"
                >
                  <Download
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{tr("update.download", "Baixar", "Download")}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    updaterStatus === "checking" ||
                    updaterStatus === "downloading"
                  }
                  onClick={() => void checkForUpdates()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)] px-4 py-2 text-xs font-bold text-[var(--color-text-primary)] shadow-sm transition-colors hover:bg-[var(--color-bg-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 shrink-0 ${
                      updaterStatus === "checking" ||
                      updaterStatus === "downloading"
                        ? "animate-spin text-[var(--color-accent)]"
                        : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {updaterStatus === "checking"
                      ? tr("update.checkingShort", "Verificando…", "Checking…")
                      : tr(
                          "update.checkForUpdates",
                          "Verificar Atualizações",
                          "Check for Updates",
                        )}
                  </span>
                </button>
              )}
            </div>

            {/* Update Mode Selector */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {tr("update.modeLabel", "Modo de atualização", "Update mode")}
              </span>
              <div
                role="group"
                aria-label={tr(
                  "update.modeLabel",
                  "Modo de atualização",
                  "Update mode",
                )}
                className="grid grid-cols-1 sm:grid-cols-3 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-1"
              >
                {(
                  [
                    {
                      id: "auto" as AutoUpdateMode,
                      label: tr(
                        "update.modeAuto",
                        "Automático em segundo plano",
                        "Automatic in background",
                      ),
                    },
                    {
                      id: "notify" as AutoUpdateMode,
                      label: tr(
                        "update.modeNotify",
                        "Apenas notificar",
                        "Notify only",
                      ),
                    },
                    {
                      id: "manual" as AutoUpdateMode,
                      label: tr("update.modeManual", "Manual", "Manual"),
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={activeUpdateMode === opt.id}
                    onClick={() => handleSelectUpdateMode(opt.id)}
                    className={segmentedBtn(activeUpdateMode === opt.id)}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
