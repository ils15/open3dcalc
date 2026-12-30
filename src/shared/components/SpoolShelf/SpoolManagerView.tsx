import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Package,
  DollarSign,
  Scale,
  Check,
  X,
  Calculator,
  AlertTriangle,
  Sparkles,
  MinusCircle,
  Store,
  Droplet,
} from "lucide-react";
import { Tab } from "@/shared/components/AppShell/tabs";
import {
  useSpoolStore,
  FilamentSpool,
  SpoolStatus,
  SpoolColorCount,
  SpoolFinish,
  SPOOL_COLOR_COUNTS,
  SPOOL_FINISHES,
  SPOOL_MATERIALS,
  MULTICOLOR_PRESETS,
  DEFAULT_SECONDARY_COLOR_2,
  DEFAULT_SECONDARY_COLOR_3,
  buildColorGradientCss,
  getSpoolColors,
  normalizeSpoolColorCount,
  remainingPct,
  isLowStockSpool,
} from "@/shared/stores/spoolStore";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { filamentBrands } from "@/shared/lib/filamentBrands";
import { useIsDemoMode } from "@/shared/hooks/useDemoMode";
import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import { useCurrency } from "@/shared/hooks/useCurrency";
import { useWorkspaceContainerClass } from "@/shared/components/studio/workspaceWidth";
import { LOW_STOCK_GRAMS, LOW_STOCK_FILTER_GRAMS } from "./SpoolCard";

interface SpoolManagerViewProps {
  onTabChange?: (tab: Tab) => void;
}

const PRESET_PALETTE = [
  { nameKey: "spoolManager.palette.pretoProfundo", hex: "#111827" },
  { nameKey: "spoolManager.palette.brancoPuro", hex: "#f8fafc" },
  { nameKey: "spoolManager.palette.cinzaEspacial", hex: "#64748b" },
  { nameKey: "spoolManager.palette.cinzaChumbo", hex: "#334155" },
  { nameKey: "spoolManager.palette.vermelhoFogo", hex: "#ef4444" },
  { nameKey: "spoolManager.palette.azulReal", hex: "#2563eb" },
  { nameKey: "spoolManager.palette.azulTurquesa", hex: "#06b6d4" },
  { nameKey: "spoolManager.palette.verdeEsmeralda", hex: "#10b981" },
  { nameKey: "spoolManager.palette.amareloOuro", hex: "#f59e0b" },
  { nameKey: "spoolManager.palette.laranjaNeon", hex: "#f97316" },
  { nameKey: "spoolManager.palette.roxoGalaxy", hex: "#8b5cf6" },
  { nameKey: "spoolManager.palette.rosaMagenta", hex: "#ec4899" },
  { nameKey: "spoolManager.palette.douradoSilk", hex: "#d97706" },
  { nameKey: "spoolManager.palette.prataMetalico", hex: "#94a3b8" },
  { nameKey: "spoolManager.palette.cobreFosco", hex: "#b45309" },
  { nameKey: "spoolManager.palette.translucidoClear", hex: "#cbd5e1" },
];

/** Valor armazenado do material → chave do rótulo exibido. */
const MATERIAL_LABEL_KEYS: Record<string, string> = {
  Todos: "spoolManager.material.all",
  "Resina Standard": "spoolManager.material.resinStandard",
  "Resina Tough": "spoolManager.material.resinTough",
  "Resina Lavável": "spoolManager.material.resinWashable",
  "Resina Castable": "spoolManager.material.resinCastable",
  Outro: "spoolManager.material.other",
};

/** Combinações com nome em português; as demais já são em inglês. */
const COMBO_LABEL_KEYS: Record<string, string> = {
  "tri-rose-blue-green": "spoolManager.combo.triRoseBlueGreen",
  "dual-blue-green": "spoolManager.combo.dualBlueGreen",
  "dual-purple-gold": "spoolManager.combo.dualPurpleGold",
  "dual-red-blue": "spoolManager.combo.dualRedBlue",
  "dual-gold-black": "spoolManager.combo.dualGoldBlack",
  "tri-red-gold-purple": "spoolManager.combo.triRedGoldPurple",
};

