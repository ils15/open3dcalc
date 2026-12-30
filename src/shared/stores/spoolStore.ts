import { create } from "zustand";
import {
  assertPersistableCalculationState,
  type CalculationStateValidationContext,
} from "@/shared/lib/calculationState";
import { guardedStorage } from "@/shared/lib/manifestStorage";

/**
 * Estante de carretéis (W6) — store único do inventário de filamento.
 *
 * Reutiliza a chave do Phase 6 (`open3dcalc_filaments`), já registrada no
 * manifesto SPEC-01 com `class: user_content` — o inventário é DADO DE
 * USUÁRIO, nunca `ui_preference`. O gate do `guardedStorage` descarta
 * escritas de keys não registradas em produção, e o `demoModeStore`
 * suprime escritas durante uma sessão demo (dado efêmero).
 *
 * `filamentInventory.ts` é agora um shim de compatibilidade que re-exporta
 * este store — importa manter um único dono da chave para duas visões
 * (FilamentInventory e SpoolShelf) não divergirem em memória.
 */
export const SPOOLS_KEY = "open3dcalc_filaments";

export type SpoolStatus = "in_stock" | "on_the_way" | "empty";

export type SpoolColorCount = 1 | 2 | 3;

export type SpoolFinish =
  | "solid"
  | "silk"
  | "matte"
  | "glossy"
  | "translucent"
  | "marble"
  | "glitter"
  | "rainbow"
  | "cf";

export interface FilamentSpool {
  id: string;
  brand: string;
  material: string;
  color: string;
  colorHex: string;
  /** Quantidade de cores coextrudadas no mesmo fio: 1 (Cor Única), 2 (Dual Color), 3 (Tri Color). */
  colorCount?: SpoolColorCount;
  /** Códigos HEX adicionais para carretéis Dual Color (1 item) ou Tri Color (2 itens). */
  secondaryColors?: string[];
  /** Acabamento / tipo visual do filamento (solid, silk, matte, etc.). */
  finish?: SpoolFinish;
  /** Linha / modelo comercial opcional (ex.: CR-Silk, Ultra Silk, V-Silk Duo Color Shadow). */
  productLine?: string;
  weightGrams: number;
  originalWeightGrams: number;
  costPerKg: number;
  diameterMm: number;
  dateAdded: number;
  notes: string;
  status: SpoolStatus;
  purchaseStore: string;
  /**
   * Tara do carretel (peso do carretel vazio) em gramas — Phase 6 P1 (Wave B).
   * Undefined = não informado; a lib de filamento restante faz lookup da
   * marca como fallback. Sobrescreve a tabela de marca quando presente.
   */
  tareGrams?: number;
}

export const SPOOL_COLOR_COUNTS: readonly SpoolColorCount[] = [1, 2, 3];

export const SPOOL_FINISHES: readonly { id: SpoolFinish; labelKey: string }[] = [
  { id: "solid", labelKey: "spools.form.finishOptions.solid" },
  { id: "silk", labelKey: "spools.form.finishOptions.silk" },
  { id: "matte", labelKey: "spools.form.finishOptions.matte" },
  { id: "glossy", labelKey: "spools.form.finishOptions.glossy" },
  { id: "translucent", labelKey: "spools.form.finishOptions.translucent" },
  { id: "marble", labelKey: "spools.form.finishOptions.marble" },
  { id: "glitter", labelKey: "spools.form.finishOptions.glitter" },
  { id: "rainbow", labelKey: "spools.form.finishOptions.rainbow" },
  { id: "cf", labelKey: "spools.form.finishOptions.cf" },
];

export interface MulticolorSpoolPreset {
  readonly id: string;
  readonly name: string;
  readonly colorCount: 2 | 3;
  readonly colors: readonly string[];
  readonly finish: SpoolFinish;
}

