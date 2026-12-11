import React, { useEffect, useState } from "react";
import {
  Plus,
  Maximize,
  Keyboard,
  X,
  Calculator,
  Package,
  Printer,
  FileText,
  Search,
  Sun,
  Moon,
  Globe,
  Monitor,
  Settings,
  Users,
} from "lucide-react";
import { Tab } from "@/shared/components/AppShell/tabs";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { useFilamentInventory } from "@/shared/stores/filamentInventory";
import { isLowStockSpool } from "@/shared/stores/spoolStore";
import { LOW_STOCK_GRAMS } from "@/shared/components/SpoolShelf/SpoolCard";
import { APP_VERSION } from "@/shared/version";
import { useTranslation } from "react-i18next";
import { useCurrency } from "@/shared/hooks/useCurrency";
import {
  useLayoutStore,
  type WorkspaceWidth,
} from "@/shared/stores/layoutStore";
import { useWorkspaceContainerClass } from "./workspaceWidth";
import { useSafeStudioTheme } from "./useSafeStudioTheme";

interface StudioCockpitDockProps {
  onOpenMiniDash: () => void;
  onToggleFocusMode: () => void;
  onOpenShortcuts: () => void;
  onTabChange: (tab: Tab) => void;
  onOpenNewQuote: () => void;
  onOpenCommandPalette?: () => void;
}

const QUICK_ACTION_CLASS =
  "flex min-h-11 items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-accent-wash)] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

const ICON_BUTTON_CLASS =
  "shrink-0 flex items-center justify-center min-h-11 min-w-11 rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

