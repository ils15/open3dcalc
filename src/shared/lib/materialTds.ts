/**
 * Referências técnicas nomeadas (TDS) para comparação de filamentos.
 *
 * Princípio da Phase 6b: nunca exibir "estrelas de força" ou um único número
 * térmico genérico por família de polímero sem fonte. Cada entrada é amarrada
 * a um produto nomeado, revisão da ficha técnica (TDS), carga/norma e
 * orientação do corpo de prova (X-Y vs. Z).
 */

export interface NamedMaterialTds {
  /** ID da família em `materials.ts` (ex.: "pla", "petg", "abs", "asa"). */
  materialFamilyId: string;
  /** Nome exato do produto comercial. */
  productName: string;
  /** Revisão/versão da ficha técnica do fabricante. */
  tdsRevision: string;
  /** Temperatura de deflexão térmica (HDT) a 0.45 MPa (°C), se publicada. */
  hdt045MPaC: number | null;
  /** Temperatura de deflexão térmica (HDT) a 1.8 MPa (°C), se publicada. */
  hdt180MPaC: number | null;
  /** Resistência à tração em X-Y (MPa), se publicada. */
  tensileXYMPa: number | null;
  /** Resistência à tração entre camadas em Z (MPa), se publicada. */
  tensileZMPa: number | null;
  /** Impacto Charpy (kJ/m²), se publicado. */
  charpyImpactKJm2: number | null;
  /** Aviso curto sobre método/orientação/comparabilidade. */
  note: string;
  /** Origem verificada dos dados. */
  source: string;
}

export const NAMED_MATERIAL_TDS: readonly NamedMaterialTds[] = [
  {
    materialFamilyId: "pla",
    productName: "Bambu Lab PLA Basic",
    tdsRevision: "TDS V3.0",
    hdt045MPaC: 57,
    hdt180MPaC: 54,
    tensileXYMPa: 35,
    tensileZMPa: null,
    charpyImpactKJm2: 26.6,
    note: "Valores de TDS do fabricante; não misturar com ensaios de laboratórios diferentes.",
    source: "Bambu Lab TDS V3.0 (referência filamentcalcs.com/tools/material-comparison)",
  },
  {
    materialFamilyId: "petg",
    productName: "Bambu Lab PETG Basic",
    tdsRevision: "TDS V3.0",
    hdt045MPaC: 71,
    hdt180MPaC: 68,
    tensileXYMPa: 51,
    tensileZMPa: 35,
    charpyImpactKJm2: 34.2,
    note: "Queda relevante no eixo Z (tração e impacto) — oriente esforços ao longo das camadas.",
    source: "Bambu Lab TDS V3.0 (referência filamentcalcs.com/tools/material-comparison)",
  },
  {
    materialFamilyId: "petg",
    productName: "Prusament PETG",
    tdsRevision: "Prusa TDS",
    hdt045MPaC: 68,
    hdt180MPaC: 68,
    tensileXYMPa: 47,
    tensileZMPa: 50,
    charpyImpactKJm2: null,
    note: "Tolerância ±0.02 mm; HDT estável entre 0.45 e 1.80 MPa.",
    source: "Prusament PETG Datasheet",
  },
  {
    materialFamilyId: "abs",
    productName: "Bambu Lab ABS",
    tdsRevision: "TDS V3.0",
    hdt045MPaC: 87,
    hdt180MPaC: 84,
    tensileXYMPa: 33,
    tensileZMPa: null,
    charpyImpactKJm2: 39.3,
    note: "Requer câmara fechada e ventilação adequada.",
    source: "Bambu Lab TDS V3.0 (referência filamentcalcs.com/tools/material-comparison)",
  },
  {
    materialFamilyId: "asa",
    productName: "Bambu Lab ASA",
    tdsRevision: "TDS V3.0",
    hdt045MPaC: 100,
    hdt180MPaC: 92,
    tensileXYMPa: 37,
    tensileZMPa: null,
    charpyImpactKJm2: 41.0,
    note: "Boa estabilidade UV para uso externo; requer câmara fechada.",
    source: "Bambu Lab TDS V3.0 (referência filamentcalcs.com/tools/material-comparison)",
  },
  {
    materialFamilyId: "tpu_95a",
    productName: "Bambu Lab TPU 95A HF",
    tdsRevision: "TDS V1.0",
    hdt045MPaC: null,
    hdt180MPaC: null,
    tensileXYMPa: 27.3,
    tensileZMPa: null,
    charpyImpactKJm2: 123.2,
    note: "HDT não publicado pelo fabricante para este grau flexível.",
    source: "Bambu Lab TDS V1.0 (referência filamentcalcs.com/tools/material-comparison)",
  },
  {
    materialFamilyId: "pc",
    productName: "Bambu Lab PC",
    tdsRevision: "TDS V2.0",
    hdt045MPaC: 112,
    hdt180MPaC: 117,
    tensileXYMPa: 62,
    tensileZMPa: null,
    charpyImpactKJm2: 34.8,
    note: "Alta resistência térmica; requer secagem rigorosa e câmara fechada.",
    source: "Bambu Lab TDS V2.0 (referência filamentcalcs.com/tools/material-comparison)",
  },
];

/**
 * Retorna as fichas técnicas nomeadas (TDS) de uma família de material.
 */
export function getNamedTdsForFamily(
  materialFamilyId?: string | null,
): NamedMaterialTds[] {
  if (!materialFamilyId) return [];
  const key = materialFamilyId.trim().toLowerCase();
  return NAMED_MATERIAL_TDS.filter((entry) => entry.materialFamilyId === key);
}