export const MULTICOLOR_PRESETS: readonly MulticolorSpoolPreset[] = [
  {
    id: "dual-black-green",
    name: "Black Green",
    colorCount: 2,
    colors: ["#111827", "#10b981"],
    finish: "silk",
  },
  {
    id: "dual-blue-purple",
    name: "Blue Purple",
    colorCount: 2,
    colors: ["#2b5bbe", "#6a2c91"],
    finish: "silk",
  },
  {
    id: "dual-blue-green",
    name: "Azul e Verde",
    colorCount: 2,
    colors: ["#2563eb", "#10b981"],
    finish: "silk",
  },
  {
    id: "dual-purple-gold",
    name: "Roxo e Dourado",
    colorCount: 2,
    colors: ["#7e22ce", "#d97706"],
    finish: "silk",
  },
  {
    id: "dual-red-blue",
    name: "Vermelho e Azul",
    colorCount: 2,
    colors: ["#dc2626", "#2563eb"],
    finish: "silk",
  },
  {
    id: "dual-gold-black",
    name: "Dourado e Preto",
    colorCount: 2,
    colors: ["#d97706", "#111827"],
    finish: "silk",
  },
  {
    id: "tri-blue-purple-black",
    name: "Blue Purple Black",
    colorCount: 3,
    colors: ["#2563eb", "#7c3aed", "#111827"],
    finish: "silk",
  },
  {
    id: "tri-blue-green-orange",
    name: "Blue Green Orange",
    colorCount: 3,
    colors: ["#2563eb", "#10b981", "#f97316"],
    finish: "silk",
  },
  {
    id: "tri-red-gold-purple",
    name: "Vermelho, Dourado e Roxo",
    colorCount: 3,
    colors: ["#dc2626", "#d97706", "#7c3aed"],
    finish: "silk",
  },
  {
    id: "tri-rose-blue-green",
    name: "Rose, Blue e Green",
    colorCount: 3,
    colors: ["#f43f5e", "#2563eb", "#10b981"],
    finish: "silk",
  },
];

export const DEFAULT_SECONDARY_COLOR_2 = "#10b981";
export const DEFAULT_SECONDARY_COLOR_3 = "#7c3aed";

/** Normaliza a contagem de cores do carretel para 1, 2 ou 3. */
export function normalizeSpoolColorCount(raw: unknown): SpoolColorCount {
  if (raw === 2 || raw === 3) return raw;
  return 1;
}

/** Retorna a lista efetiva de cores (1 a 3 hex) respeitando `colorCount`. */
export function getSpoolColors(
  spool: Pick<FilamentSpool, "colorHex" | "colorCount" | "secondaryColors">,
  fallbackHex = "",
): string[] {
  const count = normalizeSpoolColorCount(spool.colorCount);
  const primary = spool.colorHex?.trim() || fallbackHex;
  if (count === 1) return primary ? [primary] : [];
  const extras = (spool.secondaryColors ?? [])
    .map((c) => c?.trim())
    .filter((c): c is string => Boolean(c));
  const merged = primary ? [primary, ...extras] : extras;
  return merged.slice(0, count);
}

/** Monta o background CSS sólido ou linear-gradient para preview de 1, 2 ou 3 cores. */
export function buildColorGradientCss(colors: readonly string[]): string {
  const clean = colors.filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) {
    return `linear-gradient(135deg, ${clean[0]} 0%, ${clean[0]} 48%, ${clean[1]} 52%, ${clean[1]} 100%)`;
  }
  return `linear-gradient(135deg, ${clean[0]} 0%, ${clean[0]} 31%, ${clean[1]} 34%, ${clean[1]} 65%, ${clean[2]} 68%, ${clean[2]} 100%)`;
}

/**
 * Materiais do seletor de carretéis — inclui os valores legados (PLA, PETG, etc.)
 * e linhas/variações comuns no mercado brasileiro (PLA+, PLA Silk, PLA Matte, CF, etc.).
 */