export const StudioCockpitDock: React.FC<StudioCockpitDockProps> = ({
  onOpenMiniDash,
  onToggleFocusMode,
  onOpenShortcuts,
  onTabChange,
  onOpenNewQuote,
  onOpenCommandPalette,
}) => {
  const [showQuickActions, setShowQuickActions] = useState(false);
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));
  const { format: formatCurrency } = useCurrency();
  const { theme, toggleTheme } = useSafeStudioTheme();
  const isDark = theme === "dark";
  const workspaceWidth = useLayoutStore((s) => s.workspaceWidth ?? "standard");
  const setWorkspaceWidth = useLayoutStore((s) => s.setWorkspaceWidth);
  const containerWidthClass = useWorkspaceContainerClass();
  const entries = useHistoryStore((s) => s.entries);
  const spools = useFilamentInventory((s) => s.spools);
  // The bar mirrors the Mini-Dash summary: the same saved-history revenue
  // and low-stock count, never fabricated machine state.
  const revenue = entries.reduce((sum, entry) => sum + entry.sellPrice, 0);
  const lowCount = spools.filter((spool) =>
    isLowStockSpool(spool, LOW_STOCK_GRAMS),
  ).length;
  const revenueLabel = formatCurrency(revenue);
  const dockPosition = isBetaChannel
    ? "relative px-4 sm:px-6 lg:px-8 pt-4 pb-4 sm:pb-6"
    : "fixed inset-x-0 bottom-0";

  useEffect(() => {
    if (!showQuickActions) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowQuickActions(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showQuickActions]);

  const runAction = (action: () => void) => {
    setShowQuickActions(false);
    action();
  };

  return (
    <>
      <div
        data-testid="studio-cockpit-bar"
        className={`${dockPosition} pointer-events-none select-none`}
        style={{ zIndex: "var(--z-passive)" }}
      >
        {/* Quick actions menu, anchored above the centered trigger. */}
        {showQuickActions && (
          <div
            role="group"
            aria-label="Menu de ações rápidas"
            className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 pointer-events-auto bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-2xl p-2 shadow-[var(--shadow-lg)] w-[22rem] max-w-[calc(100vw-1.5rem)] animate-fade-up"
          >
            <div className="flex items-center justify-between pl-3 pr-1 pb-1 mb-1 border-b border-[var(--color-border)] text-xs font-bold text-[var(--color-text-secondary)]">
              <span>Ações Rápidas</span>
              <button
                type="button"
                onClick={() => setShowQuickActions(false)}
                aria-label="Fechar ações rápidas"
                className={ICON_BUTTON_CLASS}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => runAction(() => onTabChange("calculator"))}
                className={QUICK_ACTION_CLASS}
              >
                <Calculator className="w-4 h-4 shrink-0 text-[var(--color-accent)]" />
                <span>Novo Cálculo 3D</span>
              </button>
              <button
                type="button"
                onClick={() => runAction(onOpenNewQuote)}
                className={QUICK_ACTION_CLASS}
              >
                <FileText className="w-4 h-4 shrink-0 text-[var(--color-success)]" />
                <span>Emitir Orçamento PDF</span>
              </button>
              <button
                type="button"
                onClick={() => runAction(() => onTabChange("inventory"))}
                className={QUICK_ACTION_CLASS}
              >
                <Package className="w-4 h-4 shrink-0 text-[var(--color-warning)]" />
                <span>Cadastrar Carretel</span>
              </button>
              <button
                type="button"
                onClick={() => runAction(() => onTabChange("catalog"))}
                className={QUICK_ACTION_CLASS}
              >
                <Printer className="w-4 h-4 shrink-0 text-[var(--color-violet)]" />
                <span>Adicionar Impressora</span>
              </button>
              <button
                type="button"
                onClick={() => runAction(() => onTabChange("customers"))}
                className={QUICK_ACTION_CLASS}
              >
                <Users className="w-4 h-4 shrink-0 text-[var(--color-info)]" />
                <span>
                  {t("nav.customers") !== "nav.customers"
                    ? t("nav.customers")
                    : isEn
                      ? "Customers"
                      : "Clientes"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => runAction(() => onTabChange("settings"))}
                className={QUICK_ACTION_CLASS}
              >
                <Settings className="w-4 h-4 shrink-0 text-[var(--color-accent)]" />
                <span>
                  {t("nav.settings") !== "nav.settings"
                    ? t("nav.settings")
                    : isEn
                      ? "Settings"
                      : "Configurações"}
                </span>
              </button>
            </div>
            {/* Workspace Display Width Selector (desktop-only) */}
            <div className="hidden md:block mt-1.5 pt-1.5 border-t border-[var(--color-border)] px-1">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <span className="flex items-center gap-1">
                  <Monitor className="w-3 h-3" />
                  {isEn ? "Screen Width" : "Largura de Tela"}
                </span>
                <span className="font-mono">Alt+W</span>
              </div>
              <div
                role="group"
                aria-label={isEn ? "Workspace width" : "Largura do workspace"}
                className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-0.5"
              >
                {(
                  [
                    {
                      id: "focused" as WorkspaceWidth,
                      label: isEn ? "Focused" : "Focado",
                    },
                    {
                      id: "standard" as WorkspaceWidth,
                      label: isEn ? "Standard" : "Padrão",
                    },
                    {
                      id: "wide" as WorkspaceWidth,
                      label: isEn ? "Wide" : "Amplo",
                    },
                  ] as const
                ).map((opt) => {
                  const active = workspaceWidth === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setWorkspaceWidth(opt.id)}
                      className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                          : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-1.5 pt-1.5 border-t border-[var(--color-border)] flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => runAction(toggleTheme)}
                className="flex-1 flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 text-[var(--color-warning)]" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                )}
                <span>
                  {isDark
                    ? isEn
                      ? "Light"
                      : "Modo Claro"
                    : isEn
                      ? "Dark"
                      : "Modo Escuro"}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  runAction(() => {
                    if (typeof i18n?.changeLanguage === "function") {
                      void i18n.changeLanguage(isEn ? "pt-BR" : "en-US");
                    }
                  })
                }
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--color-info)]" />
                <span>{isEn ? "PT-BR" : "EN-US"}</span>
              </button>
              {onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={() => runAction(onOpenCommandPalette)}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-wash)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>⌘K</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* The bar itself: status | primary action | utilities. */}
        <div
          role="toolbar"
          aria-label="Barra do Studio"
          className="pointer-events-auto w-full border-t border-[var(--color-border)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)] pb-[env(safe-area-inset-bottom)]"
        >
          <div
            className={`${containerWidthClass} grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-2 sm:px-4 py-1.5`}
          >
            {/* Left: live status */}
            <div className="min-w-0 flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenMiniDash}
                title="Abrir Mini-Dash (M)"
                className="min-w-0 max-w-full flex min-h-11 items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-[var(--color-bg-hover)] text-[var(--color-text-primary)] transition-colors overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                <span className="w-2 h-2 shrink-0 rounded-full bg-[var(--color-positive)] animate-pulse"></span>
                <span className="shrink-0 text-[var(--color-positive)] font-bold">
                  Mini-Dash
                </span>
                <span className="hidden truncate text-[var(--color-text-secondary)] font-medium md:inline">
                  {revenueLabel}
                </span>
                <span className="hidden text-[var(--color-text-muted)] lg:inline">
                  •
                </span>
                <span className="hidden truncate text-[var(--color-info)] font-medium lg:inline">
                  {t("minidash.calculations", { count: entries.length })}
                </span>
                {lowCount > 0 && (
                  <span className="hidden shrink-0 rounded border border-[var(--color-warning-muted)] bg-[var(--color-warning-subtle)] px-1.5 text-[11px] leading-4 font-bold text-[var(--color-warning)] xl:inline">
                    {t("minidash.dockLowStock", { count: lowCount })}
                  </span>
                )}
              </button>
            </div>

            {/* Center: the one primary action */}
            <button
              type="button"
              onClick={() => setShowQuickActions(!showQuickActions)}
              aria-expanded={showQuickActions}
              aria-haspopup="true"
              aria-label="Ações Rápidas"
              className="shrink-0 flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-xl text-xs font-bold bg-[var(--color-accent-fill)] hover:bg-[var(--color-accent-fill-hover)] text-[var(--color-accent-fill-fg)] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <Plus
                className={`w-4 h-4 stroke-[2.5] transition-transform ${showQuickActions ? "rotate-45" : ""}`}
              />
              <span className="hidden sm:inline">Ações Rápidas</span>
            </button>

            {/* Right: product info + utilities */}
            <div className="min-w-0 flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => onTabChange("changelog")}
                title="Notas de versão"
                className="hidden md:inline-flex min-h-11 items-center gap-1.5 px-2.5 rounded-lg font-mono text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              >
                v{APP_VERSION}
              </button>
              <a
                href="https://github.com/ils15/open3dcalc"
                target="_blank"
                rel="noreferrer"
                aria-label="Código aberto no GitHub"
                title="Código aberto no GitHub"
                className={`hidden sm:flex ${ICON_BUTTON_CLASS}`}
              >
                <BrandIcon brand="github" className="w-4 h-4" />
              </a>
              <div
                className="hidden sm:block h-5 w-px bg-[var(--color-border)] shrink-0 mx-0.5"
                aria-hidden="true"
              />
              <div className="flex items-center gap-1">
                {onOpenCommandPalette && (
                  <button
                    type="button"
                    onClick={onOpenCommandPalette}
                    aria-label={
                      isEn ? "Quick Search (Ctrl+K)" : "Busca rápida (Ctrl+K)"
                    }
                    title={
                      isEn ? "Quick Search (Ctrl+K)" : "Busca rápida (Ctrl+K)"
                    }
                    className={`md:hidden ${ICON_BUTTON_CLASS}`}
                  >
                    <Search className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleFocusMode}
                  aria-label="Modo Foco"
                  title="Modo Foco"
                  className={ICON_BUTTON_CLASS}
                >
                  <Maximize className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenShortcuts}
                  aria-label="Atalhos de teclado"
                  title="Atalhos (?)"
                  className={ICON_BUTTON_CLASS}
                >
                  <Keyboard className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {!isBetaChannel && (
        <div
          data-testid="cockpit-dock-clearance"
          aria-hidden="true"
          className="h-[calc(3.5rem+1px+env(safe-area-inset-bottom))] shrink-0"
        />
      )}
    </>
  );
};
