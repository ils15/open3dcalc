import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Search,
  Calculator,
  BarChart3,
  Warehouse,
  Spool,
  Store,
  FileText,
  Clock,
  Users,
  Package,
  Grid3x3,
  BookOpen,
  ShieldCheck,
  Factory,
  Layers,
  LayoutGrid,
  ListOrdered,
  Printer,
  FlaskConical,
  Maximize,
  Sun,
  Moon,
  Globe,
  Keyboard,
  CornerDownLeft,
  Check,
  X,
  Monitor,
  Settings,
} from "lucide-react";
import { BrandIcon } from "@/shared/components/BrandIcon";
import { Tab } from "@/shared/components/AppShell/tabs";
import { isBetaChannel } from "@/shared/config/betaChannel";
import {
  useLayoutStore,
  type LayoutMode,
  type WorkspaceWidth,
} from "@/shared/stores/layoutStore";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useSafeStudioTheme } from "./useSafeStudioTheme";

export interface StudioCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  onOpenQuoteModal: () => void;
  onOpenWhatsAppModal: () => void;
  onOpenMiniDash: () => void;
  onToggleFocusMode: () => void;
  onOpenShortcuts: () => void;
}

interface CommandItem {
  id: string;
  group: "nav" | "calc" | "actions";
  label: string;
  hint?: string;
  keywords: string;
  icon: React.ReactElement;
  shortcut?: string;
  isActive?: boolean;
  onSelect: () => void;
}

export const StudioCommandPalette: React.FC<StudioCommandPaletteProps> = (
  props,
) => {
  if (!props.isOpen) return null;
  return <StudioCommandPaletteDialog {...props} />;
};