export const SPOOL_MATERIALS = [
  "PLA",
  "PLA+",
  "PLA Silk",
  "PLA Matte",
  "PLA-CF",
  "PETG",
  "PETG-CF",
  "ABS",
  "ASA",
  "TPU",
  "SILK",
  "PC",
  "Wood",
  "Nylon",
  "PA-CF",
  "PVA",
  "HIPS",
  "Resina Standard",
  "Resina Tough",
  "Resina Lavável",
  "Resina Castable",
  "Outro",
] as const;

export type SpoolSortKey =
  "name" | "material" | "remaining" | "weight" | "dateAdded";
export type SpoolSortDir = "asc" | "desc";

export interface SpoolFilters {
  /** Texto livre — busca em cor, marca, material e nota. */
  search: string;
  /** "Todos" desativa o filtro de material. */
  material: string;
  /** "all" desativa o filtro de status. */
  status: SpoolStatus | "all";
}

const NO_FILTER_MATERIAL = "Todos";

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

/** Porcentagem restante (0–100) para ordenação/barras. */
export function remainingPct(spool: FilamentSpool): number {
  if (spool.originalWeightGrams <= 0) return 0;
  return Math.min(
    100,
    Math.round((spool.weightGrams / spool.originalWeightGrams) * 100),
  );
}

/** Regra única de baixo estoque usada pela contagem e pelo card. */
export function isLowStockSpool(
  spool: Pick<FilamentSpool, "status" | "weightGrams">,
  thresholdGrams: number,
): boolean {
  return spool.status === "in_stock" && spool.weightGrams < thresholdGrams;
}

