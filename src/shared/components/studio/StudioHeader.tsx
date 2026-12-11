import React from "react";
import { useTranslation } from "react-i18next";
import {
  Calculator,
  BarChart3,
  Warehouse,
  Clock,
  Spool,
  Store,
  Grid3x3,
  Users,
  ChevronRight,
  Home,
  FileText,
  Package,
  ShieldCheck,
  BookOpen,
  Search,
  Settings,
  Menu,
  RefreshCw,
  Download,
} from "lucide-react";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { isWorkshopRoute, Tab } from "@/shared/components/AppShell/tabs";
import { useUpdaterStore } from "@/platform/desktop/components/UpdateNotification/UpdaterStore";
import { cn } from "@/shared/lib/cn";
import { guardExport } from "@/shared/lib/demoExportGuard";
import { StudioSubHeader } from "./StudioSubHeader";

interface StudioHeaderProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  activeTechnology: "fdm" | "resin";
  onOpenQuoteModal: () => void;
  onOpenWhatsAppModal?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenMobileMenu?: () => void;
  currentProjectName?: string;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  activeTab,
  onTabChange,
  activeTechnology,
  onOpenQuoteModal,
  onOpenWhatsAppModal,
  onOpenCommandPalette,
  onOpenMobileMenu,
  currentProjectName,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));

  const hasDesktopUpdater =
    typeof window !== "undefined" && Boolean(window.electronAPI?.updater);
  const updaterStatus = useUpdaterStore((s) => s.status);
  const updaterVersion = useUpdaterStore((s) => s.version);
  const updaterProgress = useUpdaterStore((s) => s.progress);
  const checkForUpdates = useUpdaterStore((s) => s.checkForUpdates);
  const startDownload = useUpdaterStore((s) => s.startDownload);
  const installUpdate = useUpdaterStore((s) => s.installUpdate);

  const tr = (key: string, ptFallback: string, enFallback: string): string => {
    const resolved = t(key);
    if (resolved && resolved !== key) return resolved;
    return isEn ? enFallback : ptFallback;
  };

  const trWith = (
    key: string,
    params: Record<string, string | number>,
    ptFallback: string,
    enFallback: string,
  ): string => {
    const resolved = t(key, params);
    if (resolved && resolved !== key) return resolved;
    return isEn ? enFallback : ptFallback;
  };

  const getBreadcrumbInfo = () => {
    switch (activeTab) {
      case "dashboard":
        return {
          icon: (
            <BarChart3 className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          ),
          title: tr(
            "studio.dashboardTitle",
            "Dashboard Geral",
            "Overview Dashboard",
          ),
          subtitle: tr(
            "studio.dashboardSub",
            "Resumo dos cálculos salvos e da estrutura da oficina",
            "Summary of saved calculations and workshop setup",
          ),
        };
      case "calculator":
        return {
          icon: (
            <Calculator className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          ),
          title: tr("studio.calcTitle", "Calculadora 3D", "3D Calculator"),
          subtitle: tr(
            "studio.calcSub",
            "Cálculo de custos, tempos e preço de venda",
            "Cost, print time and selling price breakdown",
          ),
        };
      case "catalog":
        return {
          icon: (
            <Warehouse className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          ),
          title: t("workshop.title"),
          subtitle: t("workshop.subtitle"),
        };
      case "inventory":
        return {
          icon: <Spool className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: t("workshop.title"),
          subtitle: t("workshop.stock"),
        };
      case "marketplace":
        return {
          icon: <Store className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: t("workshop.title"),
          subtitle: t("workshop.salesChannels"),
        };
      case "history":
        return {
          icon: <Clock className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: tr(
            "studio.historyTitle",
            "Histórico & Pedidos",
            "History & Orders",
          ),
          subtitle: tr(
            "studio.historySub",
            "Histórico de orçamentos gerados e status de produção",
            "Generated quotes history and production status",
          ),
        };
      case "infill":
        return {
          icon: <Grid3x3 className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: tr(
            "studio.infillTitle",
            "Calculadora de Infill",
            "Infill Calculator",
          ),
          subtitle: tr(
            "studio.infillSub",
            "Densidade volumétrica e padrões de preenchimento",
            "Volumetric density and infill pattern comparison",
          ),
        };
      case "customers":
        return {
          icon: <Users className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: t("nav.customers"),
          subtitle: tr(
            "studio.customersSub",
            "Gestão de contatos e pedidos recorrentes",
            "Contact management and repeat orders",
          ),
        };
      case "quotes":
        return {
          icon: <FileText className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: t("nav.quotes"),
          subtitle: tr(
            "studio.quotesSub",
            "Gestão comercial, propostas em PDF e acompanhamento",
            "Commercial management, PDF proposals and follow-ups",
          ),
        };
      case "products":
        return {
          icon: <Package className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: t("nav.products"),
          subtitle: tr(
            "studio.productsSub",
            "Itens finalizados e histórico de precificação",
            "Finished items and pricing history",
          ),
        };
      case "settings":
        return {
          icon: <Settings className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: tr("nav.settings", "Configurações", "Settings"),
          subtitle: tr(
            "studio.settingsSubtitle",
            "Preferências da calculadora, aparência, região e dados",
            "Calculator preferences, appearance, region, and data",
          ),
        };
      case "privacy":
        return {
          icon: (
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          ),
          title: tr(
            "studio.privacyTitle",
            "Privacidade & Dados",
            "Privacy & Data",
          ),
          subtitle: tr(
            "studio.privacySub",
            "Armazenamento local e portabilidade de dados",
            "Local-first storage and data portability",
          ),
        };
      case "wiki":
        return {
          icon: <BookOpen className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: tr(
            "studio.wikiTitle",
            "Documentação & Wiki",
            "Documentation & Wiki",
          ),
          subtitle: tr(
            "studio.wikiSub",
            "Guias, fórmulas e referências técnicas de impressão 3D",
            "Guides, formulas and 3D printing technical references",
          ),
        };
      case "changelog":
        return {
          icon: <FileText className="w-3.5 h-3.5 text-[var(--color-accent)]" />,
          title: tr(
            "studio.changelogTitle",
            "Notas de Versão",
            "Release Notes",
          ),
          subtitle: tr(
            "studio.changelogSub",
            "Histórico de lançamentos e novidades do Open3DCalc",
            "Release history and what's new in Open3DCalc",
          ),
        };
      default:
        return {
          icon: (
            <Calculator className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          ),
          title: "Open3DCalc Studio",
          subtitle: tr(
            "studio.defaultSub",
            "Layouts de impressão e precificação",
            "Print layouts and pricing",
          ),
        };
    }
  };

  const breadcrumb = getBreadcrumbInfo();
  const trimmedProject = currentProjectName?.trim();

  const handleWhatsApp = () => {
    if (guardExport()) return;
    if (onOpenWhatsAppModal) {
      onOpenWhatsAppModal();
      return;
    }
    const text = encodeURIComponent(
      `*Orçamento - Open3DCalc Studio*\n` +
        `Projeto: *${currentProjectName || "Projeto 3D"}*\n` +
        `Emitido via Open3DCalc Studio.`,
    );
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  return (
    <header className="sticky top-0 z-40 flex min-h-16 items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 py-1.5 text-xs text-[var(--color-text-primary)] select-none sm:gap-3 sm:px-4">
      {/* Left: Mobile drawer trigger + Home + Breadcrumb / Page Title */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={tr(
              "studio.openMenu",
              "Abrir menu de navegação",
              "Open navigation menu",
            )}
            title={tr(
              "studio.openMenu",
              "Abrir menu de navegação",
              "Open navigation menu",
            )}
            className="flex md:hidden min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--surface)] text-[var(--color-text-secondary)] shadow-[0_1px_0_0_var(--border)] transition-all active:translate-y-[1px] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <nav aria-label="Navegação global" className="hidden sm:block shrink-0">
          <button
            type="button"
            onClick={() => onTabChange("dashboard")}
            aria-label="Ir para o Dashboard"
            title="Ir para o Dashboard"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-transparent text-[var(--color-text-secondary)] transition-all active:translate-y-[1px] hover:border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
        <ChevronRight
          className="hidden sm:block h-3 w-3 shrink-0 text-[var(--color-text-muted)]"
          aria-hidden="true"
        />
        <div className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] shadow-[0_1px_0_0_var(--border)]">
          {breadcrumb.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="font-display truncate text-sm font-bold tracking-tight text-[var(--color-text-primary)] sm:text-base">
              {breadcrumb.title}
            </h1>
            {activeTab === "calculator" && trimmedProject && (
              <span
                title={trimmedProject}
                className="hidden xl:inline-flex max-w-[11rem] truncate rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-2 py-0.5 text-xs font-medium text-[var(--color-text-secondary)]"
              >
                {trimmedProject}
              </span>
            )}
            {isWorkshopRoute(activeTab) && (
              <div
                role="group"
                aria-label={tr(
                  "studio.headerWorkshopQuickNav",
                  "Atalhos da Oficina",
                  "Workshop Quick Links",
                )}
                className="hidden 2xl:inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] p-0.5"
              >
                {(
                  [
                    {
                      id: "catalog" as Tab,
                      label: tr(
                        "nav.workshopSubPrinters",
                        "Impressoras & Materiais",
                        "Printers & Materials",
                      ),
                    },
                    {
                      id: "inventory" as Tab,
                      label: tr(
                        "nav.workshopSubInventory",
                        "Estoque de Carretéis",
                        "Spool Inventory",
                      ),
                    },
                    {
                      id: "marketplace" as Tab,
                      label: tr(
                        "nav.workshopSubMarketplace",
                        "Canais & Taxas",
                        "Sales Channels & Fees",
                      ),
                    },
                  ] as const
                ).map((item) => {
                  const isSubActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onTabChange(item.id)}
                      aria-pressed={isSubActive}
                      className={cn(
                        "rounded-md px-2 py-1 text-xs font-semibold transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]",
                        isSubActive
                          ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-[0_1px_0_0_var(--border)]"
                          : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <p className="hidden truncate text-xs leading-snug text-[var(--color-text-secondary)] xl:block">
            {breadcrumb.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Search (⌘K), active tech pill, primary CTAs, Settings button */}
      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-keyshortcuts="Control+K"
            aria-label={tr(
              "studio.cmdTriggerAria",
              "Abrir busca rápida e comandos (Ctrl+K)",
              "Open quick search and commands (Ctrl+K)",
            )}
            title={tr(
              "studio.cmdTriggerAria",
              "Abrir busca rápida e comandos (Ctrl+K)",
              "Open quick search and commands (Ctrl+K)",
            )}
            className="hidden md:inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] shadow-[0_1px_0_0_var(--border)] transition-all active:translate-y-[1px] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <Search className="h-3.5 w-3.5 text-[var(--color-accent)] shrink-0" />
            <span className="hidden xl:inline text-[var(--color-text-muted)]">
              {tr("studio.cmdTrigger", "Buscar...", "Search...")}
            </span>
            <kbd className="hidden lg:inline-block rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--color-text-muted)] shadow-[0_1px_0_0_var(--border)]">
              ⌘K
            </kbd>
          </button>
        )}

        {activeTab === "calculator" && (
          <div
            role="status"
            aria-label="Tecnologia ativa"
            title={
              activeTechnology === "resin"
                ? "Tecnologia ativa: Resina (MSLA)"
                : "Tecnologia ativa: Filamento (FDM)"
            }
            className="hidden sm:flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-2.5 font-mono text-xs font-semibold text-[var(--color-text-secondary)]"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)] shrink-0"
            />
            {activeTechnology === "resin" ? "Resina" : "FDM"}
          </div>
        )}

        <StudioSubHeader onOpenQuoteModal={onOpenQuoteModal} />

        {/* Proposta WhatsApp button */}
        <button
          type="button"
          onClick={handleWhatsApp}
          className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-positive-fill)] bg-[var(--color-positive-fill)] px-2 py-1.5 text-[13px] font-semibold text-[var(--color-positive-fill-fg)] shadow-[0_1px_0_0_var(--border)] transition-all hover:brightness-110 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:px-3"
          title="Gerar proposta rápida para WhatsApp"
          aria-label="Proposta WhatsApp"
        >
          <BrandIcon brand="whatsapp" className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Proposta WhatsApp</span>
        </button>

        {/* Desktop Updater Pill (Desktop only — hidden on Web) */}
        {hasDesktopUpdater &&
          (() => {
            if (updaterStatus === "downloaded") {
              const readyText = trWith(
                "update.pillReady",
                { version: updaterVersion ?? "" },
                `v${updaterVersion ?? ""} pronta`,
                `v${updaterVersion ?? ""} ready`,
              );
              const installLabel = tr(
                "update.restartInstall",
                "Reiniciar e Instalar",
                "Restart & Install",
              );
              return (
                <button
                  type="button"
                  onClick={() => void installUpdate()}
                  aria-label={`${readyText} — ${installLabel}`}
                  title={installLabel}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-accent)] shadow-[0_1px_0_0_var(--border)] transition-all hover:brightness-110 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <Download
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{readyText}</span>
                </button>
              );
            }

            if (updaterStatus === "downloading") {
              const pct = Math.round(updaterProgress);
              const dlText = trWith(
                "update.pillDownloading",
                { percent: pct },
                `Baixando ${pct}%`,
                `Downloading ${pct}%`,
              );
              return (
                <button
                  type="button"
                  disabled
                  aria-busy="true"
                  aria-label={dlText}
                  title={dlText}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] shadow-[0_1px_0_0_var(--border)] cursor-not-allowed"
                >
                  <RefreshCw
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--color-accent)]"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{dlText}</span>
                </button>
              );
            }

            if (updaterStatus === "available") {
              const availText = trWith(
                "update.pillAvailable",
                { version: updaterVersion ?? "" },
                `Baixar v${updaterVersion ?? ""}`,
                `Download v${updaterVersion ?? ""}`,
              );
              return (
                <button
                  type="button"
                  onClick={() => void startDownload()}
                  aria-label={availText}
                  title={availText}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-accent)] shadow-[0_1px_0_0_var(--border)] transition-all hover:brightness-110 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <Download
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{availText}</span>
                </button>
              );
            }

            const isChecking = updaterStatus === "checking";
            const checkLabel = isChecking
              ? tr(
                  "update.checking",
                  "Verificando atualizações…",
                  "Checking for updates…",
                )
              : tr(
                  "update.checkForUpdates",
                  "Verificar Atualizações",
                  "Check for Updates",
                );

            return (
              <button
                type="button"
                disabled={isChecking}
                aria-busy={isChecking || undefined}
                onClick={() => void checkForUpdates()}
                aria-label={checkLabel}
                title={checkLabel}
                className={cn(
                  "flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--surface)] px-2.5 text-xs font-medium shadow-[0_1px_0_0_var(--border)] transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]",
                  isChecking
                    ? "text-[var(--color-text-muted)] cursor-not-allowed"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]",
                )}
              >
                <RefreshCw
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    isChecking && "animate-spin text-[var(--color-accent)]",
                  )}
                  aria-hidden="true"
                />
                <span className="hidden xl:inline whitespace-nowrap">
                  {isChecking
                    ? tr("update.checkingShort", "Verificando…", "Checking…")
                    : tr("update.pillUpdates", "Atualizações", "Updates")}
                </span>
              </button>
            );
          })()}

        {/* Settings button */}
        <button
          type="button"
          onClick={() => onTabChange("settings")}
          aria-label={tr("nav.settings", "Configurações", "Settings")}
          aria-current={activeTab === "settings" ? "page" : undefined}
          title={tr("nav.settings", "Configurações", "Settings")}
          className={cn(
            "flex min-h-11 min-w-11 items-center justify-center rounded-lg border shadow-[0_1px_0_0_var(--border)] transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]",
            activeTab === "settings"
              ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
              : "border-[var(--color-border)] bg-[var(--surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]",
          )}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