export const SpoolManagerView: React.FC<SpoolManagerViewProps> = ({
  onTabChange,
}) => {
  const { t } = useTranslation();
  const { symbol: currencySymbol, format: formatCurrency } = useCurrency();
  const containerClass = useWorkspaceContainerClass();
  const isDemoMode = useIsDemoMode();
  const spools = useSpoolStore((s) => s.spools);
  const addSpool = useSpoolStore((s) => s.addSpool);
  const updateSpool = useSpoolStore((s) => s.updateSpool);
  const removeSpool = useSpoolStore((s) => s.removeSpool);
  const calcStore = useCalculatorStore();

  const [categoryTab, setCategoryTab] = useState<"fdm" | "resin">("fdm");
  const isResin = (mat: string) =>
    mat.toLowerCase().includes("resina") || mat.toLowerCase().includes("resin");

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMaterial, setSelectedMaterial] = useState("Todos");
  const [selectedStatus, setSelectedStatus] = useState<"all" | SpoolStatus>(
    "all",
  );
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSpool, setEditingSpool] = useState<FilamentSpool | null>(null);

  // Form fields
  const [brand, setBrand] = useState("Bambu Lab");
  const [material, setMaterial] = useState("PLA Basic");
  const [color, setColor] = useState(() => t("spoolManager.defaultColor"));
  const [colorHex, setColorHex] = useState("#111827");
  const [colorCount, setColorCount] = useState<SpoolColorCount>(1);
  const [colorHex2, setColorHex2] = useState(DEFAULT_SECONDARY_COLOR_2);
  const [colorHex3, setColorHex3] = useState(DEFAULT_SECONDARY_COLOR_3);
  const [activeColorSlot, setActiveColorSlot] = useState<1 | 2 | 3>(1);
  const [finish, setFinish] = useState<SpoolFinish | "">("");
  const [productLine, setProductLine] = useState("");
  const [weightGrams, setWeightGrams] = useState(1000);
  const [originalWeightGrams, setOriginalWeightGrams] = useState(1000);
  const [tareGrams, setTareGrams] = useState(200);
  const [costPerKg, setCostPerKg] = useState(120);
  const [diameterMm, setDiameterMm] = useState(1.75);
  const [purchaseStore, setPurchaseStore] = useState("Shopee");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<SpoolStatus>("in_stock");

  // Inline weight deduction state
  const [deductModalSpool, setDeductModalSpool] =
    useState<FilamentSpool | null>(null);
  const [gramsToDeduct, setGramsToDeduct] = useState(50);

  const materials =
    categoryTab === "resin"
      ? [
          "Todos",
          "Resina Standard",
          "Resina Tough",
          "Resina Lavável",
          "Resina Castable",
          "Outro",
        ]
      : [
          "Todos",
          "PLA",
          "PLA+",
          "PLA Silk",
          "PLA Matte",
          "PLA-CF",
          "PETG",
          "ABS",
          "ASA",
          "TPU",
          "SILK",
          "Nylon",
          "PC",
          "Outro",
        ];

  const materialLabel = (value: string) =>
    MATERIAL_LABEL_KEYS[value] ? t(MATERIAL_LABEL_KEYS[value]) : value;

  const presetName = (preset: { id: string; name: string }) =>
    COMBO_LABEL_KEYS[preset.id] ? t(COMBO_LABEL_KEYS[preset.id]) : preset.name;

  const filteredSpools = spools.filter((s) => {
    const isMatResin = isResin(s.material);
    if (categoryTab === "fdm" && isMatResin) return false;
    if (categoryTab === "resin" && !isMatResin) return false;

    const matchesSearch =
      s.color.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.material.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.notes && s.notes.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesMaterial =
      selectedMaterial === "Todos" ||
      s.material.toLowerCase().includes(selectedMaterial.toLowerCase());
    const matchesStatus =
      selectedStatus === "all" || s.status === selectedStatus;
    const matchesLowStock =
      !onlyLowStock || isLowStockSpool(s, LOW_STOCK_FILTER_GRAMS);

    return matchesSearch && matchesMaterial && matchesStatus && matchesLowStock;
  });

  const categorySpools = spools.filter((s) =>
    categoryTab === "resin" ? isResin(s.material) : !isResin(s.material),
  );
  const totalGramsInStock = categorySpools.reduce(
    (acc, s) => acc + (s.status === "in_stock" ? s.weightGrams : 0),
    0,
  );
  const totalStockValue = categorySpools.reduce(
    (acc, s) =>
      acc +
      (s.status === "in_stock" ? (s.weightGrams / 1000) * s.costPerKg : 0),
    0,
  );
  const lowStockCount = categorySpools.filter((s) =>
    isLowStockSpool(s, LOW_STOCK_GRAMS),
  ).length;

  const handleUseSpoolInCalc = (spool: FilamentSpool) => {
    calcStore.setSelectedSpoolId(spool.id);
    if (isResin(spool.material)) {
      calcStore.setActiveTab("resin");
      calcStore.setResinMaterial({
        ...calcStore.resinMaterial,
        type: spool.material,
        costPerLiter: spool.costPerKg,
      });
    } else {
      calcStore.setActiveTab("fdm");
      // Neither `setFilamentCostPerKg` nor a `costPerKg` on `fdmFilament`
      // exists. The FDM filament cost lives in `fdmMaterial`, and
      // `storeBridge.selectSpool` is the canonical way to push a spool into
      // the calculator — so mirror its shape instead of inventing an API.
      calcStore.setFdmMaterial({
        ...calcStore.fdmMaterial,
        type: spool.material,
        costPerKg: spool.costPerKg,
      });
    }
    onTabChange?.("calculator");
  };

  const openCreateModal = () => {
    setEditingSpool(null);
    if (categoryTab === "resin") {
      setBrand("Anycubic");
      setMaterial("Resina Standard");
      setColor(t("spoolManager.defaultResinColor"));
      setColorHex("#64748b");
      setWeightGrams(1000);
      setOriginalWeightGrams(1000);
      setTareGrams(120);
      setCostPerKg(150);
      setDiameterMm(1.12);
      setPurchaseStore("Shopee");
      setNotes(t("spoolManager.defaultResinNotes"));
    } else {
      setBrand("Bambu Lab");
      setMaterial("PLA Basic");
      setColor(t("spoolManager.defaultColor"));
      setColorHex("#111827");
      setWeightGrams(1000);
      setOriginalWeightGrams(1000);
      setTareGrams(200);
      setCostPerKg(120);
      setDiameterMm(1.75);
      setPurchaseStore("Shopee");
      setNotes(t("spoolManager.defaultNotes"));
    }
    setColorCount(1);
    setColorHex2(DEFAULT_SECONDARY_COLOR_2);
    setColorHex3(DEFAULT_SECONDARY_COLOR_3);
    setActiveColorSlot(1);
    setFinish("");
    setProductLine("");
    setStatus("in_stock");
    setIsModalOpen(true);
  };

  const openEditModal = (spool: FilamentSpool) => {
    setEditingSpool(spool);
    setBrand(spool.brand);
    setMaterial(spool.material);
    setColor(spool.color);
    setColorHex(spool.colorHex || "#3b82f6");
    setColorCount(normalizeSpoolColorCount(spool.colorCount));
    setColorHex2(spool.secondaryColors?.[0] || DEFAULT_SECONDARY_COLOR_2);
    setColorHex3(spool.secondaryColors?.[1] || DEFAULT_SECONDARY_COLOR_3);
    setActiveColorSlot(1);
    setFinish(spool.finish || "");
    setProductLine(spool.productLine || "");
    setWeightGrams(spool.weightGrams);
    setOriginalWeightGrams(spool.originalWeightGrams || 1000);
    setTareGrams(spool.tareGrams || 200);
    setCostPerKg(spool.costPerKg);
    setDiameterMm(spool.diameterMm || 1.75);
    setPurchaseStore(spool.purchaseStore || "");
    setNotes(spool.notes || "");
    setStatus(spool.status || "in_stock");
    setIsModalOpen(true);
  };

  const handleSaveSpool = (e: React.FormEvent) => {
    e.preventDefault();
    const secondaryColors =
      colorCount === 2
        ? [colorHex2]
        : colorCount === 3
          ? [colorHex2, colorHex3]
          : undefined;
    const payload = {
      brand,
      material,
      color,
      colorHex,
      ...(colorCount > 1
        ? { colorCount, secondaryColors }
        : { colorCount: 1 as SpoolColorCount, secondaryColors: undefined }),
      finish: finish || undefined,
      productLine: productLine.trim() || undefined,
      weightGrams: Number(weightGrams),
      originalWeightGrams: Number(originalWeightGrams),
      tareGrams: Number(tareGrams),
      costPerKg: Number(costPerKg),
      diameterMm: Number(diameterMm),
      purchaseStore,
      notes,
      status,
    };
    if (editingSpool) {
      updateSpool(editingSpool.id, payload);
    } else {
      addSpool(payload);
    }
    setIsModalOpen(false);
  };

  const handleConfirmDeduct = () => {
    if (!deductModalSpool) return;
    const newWeight = Math.max(0, deductModalSpool.weightGrams - gramsToDeduct);
    const newStatus = newWeight === 0 ? "empty" : deductModalSpool.status;
    updateSpool(deductModalSpool.id, {
      weightGrams: newWeight,
      status: newStatus,
    });
    setDeductModalSpool(null);
  };

  return (
    <div
      className={`flex flex-col gap-6 text-text-primary ${containerClass} pb-20`}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-raised border border-border-subtle rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-warning animate-pulse"></span>
            <span className="text-[10px] uppercase tracking-wider text-warning font-bold">
              {t("spoolManager.eyebrow")}
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary flex items-center gap-2">
            {t("spoolManager.title")}
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            {t("spoolManager.subtitle")}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="flex min-h-10 sm:min-h-9 items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all self-start md:self-auto font-display"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {categoryTab === "resin"
              ? t("spoolManager.addResinBottle")
              : t("spoolManager.addSpool")}
          </span>
        </button>
      </div>

      {/* Category Switcher: FDM Filaments vs SLA/DLP Resins */}
      <div className="flex flex-wrap items-center gap-2 bg-surface-raised border border-border-subtle p-1.5 rounded-2xl w-full sm:w-fit">
        <button
          type="button"
          onClick={() => {
            setCategoryTab("fdm");
            setSelectedMaterial("Todos");
          }}
          className={`flex min-h-10 sm:min-h-9 flex-1 sm:flex-initial items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            categoryTab === "fdm"
              ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
              : "text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
          }`}
        >
          <Package className="w-4 h-4 shrink-0" />
          <span>{t("spoolManager.filamentTab")}</span>
          <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-surface-sunken text-text-secondary">
            {spools.filter((s) => !isResin(s.material)).length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setCategoryTab("resin");
            setSelectedMaterial("Todos");
          }}
          className={`flex min-h-10 sm:min-h-9 flex-1 sm:flex-initial items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            categoryTab === "resin"
              ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
              : "text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
          }`}
        >
          <Droplet className="w-4 h-4 shrink-0" />
          <span>{t("spoolManager.resinTab")}</span>
          <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-surface-sunken text-text-secondary">
            {spools.filter((s) => isResin(s.material)).length}
          </span>
        </button>
      </div>

      {/* KPI Bento Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total Bobinas */}
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-text-secondary">
            <span className="text-[10px] uppercase font-semibold">
              {t("spoolManager.totalSpools")}
            </span>
            <Package className="w-4 h-4 text-accent" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-extrabold text-text-primary">
              {spools.length}
            </span>
            <span className="text-xs text-text-secondary ml-1.5">
              {t("spoolManager.registered")}
            </span>
          </div>
          <div className="text-[10px] text-text-muted">
            {t("spoolManager.availableToPrint", {
              total: spools.filter((s) => s.status === "in_stock").length,
            })}
          </div>
        </div>

        {/* Peso Total */}
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-text-secondary">
            <span className="text-[10px] uppercase font-semibold">
              {t("spoolManager.totalWeight")}
            </span>
            <Scale className="w-4 h-4 text-positive" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-extrabold text-positive">
              {(totalGramsInStock / 1000).toFixed(2)} kg
            </span>
          </div>
          <div className="text-[10px] text-text-secondary">
            {t("spoolManager.netGrams", { grams: totalGramsInStock })}
          </div>
        </div>

        {/* Valor do Estoque */}
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-text-secondary">
            <span className="text-[10px] uppercase font-semibold">
              {t("spoolManager.totalValue")}
            </span>
            <DollarSign className="w-4 h-4 text-positive" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-extrabold text-text-primary">
              {formatCurrency(totalStockValue)}
            </span>
          </div>
          <div className="text-[10px] text-positive/90 font-medium">
            {t("spoolManager.replacementValue")}
          </div>
        </div>

        {/* Alerta Estoque Baixo */}
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-text-secondary">
            <span className="text-[10px] uppercase font-semibold">
              {t("spoolManager.lowStockKpi", { grams: LOW_STOCK_GRAMS })}
            </span>
            <AlertTriangle
              className={`w-4 h-4 ${lowStockCount > 0 ? "text-warning" : "text-text-muted"}`}
            />
          </div>
          <div className="my-2">
            <span
              className={`text-2xl font-extrabold ${lowStockCount > 0 ? "text-warning" : "text-text-secondary"}`}
            >
              {lowStockCount}
            </span>
            <span className="text-xs text-text-secondary ml-1.5">
              {t("spoolManager.spoolsUnit")}
            </span>
          </div>
          <div className="text-[10px] text-text-muted">
            {lowStockCount > 0
              ? t("spoolManager.restockAdvice")
              : t("spoolManager.stockSafe")}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-surface-raised border border-border-subtle rounded-xl p-3 flex flex-col items-stretch gap-3 text-xs">
        {/* Search */}
        <div className="relative w-full lg:max-w-md">
          <input
            type="text"
            placeholder={t("spoolManager.searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-10 sm:min-h-9 bg-surface-raised border border-border-subtle rounded-lg pl-8 pr-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
          />
          <Search className="w-3.5 h-3.5 text-text-secondary absolute left-2.5 top-1/2 -translate-y-1/2" />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Material selector */}
          <div className="flex items-center gap-1 overflow-x-auto py-1 min-w-0">
            {materials.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedMaterial(type)}
                className={`min-h-10 sm:min-h-8 px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  selectedMaterial === type
                    ? "bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] shadow-sm"
                    : "text-text-secondary hover:text-text-primary hover:bg-surface-overlay"
                }`}
              >
                {materialLabel(type)}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="spool-manager-low-stock-filter"
            aria-pressed={onlyLowStock}
            onClick={() => setOnlyLowStock((prev) => !prev)}
            className={`inline-flex min-h-10 sm:min-h-8 items-center gap-1.5 rounded-lg border px-3 sm:px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              onlyLowStock
                ? "border-[var(--color-warning)] bg-[var(--color-warning-subtle)] text-[var(--color-warning)]"
                : "border-border-subtle bg-surface-sunken text-text-secondary hover:text-text-primary"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{t("workshop.lowStockChip")}</span>
          </button>

          {/* Status selector */}
          <select
            value={selectedStatus}
            onChange={(e) =>
              setSelectedStatus(e.target.value as "all" | SpoolStatus)
            }
            className="min-h-10 sm:min-h-8 bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-secondary font-semibold outline-none cursor-pointer"
          >
            <option value="all">{t("spoolManager.allStatuses")}</option>
            <option value="in_stock">{t("spoolManager.statusInStock")}</option>
            <option value="on_the_way">
              {t("spoolManager.statusOnTheWay")}
            </option>
            <option value="empty">{t("spoolManager.statusEmpty")}</option>
          </select>
        </div>
      </div>

      {/* Spools Grid */}
      {filteredSpools.length === 0 ? (
        <div className="bg-surface-raised border border-border-subtle rounded-2xl p-12 flex flex-col items-center justify-center text-center">
          <Package className="w-12 h-12 text-text-disabled mb-3" />
          <h3 className="text-base font-bold text-text-primary mb-1">
            {searchTerm
              ? t("spoolManager.noneFound")
              : t("spoolManager.noneRegistered")}
          </h3>
          <p className="text-xs text-text-secondary max-w-md mb-6 leading-relaxed">
            {searchTerm
              ? t("spoolManager.noneFoundHint")
              : t("spoolManager.noneRegisteredHint")}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] text-xs font-bold transition-all shadow-md font-display"
            >
              <Plus className="w-4 h-4" />
              <span>{t("spoolManager.addFirstSpool")}</span>
            </button>
            {!isDemoMode && (
              <button
                onClick={() => useDemoModeStore.getState().enter()}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-surface-raised hover:bg-surface-overlay border border-accent/40 text-accent text-xs font-semibold transition-all"
              >
                <Sparkles className="w-4 h-4 text-accent" />
                <span>{t("spoolManager.loadDemo")}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {filteredSpools.map((spool) => {
            const pct = remainingPct(spool);
            const hex = spool.colorHex || "var(--color-accent)";
            const spoolRemainingCost =
              (spool.costPerKg / 1000) * spool.weightGrams;
            const isLow = isLowStockSpool(spool, LOW_STOCK_GRAMS);

            return (
              <div
                key={spool.id}
                className="bg-surface-raised border border-border-subtle hover:border-[var(--color-border-accent)] rounded-2xl p-4 flex flex-col justify-between gap-4 transition-all group relative overflow-hidden"
              >
                {/* Visual Spool Top Header */}
                <div>
                  <div className="flex items-start gap-3.5 mb-3">
                    {/* Visual Graphic: Resin Bottle for Resin, 3D Spool for Filament */}
                    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                      {isResin(spool.material) ? (
                        <svg
                          width="64"
                          height="64"
                          viewBox="0 0 64 64"
                          className="filter drop-shadow-md"
                        >
                          {/* Bottle Cap */}
                          <rect
                            x="26"
                            y="6"
                            width="12"
                            height="7"
                            rx="1.5"
                            fill="var(--color-surface-raised)"
                            stroke="var(--color-border-strong)"
                            strokeWidth="1.5"
                          />
                          <rect
                            x="28"
                            y="13"
                            width="8"
                            height="4"
                            fill="var(--color-bg-elevated)"
                          />
                          {/* Bottle Neck & Shoulder */}
                          <path
                            d="M22 22 L28 17 L36 17 L42 22 Z"
                            fill="var(--color-bg-elevated)"
                            stroke="var(--color-text-secondary)"
                            strokeWidth="1.5"
                          />
                          {/* Bottle Body */}
                          <rect
                            x="18"
                            y="22"
                            width="28"
                            height="36"
                            rx="4"
                            fill="var(--color-bg-elevated)"
                            stroke="var(--color-text-secondary)"
                            strokeWidth="1.5"
                          />
                          {/* Resin Liquid Level Window */}
                          <rect
                            x="22"
                            y="32"
                            width="20"
                            height="22"
                            rx="2"
                            fill={hex}
                            opacity="0.85"
                          />
                          {/* Label */}
                          <rect
                            x="24"
                            y="24"
                            width="16"
                            height="5"
                            rx="1"
                            fill="var(--color-surface-raised)"
                            opacity="0.9"
                          />
                          <circle
                            cx="32"
                            cy="43"
                            r="3.5"
                            fill="var(--color-focus-ring-light)"
                            fillOpacity="0.4"
                          />
                        </svg>
                      ) : (
                        <svg
                          width="64"
                          height="64"
                          viewBox="0 0 64 64"
                          className="filter drop-shadow-md"
                        >
                          {/* Outer Flange */}
                          <circle
                            cx="32"
                            cy="32"
                            r="28"
                            fill="var(--color-surface-raised)"
                            stroke="var(--color-text-secondary)"
                            strokeWidth="2.5"
                          />
                          <circle
                            cx="32"
                            cy="32"
                            r="26"
                            fill="var(--color-bg-elevated)"
                            opacity="0.6"
                          />

                          {/* Filament Coil with Exact Color */}
                          <circle
                            cx="32"
                            cy="32"
                            r="22"
                            fill={hex}
                            opacity="0.95"
                            stroke={hex}
                            strokeWidth="1"
                          />
                          {/* Inner Windings Pattern */}
                          <circle
                            cx="32"
                            cy="32"
                            r="19"
                            fill="none"
                            stroke="var(--color-focus-ring-light)"
                            strokeOpacity="0.25"
                            strokeWidth="1"
                            strokeDasharray="3 2"
                          />
                          <circle
                            cx="32"
                            cy="32"
                            r="16"
                            fill="none"
                            stroke="var(--color-focus-ring-dark)"
                            strokeOpacity="0.3"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="32"
                            cy="32"
                            r="13"
                            fill="none"
                            stroke="var(--color-focus-ring-light)"
                            strokeOpacity="0.2"
                            strokeWidth="1"
                          />

                          {/* Spool Center Hub */}
                          <circle
                            cx="32"
                            cy="32"
                            r="9"
                            fill="var(--color-bg-elevated)"
                            stroke="var(--color-border-strong)"
                            strokeWidth="2"
                          />
                          <circle
                            cx="32"
                            cy="32"
                            r="4.5"
                            fill="var(--color-surface-canvas)"
                          />
                        </svg>
                      )}

                      {/* Small swatch badge */}
                      {(() => {
                        const spoolColors = getSpoolColors(spool, hex);
                        const bg =
                          spoolColors.length >= 2
                            ? buildColorGradientCss(spoolColors)
                            : hex;
                        return (
                          <span
                            className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-border-subtle shadow-sm flex items-center justify-center text-[8px] font-bold"
                            style={{ background: bg }}
                            title={t("spoolManager.colorsTitle", {
                              colors: spoolColors.join(" / "),
                            })}
                          />
                        );
                      })()}
                    </div>

                    {/* Spool Titles & Badges */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[10px] uppercase font-bold text-text-secondary truncate">
                          {spool.brand}
                          {spool.productLine ? ` · ${spool.productLine}` : ""}
                        </span>
                        <span
                          className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                            spool.status === "in_stock"
                              ? isLow
                                ? "bg-warning-subtle text-warning border border-warning/40"
                                : "bg-positive-subtle text-positive border border-positive/40"
                              : spool.status === "on_the_way"
                                ? "bg-accent-subtle text-accent border border-accent/40"
                                : "bg-surface-sunken text-text-secondary"
                          }`}
                        >
                          {spool.status === "in_stock"
                            ? isLow
                              ? t("spoolManager.statusLow")
                              : t("spoolManager.statusInStock")
                            : spool.status === "on_the_way"
                              ? t("spoolManager.statusOnTheWay")
                              : t("spoolManager.statusEmpty")}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors truncate">
                        {spool.material} • {spool.color}
                      </h3>

                      {(spool.colorCount === 2 ||
                        spool.colorCount === 3 ||
                        spool.finish) && (
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {spool.colorCount === 2 && (
                            <span className="text-[9px] tabular-nums px-1.5 py-0.5 rounded bg-accent-subtle text-accent border border-accent/30 font-semibold">
                              Dual Color
                            </span>
                          )}
                          {spool.colorCount === 3 && (
                            <span className="text-[9px] tabular-nums px-1.5 py-0.5 rounded bg-accent-subtle text-accent border border-accent/30 font-semibold">
                              Tri Color
                            </span>
                          )}
                          {spool.finish && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-surface-sunken text-text-secondary border border-border-subtle uppercase">
                              {spool.finish}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2 text-[11px] text-text-secondary mt-1">
                        <span className="font-semibold text-text-secondary">
                          {formatCurrency(spool.costPerKg)}/
                          {isResin(spool.material) ? "L" : "kg"}
                        </span>
                        <span>•</span>
                        <span className="tabular-nums text-text-secondary">
                          {isResin(spool.material)
                            ? `${spool.diameterMm || 1.12} g/cm³`
                            : `${spool.diameterMm || 1.75}mm`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Remaining Weight Gauge Bar */}
                  <div className="bg-surface-sunken rounded-xl p-2.5 border border-border-subtle flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-secondary text-[11px] font-medium">
                        {isResin(spool.material)
                          ? t("spoolManager.volumeLeft")
                          : t("spoolManager.spoolLeft")}
                      </span>
                      <span className="tabular-nums font-bold text-text-primary">
                        {spool.weightGrams}
                        {isResin(spool.material) ? "ml" : "g"}{" "}
                        <span className="text-text-muted font-normal">
                          / {spool.originalWeightGrams}
                          {isResin(spool.material) ? "ml" : "g"}
                        </span>
                        <span className="ml-1 text-text-secondary font-semibold">
                          ({pct}%)
                        </span>
                      </span>
                    </div>

                    <div className="w-full bg-surface-overlay h-2 rounded-full overflow-hidden border border-border-subtle">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            pct < 20 ? "var(--color-warning)" : hex,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-text-muted pt-0.5">
                      <span>
                        {t("spoolManager.valueLeft")}{" "}
                        <strong className="text-positive">
                          {formatCurrency(spoolRemainingCost)}
                        </strong>
                      </span>
                      {spool.tareGrams && (
                        <span>
                          {t("spoolManager.tare", { grams: spool.tareGrams })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Notes & Purchase Store snippet */}
                  {(spool.notes || spool.purchaseStore) && (
                    <div className="mt-2.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-[11px] text-text-secondary">
                      {spool.notes && (
                        <span className="min-w-0 flex-1 break-words italic leading-snug">
                          "{spool.notes}"
                        </span>
                      )}
                      {spool.purchaseStore && (
                        <span className="ml-auto flex items-center gap-1 text-[10px] text-text-muted shrink-0 font-medium">
                          <Store className="w-3 h-3 text-text-muted" />
                          <span>{spool.purchaseStore}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle text-xs">
                  <button
                    type="button"
                    onClick={() => handleUseSpoolInCalc(spool)}
                    className="flex min-h-10 sm:min-h-8 items-center gap-1.5 px-3 sm:px-2.5 py-1.5 rounded-lg bg-accent-subtle hover:brightness-110 border border-accent/40 text-accent font-semibold text-[11px] transition-all"
                    title={t("spoolManager.useTitle")}
                  >
                    <Calculator className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                    <span>{t("spoolManager.useInCalculation")}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {/* Quick deduct button */}
                    <button
                      type="button"
                      onClick={() => {
                        setDeductModalSpool(spool);
                        setGramsToDeduct(50);
                      }}
                      className="flex min-h-10 min-w-10 sm:min-h-8 sm:min-w-8 items-center justify-center p-1.5 text-text-secondary hover:text-warning rounded-lg hover:bg-surface-overlay transition-colors"
                      title={t("spoolManager.deductTitle")}
                    >
                      <MinusCircle className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(spool)}
                      className="flex min-h-10 min-w-10 sm:min-h-8 sm:min-w-8 items-center justify-center p-1.5 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface-overlay transition-colors"
                      title={t("spoolManager.editSpool")}
                    >
                      <Edit2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => removeSpool(spool.id)}
                      className="flex min-h-10 min-w-10 sm:min-h-8 sm:min-w-8 items-center justify-center p-1.5 text-text-secondary hover:text-critical rounded-lg hover:bg-critical-subtle transition-colors"
                      title={t("spoolManager.deleteSpool")}
                    >
                      <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Create / Edit Spool */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-surface-raised border border-border-subtle rounded-2xl w-full max-w-xl shadow-2xl p-6 relative flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-accent" />
                <h2 className="text-base font-bold text-text-primary">
                  {editingSpool
                    ? t("spoolManager.editFilamentSpool")
                    : t("spoolManager.newSpool")}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface-sunken transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSpool}
              className="flex flex-col gap-4 text-xs"
            >
              {/* Row 1: Brand, Material, Color Name */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.brandField")}
                  </label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder={t("spoolManager.brandPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                  {/* Real filament brands (reference registry): one tap fills
                      the brand. Free text always wins. */}
                  <div
                    role="group"
                    aria-label={t("spoolManager.brandsGroup")}
                    className="mt-1.5 flex flex-wrap gap-1"
                  >
                    {filamentBrands.map((fb) => (
                      <button
                        key={fb.id}
                        type="button"
                        title={`${fb.name} · ${fb.priceRangeBrl[0]}–${fb.priceRangeBrl[1]} ${currencySymbol}/kg`}
                        onClick={() => setBrand(fb.name)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                          brand === fb.name
                            ? "border-transparent bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                            : "border-border-subtle bg-surface-raised text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        {fb.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.materialField")}
                  </label>
                  <select
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-2 text-text-primary outline-none focus:border-accent cursor-pointer"
                  >
                    <option>PLA Basic</option>
                    {SPOOL_MATERIALS.map((m) => (
                      <option key={m} value={m}>
                        {materialLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.colorNameField")}
                  </label>
                  <input
                    type="text"
                    required
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder={t("spoolManager.colorPlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Finish + Product Line */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.finishField")}
                  </label>
                  <select
                    value={finish}
                    onChange={(e) =>
                      setFinish(e.target.value as SpoolFinish | "")
                    }
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-2 text-text-primary outline-none focus:border-accent cursor-pointer"
                  >
                    <option value="">—</option>
                    {SPOOL_FINISHES.map((f) => (
                      <option key={f.id} value={f.id}>
                        {t(f.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.lineField")}
                  </label>
                  <input
                    type="text"
                    value={productLine}
                    onChange={(e) => setProductLine(e.target.value)}
                    placeholder={t("spoolManager.linePlaceholder")}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Color Count Selector + Palette Color Picker Grid */}
              <div className="bg-surface-sunken border border-border-subtle rounded-xl p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="text-[10px] uppercase text-text-secondary font-bold block">
                    {t("spoolManager.colorCountField")}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SPOOL_COLOR_COUNTS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={colorCount === count}
                        onClick={() => {
                          setColorCount(count);
                          if (activeColorSlot > count) setActiveColorSlot(1);
                        }}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-semibold transition-colors ${
                          colorCount === count
                            ? "border-transparent bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)]"
                            : "border-border-subtle bg-surface-raised text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        {count === 1
                          ? t("spoolManager.singleColor")
                          : count === 2
                            ? "Dual Color"
                            : "Tri Color"}
                      </button>
                    ))}
                  </div>
                </div>

                {colorCount > 1 && (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      {([1, 2, 3] as const).slice(0, colorCount).map((slot) => {
                        const slotHex =
                          slot === 1
                            ? colorHex
                            : slot === 2
                              ? colorHex2
                              : colorHex3;
                        const setSlotHex =
                          slot === 1
                            ? setColorHex
                            : slot === 2
                              ? setColorHex2
                              : setColorHex3;
                        return (
                          <div
                            key={slot}
                            onClick={() => setActiveColorSlot(slot)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 cursor-pointer ${
                              activeColorSlot === slot
                                ? "border-accent bg-accent-subtle"
                                : "border-border-subtle bg-surface-raised"
                            }`}
                          >
                            <input
                              type="color"
                              value={slotHex}
                              onChange={(e) => setSlotHex(e.target.value)}
                              aria-label={t("spoolManager.colorSlot", { slot })}
                              className="w-5 h-5 rounded border-0 cursor-pointer bg-transparent"
                            />
                            <span className="text-[10px] text-text-secondary uppercase">
                              C{slot} {slotHex}
                            </span>
                          </div>
                        );
                      })}
                      <span
                        className="h-6 flex-1 min-w-[60px] rounded-lg border border-border-default"
                        style={{
                          background: buildColorGradientCss(
                            colorCount === 2
                              ? [colorHex, colorHex2]
                              : [colorHex, colorHex2, colorHex3],
                          ),
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-text-secondary mr-1">
                        {t("spoolManager.combos")}
                      </span>
                      {MULTICOLOR_PRESETS.filter(
                        (p) => p.colorCount === colorCount,
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setColor(presetName(preset));
                            setColorHex(preset.colors[0]);
                            setColorHex2(preset.colors[1]);
                            if (preset.colors[2])
                              setColorHex3(preset.colors[2]);
                            if (!finish) setFinish(preset.finish);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-raised px-1.5 py-0.5 text-[10px] text-text-secondary hover:text-text-primary"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-border-subtle"
                            style={{
                              background: buildColorGradientCss(preset.colors),
                            }}
                          />
                          {presetName(preset)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-border-subtle">
                  <label className="text-[10px] uppercase text-text-secondary font-bold block">
                    {colorCount > 1
                      ? t("spoolManager.paletteForSlot", {
                          slot: activeColorSlot,
                        })
                      : t("spoolManager.paletteSelect")}
                  </label>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-4 h-4 rounded-full border border-border-default"
                      style={{
                        background:
                          colorCount > 1
                            ? buildColorGradientCss(
                                colorCount === 2
                                  ? [colorHex, colorHex2]
                                  : [colorHex, colorHex2, colorHex3],
                              )
                            : colorHex,
                      }}
                    />
                    <span className=" text-[10px] text-text-secondary uppercase">
                      {colorCount === 1
                        ? colorHex
                        : colorCount === 2
                          ? `${colorHex} / ${colorHex2}`
                          : `${colorHex} / ${colorHex2} / ${colorHex3}`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {PRESET_PALETTE.map((p) => {
                    const activeHex =
                      activeColorSlot === 1
                        ? colorHex
                        : activeColorSlot === 2
                          ? colorHex2
                          : colorHex3;
                    return (
                      <button
                        key={p.hex}
                        type="button"
                        onClick={() => {
                          if (activeColorSlot === 1) {
                            setColorHex(p.hex);
                            if (colorCount === 1) setColor(t(p.nameKey));
                          } else if (activeColorSlot === 2) {
                            setColorHex2(p.hex);
                          } else {
                            setColorHex3(p.hex);
                          }
                        }}
                        className={`h-7 rounded-lg border flex items-center justify-center transition-all ${
                          activeHex.toLowerCase() === p.hex.toLowerCase()
                            ? "ring-2 ring-accent scale-105 border-border-strong"
                            : "border-border-subtle hover:scale-105 opacity-80 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: p.hex }}
                        title={t(p.nameKey)}
                      >
                        {activeHex.toLowerCase() === p.hex.toLowerCase() && (
                          <Check className="w-3.5 h-3.5 text-text-primary filter drop-shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Input */}
                <div className="flex items-center gap-2 mt-2 pt-2 border-t border-border-subtle">
                  <span className="text-[10px] text-text-secondary">
                    {t("spoolManager.customHex", { slot: activeColorSlot })}
                  </span>
                  <input
                    type="color"
                    value={
                      activeColorSlot === 1
                        ? colorHex
                        : activeColorSlot === 2
                          ? colorHex2
                          : colorHex3
                    }
                    onChange={(e) => {
                      if (activeColorSlot === 1) setColorHex(e.target.value);
                      else if (activeColorSlot === 2)
                        setColorHex2(e.target.value);
                      else setColorHex3(e.target.value);
                    }}
                    className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    value={
                      activeColorSlot === 1
                        ? colorHex
                        : activeColorSlot === 2
                          ? colorHex2
                          : colorHex3
                    }
                    onChange={(e) => {
                      if (activeColorSlot === 1) setColorHex(e.target.value);
                      else if (activeColorSlot === 2)
                        setColorHex2(e.target.value);
                      else setColorHex3(e.target.value);
                    }}
                    className="w-24 bg-surface-raised border border-border-subtle rounded px-2 py-0.5 text-xs text-text-primary uppercase"
                  />
                </div>
              </div>

              {/* Row 2: Weight, Tare, Cost */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.currentWeightField")}
                  </label>
                  <input
                    type="number"
                    required
                    value={weightGrams}
                    onChange={(e) => setWeightGrams(Number(e.target.value))}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.originalWeightField")}
                  </label>
                  <input
                    type="number"
                    value={originalWeightGrams}
                    onChange={(e) =>
                      setOriginalWeightGrams(Number(e.target.value))
                    }
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.costPerKgField", {
                      symbol: currencySymbol,
                    })}
                  </label>
                  <input
                    type="number"
                    required
                    value={costPerKg}
                    onChange={(e) => setCostPerKg(Number(e.target.value))}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Row 3: Tare, Diameter, Store, Status */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.tareField")}
                  </label>
                  <input
                    type="number"
                    value={tareGrams}
                    onChange={(e) => setTareGrams(Number(e.target.value))}
                    placeholder="200"
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.diameterField")}
                  </label>
                  <select
                    value={diameterMm}
                    onChange={(e) => setDiameterMm(Number(e.target.value))}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-2 text-text-primary outline-none cursor-pointer"
                  >
                    <option value={1.75}>1.75 mm</option>
                    <option value={2.85}>2.85 mm</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.storeField")}
                  </label>
                  <input
                    type="text"
                    value={purchaseStore}
                    onChange={(e) => setPurchaseStore(e.target.value)}
                    placeholder="Shopee, ML"
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase text-text-secondary block mb-1">
                    {t("spoolManager.statusField")}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as SpoolStatus)}
                    className="w-full bg-surface-raised border border-border-subtle rounded-lg px-2.5 py-2 text-text-primary outline-none cursor-pointer"
                  >
                    <option value="in_stock">
                      {t("spoolManager.statusInStock")}
                    </option>
                    <option value="on_the_way">
                      {t("spoolManager.statusOnTheWay")}
                    </option>
                    <option value="empty">
                      {t("spoolManager.statusEmpty")}
                    </option>
                  </select>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-[10px] uppercase text-text-secondary block mb-1">
                  {t("spoolManager.notesField")}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("spoolManager.notesPlaceholder")}
                  className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary outline-none focus:border-accent"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-sunken transition-colors"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-accent-fill)] hover:ring-2 hover:ring-accent/40 text-[var(--color-accent-fill-fg)] font-bold transition-all shadow-md font-display"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {editingSpool
                      ? t("spoolManager.saveChanges")
                      : t("spoolManager.addSpool")}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Deduct Grams Modal */}
      {deductModalSpool && (
        <div className="fixed inset-0 z-50 bg-[var(--color-overlay-scrim)] backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-surface-raised border border-border-subtle rounded-2xl w-full max-w-sm shadow-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-2">
              <div className="flex items-center gap-2">
                <MinusCircle className="w-4 h-4 text-warning" />
                <h3 className="text-sm font-bold text-text-primary">
                  {t("spoolManager.deductHeading")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeductModalSpool(null)}
                className="p-1 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface-sunken"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-text-secondary">
              {t("spoolManager.spoolLabel")}{" "}
              <strong className="text-text-primary">
                {deductModalSpool.brand} • {deductModalSpool.material} (
                {deductModalSpool.color})
              </strong>
            </p>
            <p className="text-xs text-text-secondary">
              {t("spoolManager.currentWeightLabel")}{" "}
              <strong className="text-positive">
                {deductModalSpool.weightGrams}g
              </strong>
            </p>

            <div>
              <label className="text-[10px] uppercase text-text-secondary block mb-1">
                {t("spoolManager.deductAmountField")}
              </label>
              <input
                type="number"
                min="1"
                max={deductModalSpool.weightGrams}
                value={gramsToDeduct}
                onChange={(e) => setGramsToDeduct(Number(e.target.value))}
                className="w-full bg-surface-raised border border-border-subtle rounded-lg px-3 py-2 text-text-primary font-bold outline-none focus:border-warning"
              />
            </div>

            <div className="text-[11px] text-text-secondary bg-surface-sunken p-2 rounded-lg border border-border-subtle">
              {t("spoolManager.newBalance")}{" "}
              <strong className="text-text-primary">
                {Math.max(0, deductModalSpool.weightGrams - gramsToDeduct)}g
              </strong>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setDeductModalSpool(null)}
                className="px-3 py-1.5 rounded-lg text-text-secondary hover:text-text-primary"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeduct}
                className="px-4 py-1.5 rounded-lg bg-[var(--color-accent-fill)] hover:brightness-110 text-[var(--color-accent-fill-fg)] font-bold shadow-md font-display"
              >
                {t("spoolManager.confirmDeduct")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