/** Filtro puro — não muta a entrada. */
export function filterSpools(
  spools: readonly FilamentSpool[],
  filters: SpoolFilters,
): FilamentSpool[] {
  const q = filters.search.trim().toLowerCase();
  const material =
    filters.material && filters.material !== NO_FILTER_MATERIAL
      ? filters.material.toLowerCase()
      : null;
  const status = filters.status === "all" ? null : filters.status;

  return spools.filter((s) => {
    if (status && s.status !== status) return false;
    if (material && s.material.toLowerCase() !== material) return false;
    if (q) {
      const colorModeLabel =
        s.colorCount === 3
          ? "tri color tricolor"
          : s.colorCount === 2
            ? "dual color duo bicolor"
            : "cor unica solida";
      const haystack =
        `${s.color} ${s.brand} ${s.material} ${s.productLine ?? ""} ${s.finish ?? ""} ${colorModeLabel} ${s.notes}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/** Ordenação pura, estável (desempate por id) — não muta a entrada. */
export function sortSpools(
  spools: readonly FilamentSpool[],
  key: SpoolSortKey,
  dir: SpoolSortDir,
): FilamentSpool[] {
  const sorted = [...spools];
  sorted.sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case "name":
        cmp = collator.compare(a.color, b.color);
        break;
      case "material":
        cmp = collator.compare(a.material, b.material);
        if (cmp === 0) cmp = collator.compare(a.color, b.color);
        break;
      case "remaining":
        cmp = remainingPct(a) - remainingPct(b);
        break;
      case "weight":
        cmp = a.weightGrams - b.weightGrams;
        break;
      case "dateAdded":
        cmp = a.dateAdded - b.dateAdded;
        break;
    }
    if (cmp === 0) cmp = a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    return dir === "asc" ? cmp : -cmp;
  });
  return sorted;
}

interface SpoolInventoryState {
  spools: FilamentSpool[];
  addSpool: (spool: Omit<FilamentSpool, "id" | "dateAdded">) => void;
  removeSpool: (id: string) => void;
  updateSpool: (id: string, updates: Partial<FilamentSpool>) => void;
  deductWeight: (
    id: string,
    grams: number,
    calculationState: CalculationStateValidationContext,
  ) => void;
  getTotalWeight: () => number;
  getSpoolsByMaterial: (material: string) => FilamentSpool[];
  getLowStockSpools: (thresholdGrams: number) => FilamentSpool[];
  getVisibleSpools: (
    filters: SpoolFilters,
    sortKey: SpoolSortKey,
    sortDir: SpoolSortDir,
  ) => FilamentSpool[];
}

const VALID_FINISHES = new Set<SpoolFinish>(SPOOL_FINISHES.map((f) => f.id));

const migrateSpool = (s: Record<string, unknown>): FilamentSpool => {
  const colorCount = normalizeSpoolColorCount(s.colorCount);
  const rawSecondary = Array.isArray(s.secondaryColors)
    ? s.secondaryColors
        .filter((c): c is string => typeof c === "string" && Boolean(c.trim()))
        .map((c) => c.trim())
        .slice(0, colorCount - 1)
    : undefined;
  const finish =
    typeof s.finish === "string" && VALID_FINISHES.has(s.finish as SpoolFinish)
      ? (s.finish as SpoolFinish)
      : undefined;
  const productLine =
    typeof s.productLine === "string" && s.productLine.trim()
      ? s.productLine.trim()
      : undefined;

  return {
    id: s.id as string,
    brand: (s.brand as string) || "",
    material: (s.material as string) || "PLA",
    color: (s.color as string) || "",
    colorHex: (s.colorHex as string) || "",
    ...(colorCount > 1 ? { colorCount } : {}),
    ...(colorCount > 1 && rawSecondary && rawSecondary.length > 0
      ? { secondaryColors: rawSecondary }
      : {}),
    ...(finish ? { finish } : {}),
    ...(productLine ? { productLine } : {}),
    weightGrams: (s.weightGrams as number) || 0,
    originalWeightGrams: (s.originalWeightGrams as number) || 1000,
    costPerKg: (s.costPerKg as number) || 0,
    diameterMm: (s.diameterMm as number) || 1.75,
    dateAdded: (s.dateAdded as number) || Date.now(),
    notes: (s.notes as string) || "",
    status: (s.status as SpoolStatus) || "in_stock",
    purchaseStore: (s.purchaseStore as string) || "",
    // default-on-missing para payloads legacy — undefined (não 0) para que a
    // lib caia no lookup de marca.
    tareGrams: typeof s.tareGrams === "number" ? s.tareGrams : undefined,
  };
};

// Intentional starter inventory: new users see a working shelf immediately.
// Missing, empty, or invalid storage returns these samples on reload as well;
// changing that behavior would require an explicit product decision.
const DEFAULT_SPOOLS: FilamentSpool[] = [
  {
    id: "spool-1",
    brand: "Anycubic",
    material: "TPU",
    color: "Laranja",
    colorHex: "#e8722a",
    weightGrams: 90,
    originalWeightGrams: 1000,
    costPerKg: 180,
    diameterMm: 1.75,
    dateAdded: Date.now() - 5 * 86400000,
    notes: "Quase no fim — repor antes do próximo lote de chaveiros.",
    status: "in_stock",
    purchaseStore: "Anycubic Store",
    tareGrams: 127,
  },
  {
    id: "spool-2",
    brand: "Anycubic",
    material: "Resina",
    color: "Azul Translúcido",
    colorHex: "#38bdf8",
    weightGrams: 140,
    originalWeightGrams: 1000,
    costPerKg: 220,
    diameterMm: 1.75,
    dateAdded: Date.now() - 10 * 86400000,
    notes: "Resina lavável em água — cura ao ar livre, sem IPA.",
    status: "in_stock",
    purchaseStore: "Anycubic Store",
    tareGrams: 127,
  },
  {
    id: "spool-3",
    brand: "Prusa",
    material: "PETG",
    color: "Branco",
    colorHex: "#f8fafc",
    weightGrams: 650,
    originalWeightGrams: 1000,
    costPerKg: 149,
    diameterMm: 1.75,
    dateAdded: Date.now() - 15 * 86400000,
    notes: "Excelente para peças mecânicas e suportes.",
    status: "in_stock",
    purchaseStore: "Prusa Research",
    tareGrams: 200,
  },
  {
    id: "spool-4",
    brand: "Polymaker",
    material: "ABS",
    color: "Cinza",
    colorHex: "#94a3b8",
    weightGrams: 950,
    originalWeightGrams: 1000,
    costPerKg: 130,
    diameterMm: 1.75,
    dateAdded: Date.now() - 20 * 86400000,
    notes: "Carretel de papelão — imprimir com câmara fechada.",
    status: "in_stock",
    purchaseStore: "Polymaker Store",
    tareGrams: 140,
  },
  {
    id: "spool-5",
    brand: "Bambu Lab",
    material: "SILK",
    color: "Dourado",
    colorHex: "#eab308",
    weightGrams: 1000,
    originalWeightGrams: 1000,
    costPerKg: 150,
    diameterMm: 1.75,
    dateAdded: Date.now() - 2 * 86400000,
    notes: "Lote novo, acabamento com brilho sedoso.",
    status: "in_stock",
    purchaseStore: "Shopee",
    tareGrams: 210,
  },
  {
    id: "spool-6",
    brand: "eSun",
    material: "PLA",
    color: "Preto",
    colorHex: "#1e293b",
    weightGrams: 720,
    originalWeightGrams: 1000,
    costPerKg: 110,
    diameterMm: 1.75,
    dateAdded: Date.now() - 25 * 86400000,
    notes: "PLA+ de alta resistência para protótipos rápidos.",
    status: "in_stock",
    purchaseStore: "Amazon",
    tareGrams: 220,
  },
];

const loadSpools = (): FilamentSpool[] => {
  if (typeof window === "undefined") return DEFAULT_SPOOLS;
  try {
    const saved = guardedStorage.getItem(SPOOLS_KEY);
    const raw = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_SPOOLS;
    return (raw as Record<string, unknown>[]).map(migrateSpool);
  } catch {
    return DEFAULT_SPOOLS;
  }
};

const persist = (spools: FilamentSpool[]): void => {
  guardedStorage.setItem(SPOOLS_KEY, JSON.stringify(spools));
};

export const useSpoolStore = create<SpoolInventoryState>((set, get) => ({
  spools: loadSpools(),

  addSpool: (spool) => {
    const newSpool: FilamentSpool = {
      ...spool,
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      dateAdded: Date.now(),
    };
    const spools = [...get().spools, newSpool];
    persist(spools);
    set({ spools });
  },

  removeSpool: (id) => {
    const spools = get().spools.filter((s) => s.id !== id);
    persist(spools);
    set({ spools });
  },

  updateSpool: (id, updates) => {
    const spools = get().spools.map((s) =>
      s.id === id ? { ...s, ...updates } : s,
    );
    persist(spools);
    set({ spools });
  },

  // This is the final persistence boundary for calculation-driven stock
  // deductions. Every caller must provide the current validation context so
  // direct/future callers cannot bypass the calculator gate.
  deductWeight: (id, grams, calculationState) => {
    assertPersistableCalculationState(calculationState);
    const spools = get().spools.map((s) =>
      s.id === id
        ? { ...s, weightGrams: Math.max(0, s.weightGrams - grams) }
        : s,
    );
    persist(spools);
    set({ spools });
  },

  getTotalWeight: () => {
    return get().spools.reduce((sum, s) => sum + s.weightGrams, 0);
  },

  getSpoolsByMaterial: (material) => {
    return get().spools.filter(
      (s) => s.material.toLowerCase() === material.toLowerCase(),
    );
  },

  getLowStockSpools: (thresholdGrams) => {
    return get().spools.filter((s) => isLowStockSpool(s, thresholdGrams));
  },

  getVisibleSpools: (filters, sortKey, sortDir) => {
    return sortSpools(filterSpools(get().spools, filters), sortKey, sortDir);
  },
}));
