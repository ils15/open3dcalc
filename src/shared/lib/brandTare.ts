/**
 * Tara (peso do carretel) por marca de filamento — folha estática.
 *
 * A tara é o peso da bobina vazia (carretel + anel + selagem). Ela é subtraída
 * do peso ATUAL medido na balança para dar o peso líquido de plástico
 * realmente disponível (`filamentRemaining.remainingNetGrams`).
 *
 * Os valores são de catálogo/fabricante (benchmark Creative3DP Tools, set/2026):
 * Bambu Lab 210 g, Prusament 194 g, Polymaker (carretel de papelão) 140 g e
 * Anycubic 127 g. Variações de lote existem (Bambu 208–216 g), por isso o
 * usuário pode sempre informar uma tara manual por carretel — este módulo é
 * apenas o fallback razoável, nunca a autoridade.
 *
 * NÃO é CRUD nem tabela do banco: é dado estático de leitura. A edição
 * individual de carretel fica no override do carretel (Wave B).
 */

/** Entrada da tabela estática de tara por marca. */
export interface BrandTareEntry {
  /** Nome canônico da marca (ex.: "Bambu Lab"). */
  brand: string;
  /** Peso nominal do carretel vazio, em gramas. */
  tareGrams: number;
  /** Tipo/construção do carretel (plástico, papelão, reutilizável + core). */
  spoolType?: string;
  /** Limite inferior observado/catalogado da tara, em gramas. */
  minTareGrams?: number;
  /** Limite superior observado/catalogado da tara (pior caso para planejamento). */
  maxTareGrams?: number;
  /** Origem/referência da medição ou catálogo. */
  source?: string;
  /** Data da última conferência (AAAA-MM). */
  verifiedDate?: string;
}

/** Tabela estática de tara por marca (g). */
export const BRAND_TARE_GRAMS: readonly BrandTareEntry[] = [
  {
    brand: "Bambu Lab",
    tareGrams: 210,
    spoolType: "Carretel plástico padrão (catálogo)",
    minTareGrams: 208,
    maxTareGrams: 216,
    source: "Creative3DP Tools benchmark",
    verifiedDate: "2026-09",
  },
  {
    brand: "Bambu Lab (reutilizável + core)",
    tareGrams: 253,
    spoolType: "Carretel reutilizável com core de papelão (37–38 g)",
    minTareGrams: 245,
    maxTareGrams: 255,
    source: "filamentcalcs.com methodology (revisão out/2026)",
    verifiedDate: "2026-10",
  },
  {
    brand: "Prusament",
    tareGrams: 194,
    spoolType: "Carretel plástico/papelão Prusament",
    minTareGrams: 190,
    maxTareGrams: 201,
    source: "Creative3DP Tools / Prusa docs",
    verifiedDate: "2026-09",
  },
  {
    brand: "Polymaker",
    tareGrams: 140, // carretel de papelão
    spoolType: "Carretel de papelão",
    minTareGrams: 135,
    maxTareGrams: 148,
    source: "Creative3DP Tools benchmark",
    verifiedDate: "2026-09",
  },
  {
    brand: "Anycubic",
    tareGrams: 127,
    spoolType: "Carretel plástico padrão",
    minTareGrams: 124,
    maxTareGrams: 132,
    source: "Creative3DP Tools benchmark",
    verifiedDate: "2026-09",
  },
  {
    brand: "eSun",
    tareGrams: 225,
    spoolType: "Carretel plástico padrão",
    minTareGrams: 215,
    maxTareGrams: 235,
    source: "Referência comunitária (confirmar na balança)",
    verifiedDate: "2026-12",
  },
];

/** Origem dos valores — exibida na UI junto à tabela. */
export const BRAND_TARE_SOURCE_NOTE =
  "Tara por marca de catálogo/fabricante (set–dez/2026): Bambu Lab 210 g " +
  "(208–216 g), Bambu reutilizável + core 253 g, Prusament 194 g, Polymaker " +
  "(papelão) 140 g, Anycubic 127 g, eSun 225 g. Variações de lote existem; " +
  "uma tara manual por carretel sempre vence esta tabela.";

/** Normaliza um nome de marca para lookup: trim, lowercase, espaços colapsados. */
function normalizeBrand(brand: string): string {
  return brand.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Resolve a entrada completa de tara de uma marca pelo nome; `null` quando
 * desconhecida/ausente.
 */
export function lookupBrandTareEntry(
  brand?: string | null,
): BrandTareEntry | null {
  if (typeof brand !== "string") return null;
  const needle = normalizeBrand(brand);
  if (!needle) return null;

  for (const entry of BRAND_TARE_GRAMS) {
    if (normalizeBrand(entry.brand) === needle) return entry;
  }
  for (const entry of BRAND_TARE_GRAMS) {
    const key = normalizeBrand(entry.brand);
    if (needle.includes(key) || key.includes(needle)) return entry;
  }
  return null;
}

/** Faixa de tara (min, nominal e max) em gramas. */
export interface BrandTareRange {
  minGrams: number;
  nominalGrams: number;
  maxGrams: number;
}

/**
 * Faixa de tara da marca para planejamento conservador (pior caso = `maxGrams`).
 * Retorna `{ minGrams: 0, nominalGrams: 0, maxGrams: 0 }` se desconhecida.
 */
export function lookupBrandTareRange(brand?: string | null): BrandTareRange {
  const entry = lookupBrandTareEntry(brand);
  if (!entry) return { minGrams: 0, nominalGrams: 0, maxGrams: 0 };
  const minGrams = entry.minTareGrams ?? entry.tareGrams;
  const maxGrams = entry.maxTareGrams ?? entry.tareGrams;
  return {
    minGrams: Math.min(minGrams, entry.tareGrams, maxGrams),
    nominalGrams: entry.tareGrams,
    maxGrams: Math.max(minGrams, entry.tareGrams, maxGrams),
  };
}

/**
 * Tara de uma marca pelo nome, em gramas; 0 quando desconhecida/ausente.
 *
 * A normalização é só na chave de lookup (o nome que o usuário persistiu na
 * store nunca é mutado). Depois do match exato, aceita match parcial
 * defensivo nos dois sentidos — o campo `brand` do carretel chega como nome
 * de loja ("Bambu Lab X1C 3kg") ou apelido curto ("Bambu"), e nenhum dos dois
 * é igual ao nome canônico da tabela.
 */
export function lookupBrandTare(brand?: string | null): number {
  return lookupBrandTareEntry(brand)?.tareGrams ?? 0;
}
