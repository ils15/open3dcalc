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
  FileText,
  Package,
  ShieldCheck,
  BookOpen,
  Search,
  Settings,
  RefreshCw,
  Download,
} from "lucide-react";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { isWorkshopRoute, Tab } from "@/shared/components/AppShell/tabs";
import { useUpdaterStore } from "@/platform/desktop/components/UpdateNotification/UpdaterStore";
import { cn } from "@/shared/lib/cn";
import { guardExport } from "@/shared/lib/demoExportGuard";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { MOBILE_NAV_QUERY } from "./StudioMobileNav";
import { StudioSubHeader } from "./StudioSubHeader";

interface StudioHeaderProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  activeTechnology: "fdm" | "resin";
  onOpenQuoteModal: () => void;
  onOpenWhatsAppModal?: () => void;
  onOpenCommandPalette?: () => void;
  currentProjectName?: string;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  activeTab,
  onTabChange,
  activeTechnology,
  onOpenQuoteModal,
  onOpenWhatsAppModal,
  onOpenCommandPalette,
  currentProjectName,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));

  const hasDesktopUpdater =
    typeof window !== "undefined" && Boolean(window.electronAPI?.updater);
  const updaterStatus = useUpdaterStore((s) => s.status);
  const updaterVersion = useUpdaterStore((s) => s.version);
  const updaterProgress = useUpdaterStore((s) => s.progress);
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
            <BarChart3 className="w-[18px] h-[18px] text-[var(--color-accent)]" />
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
            <Calculator className="w-[18px] h-[18px] text-[var(--color-accent)]" />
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
            <Warehouse className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
          title: t("workshop.title"),
          subtitle: t("workshop.subtitle"),
        };
      case "inventory":
        return {
          icon: (
            <Spool className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
          title: t("workshop.title"),
          subtitle: t("workshop.stock"),
        };
      case "marketplace":
        return {
          icon: (
            <Store className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
          title: t("workshop.title"),
          subtitle: t("workshop.salesChannels"),
        };
      case "history":
        return {
          icon: (
            <Clock className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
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
          icon: (
            <Grid3x3 className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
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
          icon: (
            <Users className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
          title: t("nav.customers"),
          subtitle: tr(
            "studio.customersSub",
            "Gestão de contatos e pedidos recorrentes",
            "Contact management and repeat orders",
          ),
        };
      case "quotes":
        return {
          icon: (
            <FileText className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
          title: t("nav.quotes"),
          subtitle: tr(
            "studio.quotesSub",
            "Gestão comercial, propostas em PDF e acompanhamento",
            "Commercial management, PDF proposals and follow-ups",
          ),
        };
      case "products":
        return {
          icon: (
            <Package className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
          title: t("nav.products"),
          subtitle: tr(
            "studio.productsSub",
            "Itens finalizados e histórico de precificação",
            "Finished items and pricing history",
          ),
        };
      case "settings":
        return {
          icon: (
            <Settings className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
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
            <ShieldCheck className="w-[18px] h-[18px] text-[var(--color-accent)]" />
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
          icon: (
            <BookOpen className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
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
          icon: (
            <FileText className="w-[18px] h-[18px] text-[var(--color-accent)]" />
          ),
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
            <Calculator className="w-[18px] h-[18px] text-[var(--color-accent)]" />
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
  // Phones get the one-word name: the full titles truncate beside the actions.
  const isPhone = useMediaQuery(MOBILE_NAV_QUERY);
  const shortTitleKey = isWorkshopRoute(activeTab)
    ? "studio.short.workshop"
    : `studio.short.${activeTab}`;
  const title =
    isPhone && i18n.exists(shortTitleKey) ? t(shortTitleKey) : breadcrumb.title;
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
    <header className="sticky top-0 z-40 flex min-h-[calc(3rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-[var(--color-border)] bg-surface-chrome pb-0.5 pl-4 pr-2 pt-[calc(0.125rem+env(safe-area-inset-top))] md:min-h-16 md:px-3 md:py-1.5 [@media(max-height:480px)]:md:min-h-12 [@media(max-height:480px)]:md:py-0.5 text-xs text-[var(--color-text-primary)] select-none sm:gap-3 sm:px-4">
      {/* Left: page title */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
        <div className="hidden md:flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent-icon-bg)]">
          {breadcrumb.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="font-display truncate text-base font-bold tracking-tight text-[var(--color-text-primary)] sm:text-lg">
              {title}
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
                          ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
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
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border max-md:border-transparent max-md:bg-transparent border-[var(--color-border)] bg-[var(--color-bg-input)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition-all active:translate-y-[1px] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <Search className="h-5 w-5 shrink-0 text-[var(--color-accent)] max-md:text-[var(--color-text-secondary)] md:h-3.5 md:w-3.5" />
            <span className="hidden xl:inline text-[var(--color-text-muted)]">
              {tr("studio.cmdTrigger", "Buscar...", "Search...")}
            </span>
            <kbd className="hidden lg:inline-block rounded border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--color-text-muted)]">
              ⌘K
            </kbd>
          </button>
        )}

        {activeTab === "calculator" && (
          <div
            role="status"
            aria-label={t("studio.header.activeTech")}
            title={
              activeTechnology === "resin"
                ? t("studio.header.activeTechResin")
                : t("studio.header.activeTechFdm")
            }
            className="hidden sm:flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--color-accent-icon-bg)] px-3 text-xs font-bold text-[var(--color-accent)]"
          >
            {activeTechnology === "resin" ? t("catalog.resin") : "FDM"}
          </div>
        )}

        {(!isPhone || activeTab === "calculator") && (
          <StudioSubHeader onOpenQuoteModal={onOpenQuoteModal} />
        )}

        {/* Proposta WhatsApp: on a phone, only where there is a price to send. */}
        {(!isPhone || activeTab === "calculator") && (
          <button
            type="button"
            onClick={handleWhatsApp}
            className="max-md:border-4 max-md:border-transparent max-md:bg-clip-padding max-md:rounded-xl flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-accent-fill-border)] bg-[var(--color-accent-fill)] px-2 py-1.5 text-[13px] font-semibold text-[var(--color-accent-fill-fg)] transition-all hover:bg-[var(--color-accent-fill-hover)] active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] sm:px-3 font-display"
            title={t("studio.header.whatsappTitle")}
            aria-label={t("studio.header.whatsapp")}
          >
            <BrandIcon brand="whatsapp" className="h-4 w-4 md:h-3.5 md:w-3.5" />
            <span className="hidden sm:inline">
              {t("studio.header.whatsapp")}
            </span>
          </button>
        )}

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
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition-all hover:brightness-110 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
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
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-input)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] cursor-not-allowed"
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
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-accent)] transition-all hover:brightness-110 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                >
                  <Download
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="whitespace-nowrap">{availText}</span>
                </button>
              );
            }

            return null;
          })()}

        {/* Settings button (phones reach it through "Mais") */}
        <button
          type="button"
          onClick={() => onTabChange("settings")}
          aria-label={tr("nav.settings", "Configurações", "Settings")}
          aria-current={activeTab === "settings" ? "page" : undefined}
          title={tr("nav.settings", "Configurações", "Settings")}
          className={cn(
            "hidden md:flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]",
            activeTab === "settings"
              ? "border-[var(--color-border-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
              : "border-[var(--color-border)] bg-[var(--color-bg-input)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]",
          )}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
