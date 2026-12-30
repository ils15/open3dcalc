import React, { useState, useMemo } from "react";
import {
  Package,
  Plus,
  Edit2,
  Trash2,
  Download,
  AlertTriangle,
  ShoppingBag,
  DollarSign,
  TrendingUp,
  List,
  LayoutGrid,
  Sparkles,
  Layers,
  Calculator,
  FileText,
  Eye,
  Check,
  Store,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  useProductInventory,
  isBelowCost,
  exportProductsCSV,
} from "@/shared/stores/productInventory";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useCatalogStore } from "@/shared/stores/catalogStore";
import { compareMarketplaceProfits } from "@/shared/lib/compareMarketplaces";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useIsDemoMode } from "@/shared/hooks/useDemoMode";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import { downloadBlob } from "@/shared/lib/download";
import type { Product, ProductFormData } from "@/shared/types";
import confetti from "canvas-confetti";
import { Tab } from "@/shared/components/AppShell/tabs";
import { useWorkspaceContainerClass } from "./workspaceWidth";
import { useEscapeKey } from "./useEscapeKey";
import { StudioKpiStrip, type StudioKpiItem } from "./StudioKpiStrip";
import { StudioViewToolbar } from "./StudioViewToolbar";
import { StudioSplitInspector } from "./StudioSplitInspector";
import type { StudioQuoteModalSeed } from "./StudioQuoteModal";

interface StudioProductsViewProps {
  onTabChange?: (tab: Tab) => void;
  onOpenQuoteModal?: (seed?: StudioQuoteModalSeed) => void;
}