const StudioCommandPaletteDialog: React.FC<StudioCommandPaletteProps> = ({
  onClose,
  activeTab,
  onTabChange,
  onOpenQuoteModal,
  onOpenWhatsAppModal,
  onOpenMiniDash,
  onToggleFocusMode,
  onOpenShortcuts,
}) => {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));
  const { theme, toggleTheme } = useSafeStudioTheme();
  const layoutMode = useLayoutStore((s) => s.layoutMode);
  const setLayoutMode = useLayoutStore((s) => s.setLayoutMode);
  const workspaceWidth = useLayoutStore((s) => s.workspaceWidth ?? "standard");
  const setWorkspaceWidth = useLayoutStore((s) => s.setWorkspaceWidth);
  const calcTech = useCalculatorStore((s) => s.activeTab);
  const setCalcTech = useCalculatorStore((s) => s.setActiveTab);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const items = useMemo<CommandItem[]>(() => {
    const goTab = (tab: Tab) => {
      onTabChange(tab);
      onClose();
    };
    const switchMode = (mode: LayoutMode) => {
      onTabChange("calculator");
      setLayoutMode(mode);
      onClose();
    };
    const switchTech = (tech: "fdm" | "resin") => {
      onTabChange("calculator");
      setCalcTech(tech);
      onClose();
    };

    const navItems: CommandItem[] = [
      {
        id: "nav-calculator",
        group: "nav",
        label: t("studio.calcTitle"),
        hint: t("studio.palette.navCalculatorHint"),
        keywords:
          "calculadora calculo preco custo peca 3d calculator pricing cost price part",
        icon: <Calculator className="w-4 h-4 text-accent" />,
        shortcut: "1",
        isActive: activeTab === "calculator",
        onSelect: () => goTab("calculator"),
      },
      {
        id: "nav-dashboard",
        group: "nav",
        label: t("studio.dashboardTitle"),
        hint: t("studio.palette.navDashboardHint"),
        keywords:
          "dashboard painel visao geral graficos lucro kpi overview charts profit",
        icon: <BarChart3 className="w-4 h-4 text-accent" />,
        shortcut: "2",
        isActive: activeTab === "dashboard",
        onSelect: () => goTab("dashboard"),
      },
      {
        id: "nav-catalog",
        group: "nav",
        label: t("studio.palette.navCatalog"),
        hint: t("studio.palette.navCatalogHint"),
        keywords:
          "oficina impressoras materiais cadastros workshop printers fleet materials profiles",
        icon: <Warehouse className="w-4 h-4 text-accent" />,
        shortcut: "3",
        isActive: activeTab === "catalog",
        onSelect: () => goTab("catalog"),
      },
      {
        id: "nav-inventory",
        group: "nav",
        label: t("studio.palette.navInventory"),
        hint: t("studio.palette.navInventoryHint"),
        keywords:
          "estoque carreteis filamento spool stock inventory spools filament weight",
        icon: <Spool className="w-4 h-4 text-warning" />,
        shortcut: "4",
        isActive: activeTab === "inventory",
        onSelect: () => goTab("inventory"),
      },
      {
        id: "nav-marketplace",
        group: "nav",
        label: t("studio.palette.navMarketplace"),
        hint: t("studio.palette.navMarketplaceHint"),
        keywords:
          "canais venda marketplace taxas shopee mercado livre loja sales channels fees store",
        icon: <Store className="w-4 h-4 text-positive" />,
        isActive: activeTab === "marketplace",
        onSelect: () => goTab("marketplace"),
      },
      {
        id: "nav-quotes",
        group: "nav",
        label: t("studio.palette.navQuotes"),
        hint: t("studio.palette.navQuotesHint"),
        keywords:
          "orcamentos propostas comercial vendas quotes pdf orcamento quote proposal proposals sales",
        icon: <FileText className="w-4 h-4 text-positive" />,
        isActive: activeTab === "quotes",
        onSelect: () => goTab("quotes"),
      },
      {
        id: "nav-history",
        group: "nav",
        label: t("studio.palette.navHistory"),
        hint: t("studio.palette.navHistoryHint"),
        keywords: "historico pedidos salvos history prints saved orders",
        icon: <Clock className="w-4 h-4 text-accent" />,
        isActive: activeTab === "history",
        onSelect: () => goTab("history"),
      },
      {
        id: "nav-customers",
        group: "nav",
        label: t("nav.customers"),
        hint: t("studio.palette.navCustomersHint"),
        keywords: "clientes contatos crm customers customer contacts clients",
        icon: <Users className="w-4 h-4 text-accent" />,
        isActive: activeTab === "customers",
        onSelect: () => goTab("customers"),
      },
      {
        id: "nav-products",
        group: "nav",
        label: t("studio.productsTitle"),
        hint: t("studio.palette.navProductsHint"),
        keywords: "produtos catalogo skus pecas products catalog parts",
        icon: <Package className="w-4 h-4 text-warning" />,
        isActive: activeTab === "products",
        onSelect: () => goTab("products"),
      },
      {
        id: "nav-infill",
        group: "nav",
        label: t("studio.infillTitle"),
        hint: t("studio.palette.navInfillHint"),
        keywords: "infill preenchimento densidade peso volume density weight",
        icon: <Grid3x3 className="w-4 h-4 text-accent" />,
        isActive: activeTab === "infill",
        onSelect: () => goTab("infill"),
      },
      {
        id: "nav-wiki",
        group: "nav",
        label: t("studio.wikiTitle"),
        hint: t("studio.palette.navWikiHint"),
        keywords:
          "wiki documentacao ajuda guia formulas docs documentation help guide",
        icon: <BookOpen className="w-4 h-4 text-text-secondary" />,
        isActive: activeTab === "wiki",
        onSelect: () => goTab("wiki"),
      },
      {
        id: "nav-settings",
        group: "nav",
        label: t("studio.palette.navSettings"),
        hint: t("studio.palette.navSettingsHint"),
        keywords:
          "configuracoes preferencias settings tema idioma moeda largura backup local-first theme language currency width",
        icon: <Settings className="w-4 h-4 text-accent" />,
        isActive: activeTab === "settings",
        onSelect: () => goTab("settings"),
      },
      {
        id: "nav-changelog",
        group: "nav",
        label: t("studio.changelogTitle"),
        hint: t("studio.palette.navChangelogHint"),
        keywords: "changelog novidades versao notas release notes version news",
        icon: <FileText className="w-4 h-4 text-text-secondary" />,
        isActive: activeTab === "changelog",
        onSelect: () => goTab("changelog"),
      },
    ];

    if (!isBetaChannel) {
      navItems.push({
        id: "nav-privacy",
        group: "nav",
        label: t("studio.palette.navPrivacy"),
        hint: t("studio.palette.navPrivacyHint"),
        keywords: "privacidade dados lgpd backup local privacy data storage",
        icon: <ShieldCheck className="w-4 h-4 text-positive" />,
        isActive: activeTab === "privacy",
        onSelect: () => goTab("privacy"),
      });
    }

    const calcItems: CommandItem[] = [
      {
        id: "mode-classic",
        group: "calc",
        label: t("studio.palette.modeClassic"),
        hint: t("studio.palette.modeClassicHint"),
        keywords: "modo classico classic formulario completo mode full form",
        icon: <Layers className="w-4 h-4 text-accent" />,
        isActive: activeTab === "calculator" && layoutMode === "classic",
        onSelect: () => switchMode("classic"),
      },
      {
        id: "mode-bento",
        group: "calc",
        label: t("studio.palette.modeBento"),
        hint: t("studio.palette.modeBentoHint"),
        keywords: "modo bento cards grade compacto mode grid compact",
        icon: <LayoutGrid className="w-4 h-4 text-accent" />,
        isActive: activeTab === "calculator" && layoutMode === "bento",
        onSelect: () => switchMode("bento"),
      },
      {
        id: "mode-guided",
        group: "calc",
        label: t("studio.palette.modeGuided"),
        hint: t("studio.palette.modeGuidedHint"),
        keywords: "modo guiado wizard passo a passo guided mode step by step",
        icon: <ListOrdered className="w-4 h-4 text-accent" />,
        isActive: activeTab === "calculator" && layoutMode === "guided",
        onSelect: () => switchMode("guided"),
      },
      {
        id: "mode-farm",
        group: "calc",
        label: t("studio.palette.modeFarm"),
        hint: t("studio.palette.modeFarmHint"),
        keywords:
          "modo farm frota impressoras lote prazo fleet mode batch lead time printers",
        icon: <Factory className="w-4 h-4 text-accent" />,
        isActive: activeTab === "calculator" && layoutMode === "farm",
        onSelect: () => switchMode("farm"),
      },
      {
        id: "tech-fdm",
        group: "calc",
        label: t("studio.palette.techFdm"),
        hint: t("studio.palette.techFdmHint"),
        keywords: "fdm filamento pla petg abs impressora filament printer",
        icon: <Printer className="w-4 h-4 text-accent" />,
        isActive: calcTech === "fdm",
        onSelect: () => switchTech("fdm"),
      },
      {
        id: "tech-resin",
        group: "calc",
        label: t("studio.palette.techResin"),
        hint: t("studio.palette.techResinHint"),
        keywords: "resina sla msla uv dlp resin printing",
        icon: <FlaskConical className="w-4 h-4 text-warning" />,
        isActive: calcTech === "resin",
        onSelect: () => switchTech("resin"),
      },
    ];

    const actionItems: CommandItem[] = [
      {
        id: "act-quote",
        group: "actions",
        label: t("studio.palette.actQuote"),
        hint: t("studio.palette.actQuoteHint"),
        keywords:
          "gerar emitir orcamento pdf proposta relatorio quote generate report proposal",
        icon: <FileText className="w-4 h-4 text-positive" />,
        onSelect: () => {
          onClose();
          onOpenQuoteModal();
        },
      },
      {
        id: "act-whatsapp",
        group: "actions",
        label: t("studio.palette.actWhatsapp"),
        hint: t("studio.palette.actWhatsappHint"),
        keywords:
          "whatsapp zap enviar mensagem proposta send message proposal quote",
        icon: <BrandIcon brand="whatsapp" className="w-4 h-4 text-positive" />,
        onSelect: () => {
          onClose();
          onOpenWhatsAppModal();
        },
      },
      {
        id: "act-theme",
        group: "actions",
        label:
          theme === "dark"
            ? t("studio.palette.themeLight")
            : t("studio.palette.themeDark"),
        hint: t("studio.palette.actThemeHint"),
        keywords:
          "tema modo claro escuro dark light theme aparencia mode appearance",
        icon:
          theme === "dark" ? (
            <Sun className="w-4 h-4 text-warning" />
          ) : (
            <Moon className="w-4 h-4 text-accent" />
          ),
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: "act-lang",
        group: "actions",
        label: t("studio.palette.actLang"),
        hint: t("studio.palette.actLangHint"),
        keywords: "idioma lingua portugues ingles language english pt en",
        icon: <Globe className="w-4 h-4 text-accent" />,
        onSelect: () => {
          if (typeof i18n?.changeLanguage === "function") {
            void i18n.changeLanguage(isEn ? "pt-BR" : "en-US");
          }
          onClose();
        },
      },
      {
        id: "act-minidash",
        group: "actions",
        label: t("studio.palette.actMinidash"),
        keywords: "minidash resumo rapido status summary quick",
        icon: <BarChart3 className="w-4 h-4 text-positive" />,
        shortcut: "M",
        onSelect: () => {
          onClose();
          onOpenMiniDash();
        },
      },
      {
        id: "act-width-focused",
        group: "actions",
        label: t("studio.palette.actWidthFocused"),
        hint: t("studio.palette.actWidthFocusedHint"),
        keywords:
          "largura tela monitor notebook compacto focused width alt+w display screen laptop",
        icon: <Monitor className="w-4 h-4 text-accent" />,
        shortcut: "Alt+W",
        isActive: workspaceWidth === "focused",
        onSelect: () => {
          setWorkspaceWidth("focused" as WorkspaceWidth);
          onClose();
        },
      },
      {
        id: "act-width-standard",
        group: "actions",
        label: t("studio.palette.actWidthStandard"),
        hint: t("studio.palette.actWidthStandardHint"),
        keywords:
          "largura tela monitor padrao standard width alt+w display screen balanced",
        icon: <Monitor className="w-4 h-4 text-accent" />,
        isActive: workspaceWidth === "standard",
        onSelect: () => {
          setWorkspaceWidth("standard" as WorkspaceWidth);
          onClose();
        },
      },
      {
        id: "act-width-wide",
        group: "actions",
        label: t("studio.palette.actWidthWide"),
        hint: t("studio.palette.actWidthWideHint"),
        keywords:
          "largura tela wide ultrawide tela cheia full width alt+w display screen",
        icon: <Monitor className="w-4 h-4 text-positive" />,
        isActive: workspaceWidth === "wide",
        onSelect: () => {
          setWorkspaceWidth("wide" as WorkspaceWidth);
          onClose();
        },
      },
      {
        id: "act-focus",
        group: "actions",
        label: t("studio.palette.actFocus"),
        keywords:
          "modo foco tela cheia focus maximizar mode full screen maximize",
        icon: <Maximize className="w-4 h-4 text-text-secondary" />,
        shortcut: "F",
        onSelect: () => {
          onClose();
          onToggleFocusMode();
        },
      },
      {
        id: "act-shortcuts",
        group: "actions",
        label: t("studio.palette.actShortcuts"),
        keywords: "atalhos teclado teclas shortcuts help keyboard keys",
        icon: <Keyboard className="w-4 h-4 text-text-secondary" />,
        shortcut: "?",
        onSelect: () => {
          onClose();
          onOpenShortcuts();
        },
      },
    ];

    return [...navItems, ...calcItems, ...actionItems];
  }, [
    activeTab,
    calcTech,
    i18n,
    isEn,
    layoutMode,
    t,
    workspaceWidth,
    onClose,
    onOpenMiniDash,
    onOpenQuoteModal,
    onOpenShortcuts,
    onOpenWhatsAppModal,
    onTabChange,
    onToggleFocusMode,
    setCalcTech,
    setLayoutMode,
    setWorkspaceWidth,
    theme,
    toggleTheme,
  ]);

  const filteredItems = useMemo(() => {
    const normalized = query
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!normalized) return items;
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      const haystack = `${item.label} ${item.hint ?? ""} ${item.keywords}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return tokens.every((tk) => haystack.includes(tk));
    });
  }, [items, query]);

  const safeIndex =
    filteredItems.length === 0
      ? 0
      : Math.min(selectedIndex, filteredItems.length - 1);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-cmd-index="${safeIndex}"]`,
    );
    if (typeof activeEl?.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [safeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(
        filteredItems.length === 0 ? 0 : (safeIndex + 1) % filteredItems.length,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(
        filteredItems.length === 0
          ? 0
          : (safeIndex - 1 + filteredItems.length) % filteredItems.length,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filteredItems[safeIndex];
      if (chosen) chosen.onSelect();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  const groupLabels: Record<CommandItem["group"], string> = {
    nav: t("studio.cmdGroupNav"),
    calc: t("studio.cmdGroupCalc"),
    actions: t("studio.cmdGroupActions"),
  };

  let flatCursor = -1;
  const groupsOrder: CommandItem["group"][] = ["nav", "calc", "actions"];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("studio.cmdTitle")}
      style={{ zIndex: "var(--z-dropdown)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 bg-overlay-scrim backdrop-blur-xs flex items-start justify-center pt-[10vh] px-3 sm:px-4"
    >
      <div className="w-full max-w-xl rounded-2xl border border-border-default bg-surface-overlay text-text-primary shadow-2xl overflow-hidden animate-fade-up">
        {/* Search Input Bar */}
        <div className="flex items-center gap-2.5 border-b border-border-subtle px-3.5 py-2.5 bg-surface-raised">
          <Search className="w-4 h-4 shrink-0 text-accent" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={t("studio.cmdPlaceholder")}
            aria-label={t("studio.palette.searchLabel")}
            className="flex-1 min-w-0 bg-transparent text-sm text-text-primary placeholder:text-text-muted outline-none py-1.5"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              aria-label={t("studio.common.clearSearch")}
              className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-sunken transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("studio.palette.close")}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-sunken transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <kbd className="px-1.5 py-0.5 rounded bg-surface-sunken border border-border-subtle font-mono text-[10px] font-semibold text-text-muted">
              Esc
            </kbd>
          </button>
        </div>

        {/* Results List */}
        <div
          ref={listRef}
          role="listbox"
          aria-label={t("studio.palette.available")}
          className="max-h-[60vh] overflow-y-auto p-2 space-y-2"
        >
          {filteredItems.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-text-muted">
              {t("studio.cmdEmpty")}
            </div>
          ) : (
            groupsOrder.map((grp) => {
              const groupEntries = filteredItems.filter((i) => i.group === grp);
              if (groupEntries.length === 0) return null;
              return (
                <div key={grp} className="space-y-0.5">
                  <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    {groupLabels[grp]}
                  </div>
                  {groupEntries.map((item) => {
                    flatCursor += 1;
                    const idx = flatCursor;
                    const isHighlighted = idx === safeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isHighlighted}
                        data-cmd-index={idx}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.onSelect}
                        className={`w-full min-h-11 flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          isHighlighted
                            ? "bg-[var(--color-accent-wash)] text-text-primary border border-[var(--color-border-accent)]"
                            : "text-text-secondary hover:bg-surface-raised hover:text-text-primary border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-sunken border border-border-subtle">
                            {item.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary truncate">
                              <span className="truncate">{item.label}</span>
                              {item.isActive && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-subtle px-1.5 py-0.5 text-[9px] tabular-nums font-bold text-accent border border-border-accent shrink-0">
                                  <Check className="w-2.5 h-2.5" />
                                  {t("studio.palette.active")}
                                </span>
                              )}
                            </div>
                            {item.hint && (
                              <div className="text-[11px] text-text-muted truncate">
                                {item.hint}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.shortcut && (
                            <kbd className="px-1.5 py-0.5 rounded bg-surface-sunken border border-border-subtle font-mono text-[10px] font-bold text-text-secondary">
                              {item.shortcut}
                            </kbd>
                          )}
                          {isHighlighted && (
                            <CornerDownLeft
                              className="w-3.5 h-3.5 text-accent"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-border-subtle bg-surface-raised px-3.5 py-2 text-[10px] text-text-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded bg-surface-sunken border border-border-subtle font-mono font-semibold">
                ↑↓
              </kbd>
              <span>{t("studio.cmdNavigate")}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded bg-surface-sunken border border-border-subtle font-mono font-semibold">
                ↵
              </kbd>
              <span>{t("studio.palette.select")}</span>
            </span>
          </div>
          <span className="tabular-nums font-semibold text-accent">
            Ctrl + K
          </span>
        </div>
      </div>
    </div>
  );
};