export const StudioProductsView: React.FC<StudioProductsViewProps> = ({
  onTabChange,
  onOpenQuoteModal,
}) => {
  const { t } = useTranslation();
  const containerClass = useWorkspaceContainerClass();
  const isDemoMode = useIsDemoMode();
  const { format: formatCurrency, symbol: currencySymbol } = useCurrency();
  const products = useProductInventory((s) => s.products);
  const addProduct = useProductInventory((s) => s.addProduct);
  const updateProduct = useProductInventory((s) => s.updateProduct);
  const removeProduct = useProductInventory((s) => s.removeProduct);
  const markSold = useProductInventory((s) => s.markSold);
  const setCalcActiveTab = useCalculatorStore((s) => s.setActiveTab);
  const setCalcProductName = useCalculatorStore((s) => s.setProductName);
  const setFdmMaterial = useCalculatorStore((s) => s.setFdmMaterial);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "available" | "sold"
  >("all");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const isDesktopTableViewport = useMediaQuery("(min-width: 768px)");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    null,
  );

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form input states
  const [name, setName] = useState("");
  const [weightGrams, setWeightGrams] = useState<number | "">("");
  const [filamentType, setFilamentType] = useState("PLA");
  const [costPrice, setCostPrice] = useState<number | "">("");
  const [salePrice, setSalePrice] = useState<number | "">("");

  useEscapeKey(isFormOpen || confirmDeleteId !== null, () => {
    if (confirmDeleteId !== null) setConfirmDeleteId(null);
    else setIsFormOpen(false);
  });

  // Filtered products
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === "sold" && !p.sold) return false;
      if (statusFilter === "available" && p.sold) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.filamentType && p.filamentType.toLowerCase().includes(q))
      );
    });
  }, [products, search, statusFilter]);

  const selectedProduct = useMemo(
    () => filteredProducts.find((p) => p.id === selectedProductId) ?? null,
    [filteredProducts, selectedProductId],
  );

  const catalogMarketplaces = useCatalogStore((s) => s.marketplaces);
  const fdmTaxPercent = useCalculatorStore((s) => s.fdmSales.taxPercent);
  const [inlineMarkupOverride, setInlineMarkupOverride] = useState<{
    productId: string;
    value: string;
  } | null>(null);
  const [inlineSavedProductId, setInlineSavedProductId] = useState<
    string | null
  >(null);

  const defaultMarkupString = useMemo(() => {
    if (!selectedProduct) return "100";
    const currentMarkup =
      selectedProduct.costPrice > 0
        ? Math.round(
            ((selectedProduct.salePrice - selectedProduct.costPrice) /
              selectedProduct.costPrice) *
              100,
          )
        : 100;
    return String(currentMarkup);
  }, [selectedProduct]);

  const inlineMarkupInput =
    selectedProduct && inlineMarkupOverride?.productId === selectedProduct.id
      ? inlineMarkupOverride.value
      : defaultMarkupString;

  const setInlineMarkupInput = (value: string) => {
    if (!selectedProduct) return;
    setInlineMarkupOverride({ productId: selectedProduct.id, value });
  };

  const inlineSavedNotice =
    selectedProduct !== null && inlineSavedProductId === selectedProduct.id;

  const parsedInlineMarkup = Number.isFinite(Number(inlineMarkupInput))
    ? Number(inlineMarkupInput)
    : 0;

  const previewSalePrice = selectedProduct
    ? Number(
        (selectedProduct.costPrice * (1 + parsedInlineMarkup / 100)).toFixed(2),
      )
    : 0;
  const previewProfit = selectedProduct
    ? Number((previewSalePrice - selectedProduct.costPrice).toFixed(2))
    : 0;

  const channelComparison = useMemo(() => {
    if (!selectedProduct || selectedProduct.costPrice <= 0) return [];
    return compareMarketplaceProfits({
      totalCost: selectedProduct.costPrice,
      marginPercent: Math.max(0, parsedInlineMarkup),
      taxPercent: fdmTaxPercent,
      marketplaces:
        catalogMarketplaces.length > 0 ? catalogMarketplaces : undefined,
    })
      .filter((row) => row.isValid)
      .slice(0, 4);
  }, [selectedProduct, parsedInlineMarkup, fdmTaxPercent, catalogMarketplaces]);

  // KPIs
  const totalProducts = products.length;
  const availableProducts = products.filter((p) => !p.sold);
  const soldProducts = products.filter((p) => p.sold);

  const stockCostValue = availableProducts.reduce(
    (acc, p) => acc + (p.costPrice || 0),
    0,
  );
  const potentialRevenue = availableProducts.reduce(
    (acc, p) => acc + (p.salePrice || 0),
    0,
  );
  const projectedProfit = potentialRevenue - stockCostValue;
  const avgMargin =
    stockCostValue > 0
      ? Math.round((projectedProfit / stockCostValue) * 100)
      : 0;

  const kpiItems: StudioKpiItem[] = [
    {
      id: "total-products",
      label: t("studio.products.kpiTotal"),
      value: totalProducts,
      unit: t("studio.products.kpiItemsUnit", { count: totalProducts }),
      subtitle: t("studio.products.kpiTotalSub", {
        available: availableProducts.length,
        sold: soldProducts.length,
      }),
      icon: <Package className="w-4 h-4 text-accent" />,
    },
    {
      id: "potential-revenue",
      label: t("studio.products.kpiRevenue"),
      value: formatCurrency(potentialRevenue),
      subtitle: t("studio.products.kpiRevenueSub"),
      icon: <DollarSign className="w-4 h-4 text-positive" />,
      tone: "positive",
    },
    {
      id: "stock-cost",
      label: t("studio.products.kpiCost"),
      value: formatCurrency(stockCostValue),
      subtitle: t("studio.products.kpiCostSub"),
      icon: <Layers className="w-4 h-4 text-accent" />,
    },
    {
      id: "projected-profit",
      label: t("studio.products.kpiProfit"),
      value: formatCurrency(projectedProfit),
      subtitle: t("studio.products.kpiProfitSub", { percent: avgMargin }),
      icon: <TrendingUp className="w-4 h-4 text-accent" />,
      tone: "accent",
    },
  ];

  // Open modal handlers
  const openCreateModal = () => {
    setEditingProduct(null);
    setName("");
    setWeightGrams(100);
    setFilamentType("PLA");
    setCostPrice("");
    setSalePrice("");
    setIsFormOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setWeightGrams(p.weightGrams);
    setFilamentType(p.filamentType || "PLA");
    setCostPrice(p.costPrice);
    setSalePrice(p.salePrice);
    setIsFormOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length < 2) return;

    const payload: ProductFormData = {
      name: name.trim(),
      weightGrams: Number(weightGrams) || 0,
      filamentType: filamentType.trim() || "PLA",
      costPrice: Number(costPrice) || 0,
      salePrice: Number(salePrice) || 0,
    };

    if (editingProduct) {
      updateProduct(editingProduct.id, payload);
    } else {
      addProduct(payload);
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
    }

    setIsFormOpen(false);
    setEditingProduct(null);
  };

  const handleExportCsv = () => {
    downloadBlob(
      new Blob([exportProductsCSV()], { type: "text/csv;charset=utf-8" }),
      "catalogo_produtos_3d.csv",
    );
  };

  const handleSimulateInCalculator = (product: Product) => {
    const currentFdm = useCalculatorStore.getState().fdmMaterial;
    setCalcActiveTab("fdm");
    setCalcProductName(product.name);
    setFdmMaterial({
      ...currentFdm,
      type: product.filamentType || "PLA",
      weightUsed: product.weightGrams > 0 ? product.weightGrams : 50,
    });
    onTabChange?.("calculator");
  };

  const handleCreateQuoteFromProduct = (product: Product) => {
    onOpenQuoteModal?.({
      projectName: product.name,
      material: product.filamentType || "PLA",
      weightGrams: product.weightGrams,
      totalCost: product.costPrice,
      sellPrice: product.salePrice,
      profit: product.salePrice - product.costPrice,
    });
  };

  // Real-time calculation in modal
  const formCostNum = Number(costPrice) || 0;
  const formSaleNum = Number(salePrice) || 0;
  const formProfit = formSaleNum - formCostNum;
  const formMargin =
    formCostNum > 0
      ? Math.round((formProfit / formCostNum) * 100)
      : formSaleNum > 0
        ? 100
        : 0;
  const formIsBelowCost = formSaleNum < formCostNum;

  const selectedProfit = selectedProduct
    ? selectedProduct.salePrice - selectedProduct.costPrice
    : 0;
  const selectedMargin =
    selectedProduct && selectedProduct.costPrice > 0
      ? Math.round((selectedProfit / selectedProduct.costPrice) * 100)
      : selectedProduct && selectedProduct.salePrice > 0
        ? 100
        : 0;

  return (
    <div
      className={`flex flex-col gap-6 text-text-primary ${containerClass} pb-20`}
    >
      <StudioKpiStrip items={kpiItems} />

      <StudioViewToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("studio.products.searchPlaceholder")}
        filters={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", t("studio.products.filterAll"), products.length],
                  [
                    "available",
                    t("studio.products.filterAvailable"),
                    availableProducts.length,
                  ],
                  [
                    "sold",
                    t("studio.products.filterSold"),
                    soldProducts.length,
                  ],
                ] as const
              ).map(([st, label, count]) => {
                const isActive = statusFilter === st;

                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                      isActive
                        ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                        : "bg-surface-sunken text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
                    }`}
                  >
                    <span>{label}</span>
                    <span className="text-[10px] tabular-nums px-1.5 py-0.2 rounded bg-surface-raised/60">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center bg-surface-sunken border border-border-subtle rounded-xl p-0.5 shrink-0 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`flex min-h-11 items-center gap-1.5 px-3 py-1 rounded-lg transition-all font-semibold ${
                  viewMode === "list"
                    ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
                title={t("studio.products.listViewTitle")}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {t("studio.products.list")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`flex min-h-11 items-center gap-1.5 px-3 py-1 rounded-lg transition-all font-semibold ${
                  viewMode === "grid"
                    ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
                title={t("studio.products.gridViewTitle")}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {t("studio.products.cards")}
                </span>
              </button>
            </div>
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary border border-border-subtle text-xs font-semibold transition-all"
              title={t("studio.products.exportTitle")}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {t("studio.products.exportCsv")}
              </span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="flex min-h-11 items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md font-display"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("studio.products.newProduct")}</span>
            </button>
          </>
        }
      />

      {/* Products Content */}
      {filteredProducts.length === 0 ? (
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-12 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-accent-subtle border border-accent/20 flex items-center justify-center text-accent mb-3">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-text-primary mb-1">
            {t("studio.products.emptyTitle")}
          </h3>
          <p className="text-xs text-text-secondary max-w-sm mb-4">
            {search || statusFilter !== "all"
              ? t("studio.products.emptyFiltered")
              : t("studio.products.emptyHint")}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openCreateModal}
              className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md font-display"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("studio.products.addFirst")}</span>
            </button>
            {!isDemoMode && (
              <button
                type="button"
                onClick={() => useDemoModeStore.getState().enter()}
                className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-lg bg-surface-raised hover:bg-surface-overlay border border-accent/40 text-accent text-xs font-semibold transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span>{t("studio.products.loadDemo")}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <StudioSplitInspector
          isOpen={selectedProduct !== null}
          onClose={() => setSelectedProductId(null)}
          title={selectedProduct?.name || t("studio.products.product")}
          subtitle={
            selectedProduct
              ? `${selectedProduct.filamentType || "PLA"} • ${selectedProduct.weightGrams}g`
              : undefined
          }
          badge={
            selectedProduct ? (
              <span
                className={`inline-block px-2 py-0.5 rounded-full tabular-nums text-[10px] font-bold border ${
                  selectedProduct.sold
                    ? "bg-surface-sunken text-text-secondary border-border-subtle"
                    : "bg-positive-subtle text-positive border-positive/40"
                }`}
              >
                {selectedProduct.sold
                  ? t("studio.products.sold")
                  : t("studio.products.available")}
              </span>
            ) : null
          }
          inspectorContent={
            selectedProduct ? (
              <>
                <div className="grid grid-cols-2 gap-2.5 bg-surface-sunken border border-border-subtle rounded-xl p-3">
                  <div>
                    <span className="text-[10px] uppercase text-text-muted block">
                      {t("studio.products.factoryCost")}
                    </span>
                    <span className="text-sm font-bold text-text-primary tabular-nums">
                      {formatCurrency(selectedProduct.costPrice)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase text-text-muted block">
                      {t("studio.products.salePriceShort")}
                    </span>
                    <span className="text-base font-extrabold text-positive tabular-nums">
                      {formatCurrency(selectedProduct.salePrice)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-text-muted block">
                      {t("studio.products.netProfit")}
                    </span>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        selectedProfit >= 0 ? "text-positive" : "text-critical"
                      }`}
                    >
                      {selectedProfit >= 0 ? "+" : ""}
                      {formatCurrency(selectedProfit)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase text-text-muted block">
                      {t("studio.products.margin")}
                    </span>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        selectedMargin >= 0 ? "text-accent" : "text-critical"
                      }`}
                    >
                      {selectedMargin >= 0
                        ? `+${selectedMargin}%`
                        : `${selectedMargin}%`}
                    </span>
                  </div>
                </div>

                {isBelowCost(selectedProduct) ? (
                  <div className="flex items-center gap-2 text-xs text-warning bg-warning-subtle border border-warning/30 rounded-xl p-3">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{t("studio.products.belowCostRegistered")}</span>
                  </div>
                ) : null}

                {/* Inline Markup & Price Editor */}
                <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-text-muted font-bold">
                      {t("studio.products.quickMarkup")}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        markSold(selectedProduct.id, !selectedProduct.sold)
                      }
                      className="px-2 py-0.5 rounded-md border border-border-subtle bg-surface-raised hover:bg-surface-overlay text-[10px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                    >
                      {selectedProduct.sold
                        ? t("studio.products.markAvailable")
                        : t("studio.products.markSold")}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[30, 50, 80, 100, 150].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setInlineMarkupInput(String(pct))}
                        className={`px-2 py-1 rounded-lg tabular-nums text-[10px] font-bold border transition-colors ${
                          Math.round(parsedInlineMarkup) === pct
                            ? "border-accent bg-accent-subtle text-accent"
                            : "border-border-subtle bg-surface-raised text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        +{pct}%
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="number"
                        step="5"
                        aria-label={t("studio.products.inlineMarkup")}
                        value={inlineMarkupInput}
                        onChange={(e) => setInlineMarkupInput(e.target.value)}
                        className="w-full bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5 pr-7 text-xs tabular-nums font-bold text-text-primary outline-none focus:border-accent"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] tabular-nums text-text-muted">
                        %
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updateProduct(selectedProduct.id, {
                          salePrice: Math.max(0, previewSalePrice),
                        });
                        setInlineSavedProductId(selectedProduct.id);
                        setTimeout(() => setInlineSavedProductId(null), 2000);
                      }}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[var(--color-accent-fill)] px-3 py-1.5 text-[11px] font-bold text-[var(--color-accent-fill-fg)] hover:brightness-110 transition-all font-display"
                    >
                      {inlineSavedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t("studio.products.applied")}</span>
                        </>
                      ) : (
                        <span>
                          {t("studio.products.apply", {
                            price: formatCurrency(previewSalePrice),
                          })}
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] tabular-nums text-text-secondary pt-1 border-t border-border-subtle">
                    <span>{t("studio.products.projectedProfit")}</span>
                    <span
                      className={
                        previewProfit >= 0
                          ? "text-positive font-bold"
                          : "text-critical font-bold"
                      }
                    >
                      {previewProfit >= 0 ? "+" : ""}
                      {formatCurrency(previewProfit)}
                    </span>
                  </div>
                </div>

                {/* Channel Profit Simulation */}
                {channelComparison.length > 0 && (
                  <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-text-muted font-bold">
                        <Store className="w-3 h-3 text-accent" />
                        {t("studio.products.channelSimulation", {
                          percent: Math.max(0, parsedInlineMarkup),
                        })}
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {channelComparison.map((row, idx) => (
                        <li
                          key={row.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-raised px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            {idx === 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-positive-subtle text-positive tabular-nums text-[9px] font-bold shrink-0">
                                TOP
                              </span>
                            )}
                            <span className="truncate font-semibold text-text-primary">
                              {row.name}
                            </span>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <div className="font-bold text-text-primary">
                              {formatCurrency(row.sellPrice)}
                            </div>
                            <div
                              className={`text-[10px] ${
                                row.netProfit >= 0
                                  ? "text-positive"
                                  : "text-critical"
                              }`}
                            >
                              {row.netProfit >= 0 ? "+" : ""}
                              {t("studio.products.netAmount", {
                                value: formatCurrency(row.netProfit),
                              })}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : null
          }
          footer={
            selectedProduct ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSimulateInCalculator(selectedProduct)}
                  className="flex-1 flex min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:brightness-110 text-[var(--color-accent-fill-fg)] font-bold text-xs transition-all font-display"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{t("studio.products.simulate")}</span>
                </button>
                {onOpenQuoteModal ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleCreateQuoteFromProduct(selectedProduct)
                    }
                    className="flex min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-border-subtle text-accent font-semibold text-xs transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t("studio.products.generateQuote")}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => openEditModal(selectedProduct)}
                  className="flex min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-sunken hover:bg-surface-overlay border border-border-subtle text-text-primary font-semibold text-xs transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{t("studio.products.edit")}</span>
                </button>
              </>
            ) : null
          }
        >
          {viewMode === "list" && isDesktopTableViewport ? (
            <div className="hidden md:block bg-surface-raised border border-border-subtle rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle bg-surface-sunken text-[10px] uppercase tracking-wider text-text-secondary">
                      <th className="py-3.5 px-4 font-bold text-center w-16">
                        {t("studio.products.colStatus")}
                      </th>
                      <th className="py-3.5 px-4 font-bold">
                        {t("studio.products.colName")}
                      </th>
                      <th className="py-3.5 px-4 font-bold">
                        {t("studio.products.colMaterial")}
                      </th>
                      <th className="py-3.5 px-4 font-bold">
                        {t("studio.products.colWeight")}
                      </th>
                      <th className="py-3.5 px-4 font-bold text-right">
                        {t("studio.products.colCost")}
                      </th>
                      <th className="py-3.5 px-4 font-bold text-right">
                        {t("studio.products.colPrice")}
                      </th>
                      <th className="py-3.5 px-4 font-bold text-right">
                        {t("studio.products.colProfit")}
                      </th>
                      <th className="py-3.5 px-4 font-bold text-right">
                        {t("studio.products.colActions")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredProducts.map((p) => {
                      const belowCost = isBelowCost(p);
                      const profitVal = p.salePrice - p.costPrice;
                      const marginPct =
                        p.costPrice > 0
                          ? Math.round((profitVal / p.costPrice) * 100)
                          : p.salePrice > 0
                            ? 100
                            : 0;
                      const isSelected = selectedProduct?.id === p.id;

                      return (
                        <tr
                          key={p.id}
                          onClick={() =>
                            setSelectedProductId((prev) =>
                              prev === p.id ? null : p.id,
                            )
                          }
                          className={`cursor-pointer transition-colors group ${
                            isSelected
                              ? "bg-accent-subtle/30"
                              : "hover:bg-surface-overlay/50"
                          } ${p.sold ? "opacity-75" : ""}`}
                        >
                          <td
                            className="py-3.5 px-4 text-center whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={p.sold}
                                onChange={(e) =>
                                  markSold(p.id, e.target.checked)
                                }
                                className="sr-only"
                              />
                              <span
                                className={`px-2 py-0.5 rounded-full tabular-nums text-[9px] font-bold border transition-colors ${
                                  p.sold
                                    ? "bg-surface-sunken text-text-secondary border-border-subtle"
                                    : "bg-positive-subtle text-positive border-positive/40"
                                }`}
                              >
                                {p.sold
                                  ? t("studio.products.sold")
                                  : t("studio.products.available")}
                              </span>
                            </label>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-text-primary group-hover:text-accent transition-colors">
                                {p.name}
                              </span>
                              {belowCost && (
                                <span
                                  title={t("studio.products.belowCostAlert")}
                                  className="text-warning bg-warning-subtle border border-warning/30 px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1"
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span className="tabular-nums text-[9px]">
                                    {t("studio.products.belowCost")}
                                  </span>
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md bg-surface-overlay border border-border-subtle text-[11px] text-text-secondary tabular-nums">
                              {p.filamentType || "PLA"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-text-secondary">
                            {p.weightGrams} g
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-right tabular-nums text-text-secondary">
                            {formatCurrency(p.costPrice)}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-right tabular-nums font-bold text-positive text-sm">
                            {formatCurrency(p.salePrice)}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-right">
                            <div className="flex flex-col items-end">
                              <span
                                className={`tabular-nums font-bold text-xs ${
                                  profitVal >= 0
                                    ? "text-positive"
                                    : "text-critical"
                                }`}
                              >
                                {profitVal >= 0 ? "+" : ""}
                                {formatCurrency(profitVal)}
                              </span>
                              <span
                                className={`text-[10px] tabular-nums ${
                                  marginPct >= 0
                                    ? "text-text-secondary"
                                    : "text-critical"
                                }`}
                              >
                                {marginPct >= 0
                                  ? `+${marginPct}%`
                                  : `${marginPct}%`}
                              </span>
                            </div>
                          </td>

                          <td
                            className="py-3.5 px-4 whitespace-nowrap text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSimulateInCalculator(p)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-accent-subtle hover:brightness-110 text-accent border border-accent/30 transition-all"
                                title={t("studio.products.simulate")}
                                aria-label={t("studio.products.simulateAria", {
                                  name: p.name,
                                })}
                              >
                                <Calculator className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary border border-border-subtle transition-colors"
                                title={t("studio.products.editTitle")}
                                aria-label={t("studio.products.editAria", {
                                  name: p.name,
                                })}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-critical-subtle text-text-secondary hover:text-critical border border-border-subtle hover:border-critical/30 transition-colors"
                                title={t("studio.products.deleteTitle")}
                                aria-label={t("studio.products.deleteAria", {
                                  name: p.name,
                                })}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                selectedProduct
                  ? "xl:grid-cols-2 2xl:grid-cols-3"
                  : "xl:grid-cols-3 2xl:grid-cols-4"
              } gap-4`}
            >
              {filteredProducts.map((p) => {
                const belowCost = isBelowCost(p);
                const profitVal = p.salePrice - p.costPrice;
                const marginPct =
                  p.costPrice > 0
                    ? Math.round((profitVal / p.costPrice) * 100)
                    : p.salePrice > 0
                      ? 100
                      : 0;
                const isSelected = selectedProduct?.id === p.id;

                return (
                  <div
                    key={p.id}
                    onClick={() =>
                      setSelectedProductId((prev) =>
                        prev === p.id ? null : p.id,
                      )
                    }
                    className={`cursor-pointer bg-surface-raised hover:bg-surface-overlay/50 border rounded-2xl p-4 flex flex-col justify-between gap-4 transition-all group relative ${
                      isSelected
                        ? "border-accent ring-1 ring-accent/30"
                        : "border-border-subtle hover:border-border"
                    } ${p.sold ? "opacity-80" : ""}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 rounded-md bg-surface-overlay border border-border-subtle text-[10px] text-text-secondary tabular-nums">
                          {p.filamentType || "PLA"} • {p.weightGrams}g
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            markSold(p.id, !p.sold);
                          }}
                          className={`text-[9px] uppercase px-2 py-0.5 rounded-full font-bold border transition-colors ${
                            p.sold
                              ? "bg-surface-sunken text-text-secondary border-border-subtle"
                              : "bg-positive-subtle text-positive border-positive/40"
                          }`}
                        >
                          {p.sold
                            ? t("studio.products.sold")
                            : t("studio.products.available")}
                        </button>
                      </div>

                      <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors line-clamp-1">
                        {p.name}
                      </h3>

                      {belowCost && (
                        <div className="flex items-center gap-1.5 text-xs text-warning bg-warning-subtle border border-warning/30 rounded-lg p-2 mt-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span className="text-[11px] font-medium">
                            {t("studio.products.belowCostShort")}
                          </span>
                        </div>
                      )}

                      <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 mt-3 space-y-1.5 tabular-nums text-xs">
                        <div className="flex items-center justify-between text-text-secondary">
                          <span>{t("studio.products.manufacturingCost")}</span>
                          <span>{formatCurrency(p.costPrice)}</span>
                        </div>
                        <div className="flex items-center justify-between text-text-secondary">
                          <span>{t("studio.products.netProfitColon")}</span>
                          <span
                            className={
                              profitVal >= 0
                                ? "text-accent font-bold"
                                : "text-critical font-bold"
                            }
                          >
                            {profitVal >= 0 ? "+" : ""}
                            {formatCurrency(profitVal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-text-secondary">
                          <span>{t("studio.products.marginColon")}</span>
                          <span
                            className={
                              marginPct >= 0 ? "text-positive" : "text-critical"
                            }
                          >
                            {marginPct >= 0
                              ? `+${marginPct}%`
                              : `${marginPct}%`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t border-border-subtle flex items-center justify-between"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div>
                        <span className="text-[9px] uppercase text-text-muted block">
                          {t("studio.products.salePriceUpper")}
                        </span>
                        <span className="text-base font-extrabold text-positive tabular-nums">
                          {formatCurrency(p.salePrice)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSimulateInCalculator(p)}
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-accent-subtle hover:brightness-110 text-accent border border-accent/30 transition-all"
                          title={t("studio.products.simulate")}
                          aria-label={t("studio.products.simulateAria", {
                            name: p.name,
                          })}
                        >
                          <Calculator className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setSelectedProductId((prev) =>
                              prev === p.id ? null : p.id,
                            )
                          }
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary border border-border-subtle transition-colors"
                          title={t("studio.products.inspectTitle")}
                          aria-label={t("studio.products.inspectAria", {
                            name: p.name,
                          })}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-surface-overlay text-text-secondary hover:text-text-primary border border-border-subtle transition-colors"
                          title={t("studio.products.editTitle")}
                          aria-label={t("studio.products.editAria", {
                            name: p.name,
                          })}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="flex min-h-11 min-w-11 items-center justify-center p-1.5 rounded-lg bg-surface-sunken hover:bg-critical-subtle text-text-secondary hover:text-critical border border-border-subtle hover:border-critical/30 transition-colors"
                          title={t("studio.products.deleteTitle")}
                          aria-label={t("studio.products.deleteAria", {
                            name: p.name,
                          })}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </StudioSplitInspector>
      )}

      {/* Create / Edit Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-product-form-title"
            className="bg-surface-raised border border-border-subtle rounded-2xl max-w-lg w-full p-6 shadow-2xl flex flex-col gap-4 text-text-secondary animate-scale-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
              <div>
                <h3
                  id="studio-product-form-title"
                  className="text-base font-bold text-text-primary flex items-center gap-2"
                >
                  <Package className="w-4 h-4 text-accent" />
                  {editingProduct
                    ? t("studio.products.formEditTitle")
                    : t("studio.products.formNewTitle")}
                </h3>
                <span className="text-xs text-text-secondary">
                  {t("studio.products.formSubtitle")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-text-secondary hover:text-text-primary p-1"
                aria-label={t("studio.products.close")}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleSaveProduct}
              className="flex flex-col gap-3.5"
            >
              <div>
                <label className="text-[10px] text-text-secondary uppercase block mb-1">
                  {t("studio.products.nameLabel")}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("studio.products.namePlaceholder")}
                  className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none focus:border-accent font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.products.materialLabel")}
                  </label>
                  <input
                    type="text"
                    value={filamentType}
                    onChange={(e) => setFilamentType(e.target.value)}
                    placeholder={t("studio.products.materialPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.products.weightLabel")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={weightGrams}
                    onChange={(e) =>
                      setWeightGrams(
                        e.target.value === "" ? "" : Number(e.target.value),
                      )
                    }
                    placeholder={t("studio.products.weightPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.products.costLabel", { symbol: currencySymbol })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={costPrice}
                    onChange={(e) =>
                      setCostPrice(
                        e.target.value === "" ? "" : Number(e.target.value),
                      )
                    }
                    placeholder={t("studio.products.costPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-primary outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-text-secondary uppercase block mb-1">
                    {t("studio.products.priceLabel", {
                      symbol: currencySymbol,
                    })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={salePrice}
                    onChange={(e) =>
                      setSalePrice(
                        e.target.value === "" ? "" : Number(e.target.value),
                      )
                    }
                    placeholder={t("studio.products.pricePlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-xs outline-none focus:border-accent font-bold text-positive"
                  />
                </div>
              </div>

              {/* Real-time Profit Simulation Box */}
              <div className="bg-surface-sunken border border-border-subtle p-3 rounded-xl flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] uppercase text-text-secondary block">
                    {t("studio.products.projectedProfitUpper")}
                  </span>
                  <span
                    className={`text-base font-extrabold tabular-nums ${formProfit >= 0 ? "text-accent" : "text-critical"}`}
                  >
                    {formProfit >= 0 ? "+" : ""}
                    {formatCurrency(formProfit)}
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase text-text-secondary block">
                    {t("studio.products.marginUpper")}
                  </span>
                  <span
                    className={`text-base font-extrabold tabular-nums ${formMargin >= 0 ? "text-positive" : "text-critical"}`}
                  >
                    +{formMargin}%
                  </span>
                </div>
              </div>

              {formIsBelowCost && (
                <div className="flex items-center gap-1.5 text-xs text-warning bg-warning-subtle border border-warning/30 rounded-xl p-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-medium">
                    {t("studio.products.belowCostWarning")}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="min-h-11 px-4 py-2 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
                >
                  {t("studio.products.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={!name.trim()}
                  className="min-h-11 px-5 py-2 rounded-lg text-xs font-bold bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] shadow-md disabled:opacity-40 transition-colors font-display"
                >
                  {editingProduct
                    ? t("studio.products.saveChanges")
                    : t("studio.products.addProduct")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="studio-product-delete-title"
            className="bg-surface-raised border border-border-subtle rounded-2xl max-w-sm w-full p-5 shadow-2xl flex flex-col gap-3 text-text-secondary"
          >
            <h4
              id="studio-product-delete-title"
              className="text-sm font-bold text-text-primary"
            >
              {t("studio.products.confirmTitle")}
            </h4>
            <p className="text-xs text-text-secondary">
              {t("studio.products.confirmBody")}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-11 px-3 py-1.5 rounded-lg text-xs text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
              >
                {t("studio.products.cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDeleteId) {
                    removeProduct(confirmDeleteId);
                    if (selectedProductId === confirmDeleteId) {
                      setSelectedProductId(null);
                    }
                  }
                  setConfirmDeleteId(null);
                }}
                className="min-h-11 px-4 py-1.5 rounded-lg text-xs font-bold bg-critical hover:ring-2 hover:ring-critical/40 text-text-inverse"
              >
                {t("studio.products.delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
