export type Language = "pt-BR" | "en-US";

export type MaterialType =
  | "pla"
  | "pla_silk"
  | "pla_plus"
  | "petg"
  | "abs"
  | "asa"
  | "tpu_85a"
  | "tpu_95a"
  | "nylon_pa6"
  | "nylon_pa12"
  | "pc"
  | "pc_abs"
  | "pla_cf"
  | "petg_cf"
  | "nylon_cf"
  | "pla_wood"
  | "pla_metal"
  | "hips"
  | "pva"
  | "pp"
  | "peek"
  | "peek_cf"
  | "ultem";

export interface Material {
  id: string;
  name: string;
  density: number;
  avgPrice: number;
  type: "fdm" | "resin";
}

export interface PrinterProfile {
  id: string;
  name: string;
  brand: string;
  power: number;
  value: number;
  usefulLife: number;
  maintenancePerHour: number;
  image?: string;
  maxFilaments?: number;
  /** Free-form labels used to organize custom printers. Normalized (trimmed, lowercased) on write. */
  tags?: string[];
  /** Print technology — drives fallback thumbnail art and UI badges. */
  technology?: "fdm" | "resin";
  /** Build volume in millimeters. Derived from cm³ (perfect cube) when only cm³ is known. */
  buildVolumeMm?: { x: number; y: number; z: number };
  /** Standard nozzle diameter in millimeters (FDM only). */
  nozzleDiameterMm?: number;
  /** Maximum print speed in mm/s. */
  maxSpeedMmS?: number;
  /** Official manufacturer page for the printer. Opened by the user; the app makes zero network calls. */
  websiteUrl?: string;
}

export interface AMSSlot {
  enabled: boolean;
  materialType: string;
  costPerKg: number;
  weightUsedGrams: number;
  purgeWeightGrams: number;
  transitionPurgeGrams: number;
  density: number;
  spoolEfficiency: number;
  color: string;
  spoolId?: string;
}

export interface Marketplace {
  id: string;
  name: string;
  feePercent: number;
  feeFixed: number;
  hasFreeShipping: boolean;
  shippingFeePercent?: number;
  /** Stylized original artwork (SVG) shown as a thumbnail. Never a registered trademark logo. */
  logo?: string;
  /** Date when feePercent/feeFixed were last reviewed (YYYY-MM-DD). */
  verifiedAt?: string;
}

export interface MaterialStateFDM {
  type: string;
  weightUsed: number;
  purgeWeight: number;
  costPerKg: number;
  density: number;
  spoolEfficiency: number;
}

/**
 * Physical filament parameters consumed by the estimation path (D-EA2, GA-2).
 *
 * Both fields are FDM-only (resin has no filament) and previously lived as
 * hardcoded literals at the call sites: `purgePercent: 10` in `StlPreview`
 * (the sole consumer, inflating every weight by 10% with no control) and
 * `1.75` in the time estimator / G-code anchor (±0.05 mm ≈ 5.7% volume).
 *
 * Kept in a dedicated slice — NOT in `MaterialStateFDM`, which is the
 * cost/material state (`ComputeStoreInput`, pricing) and already carries a
 * `purgeWeight` in grams (cost-side) that is a different concept from an
 * estimation-side percentage. Mirrors the `fdmSlicerProfile` slice (D-EA1):
 * default constant + sanitize + resolve + migration on every persistence
 * path.
 */
export interface FdmFilamentParams {
  /**
   * Purge/wipe percentage added on top of the extruded weight (AMS color
   * changes, wipe tower into infill). Default 10 — behavior-preserving with
   * the previous hardcoded literal; 0 disables purge entirely.
   */
  purgePercent: number;
  /**
   * Filament diameter in mm. Default 1.75 (single-sourced from
   * `DEFAULT_FILAMENT_DIAMETER_MM`). Tolerance ±0.05 mm ≈ 5.7% volume
   * variance, now modeled instead of assumed.
   */
  filamentDiameterMm: number;
  /**
   * Override manual da vazão volumétrica máxima (MVS) em mm³/s (D-EA4).
   *
   * Não é um limite de velocidade — é o teto de VAZÃO (`Q = layerH × lineW ×
   * speed`) que o hotend entrega: high-flow (volcano/CHT) dobra o MVS de uma
   * boca stock, e sem esse campo o estimador promete tempos impossíveis para
   * quem tem hardware rápido (root cause #8). O campo é AUSENTE por default —
   * sem override, o estimador usa a tabela do material (`filamentProfiles`),
   * byte-identical ao comportamento pré-D-EA4; um default numérico fixo
   * quebraria essa byte-identicality (PLA 15 vs PETG 12 vs TPU 5).
   *
   * Validação: finito e > 0 sobrevivem (`sanitizeFdmFilament`); 0/negativo
   * geraria divisão por zero no clamp. LGPD: preferência local, sem coleta.
   */
  maxVolumetricSpeedMm3PerS?: number;
}

export interface MaterialStateResin {
  type: string;
  volumeUsedMl: number;
  costPerLiter: number;
  density: number;
  wasteMarginPercent: number;
  /** Weight in grams, wired from STL parsing (optional, backward compatible). */
  weightUsed?: number;
}

export interface PrintParameters {
  printTimeHours: number;
  printerPowerWatts: number;
  energyCostPerKwh: number;
  failureMode: "none" | "percent" | "fixed";
  failureValue: number;
  riskMultiplier: number;
  heatUpTimeMinutes: number;
  heatUpPowerPercent: number;
}

/**
 * Perfil de fatiamento FDM do usuário — espelha as premissas reais do slicer
 * para o estimador parar de rodar em constantes (D-EA1, GA-1).
 *
 * Defaults idênticos aos fallbacks dos estimadores (`VOLUME_DEFAULTS` em
 * `stlParser.ts` + `DEFAULT_SETTINGS.printSpeedMmPerS` em
 * `printTimeEstimator.ts`); entrada ausente/NaN/inválida cai neles
 * (migration-safe, nunca propaga NaN para o cálculo).
 */
export interface FdmSlicerProfile {
  /** Perímetros laterais. Padrão 2. */
  wallCount: number;
  /** Largura da linha extrudada em mm. Padrão 0,42 (bico de 0,4). */
  lineWidthMm: number;
  /** Camadas sólidas de topo. Padrão 4. */
  topLayers: number;
  /** Camadas sólidas de base. Padrão 4. */
  bottomLayers: number;
  /** Altura de camada em mm. Padrão 0,2. */
  layerHeightMm: number;
  /** Velocidade de impressão em mm/s. Padrão 60. */
  printSpeedMmPerS: number;
}

export interface MachineCosts {
  enabled: boolean;
  machineCost: number;
  depreciationMonths: number;
  hoursPerMonth: number;
  maintenanceEnabled: boolean;
  maintenanceCost: number;
}

export interface FDMHardware {
  enabled: boolean;
  nozzleEnabled: boolean;
  nozzleCost: number;
  nozzleLifespanKg: number;
  bedEnabled: boolean;
  bedAdhesionCost: number;
}

export interface FDMFinishing {
  enabled: boolean;
  suppliesCost: number;
}

export interface ResinHardware {
  enabled: boolean;
  lcdCost: number;
  lcdLifespanHours: number;
  fepCost: number;
  fepLifespanPrints: number;
}

export interface PostProcessingResin {
  washingEnabled: boolean;
  alcoholCostPerLiter: number;
  alcoholVolumeLiters: number;
  /**
   * Meio de lavagem da peça curada.
   * "water" — resina lavável em água: a peça é lavada com água corrente,
   *           então NÃO consome álcool (custo de lavagem = 0).
   * "alcohol" — lavagem em IPA/álcool (default histórico).
   * Ausente = "alcohol" — compatibilidade byte-identical com dados antigos.
   */
  washType?: "alcohol" | "water";
  curingEnabled: boolean;
  curingTimeMinutes: number;
  curingPowerWatts: number;
}

export interface LaborCosts {
  enabled: boolean;
  setupTimeMinutes: number;
  postProcessingTimeMinutes: number;
  hourlyRate: number;
}

export interface FixedCosts {
  enabled: boolean;
  monthlyCost: number;
  monthlyPrintHours: number;
}

export interface OperationalCosts {
  enabled: boolean;
  ppeCostPerPrint: number;
  carbonIntensity: number;
}

export interface SoftwareCosts {
  enabled: boolean;
  slicerMonthlyCost: number;
  modelFileCost: number;
}

export interface AdditionalCosts {
  extrasCost: number;
}

export interface VolumeDiscount {
  minQuantity: number;
  discountPercent: number;
}

export interface SalesParameters {
  packagingCost: number;
  shippingCost: number;
  taxPercent: number;
  marketplaceFeePercent: number;
  /** Fixed marketplace fee applied to each calculated unit; absent in legacy saves. */
  marketplaceFeeFixed?: number;
  profitMarginPercent: number;
  volumeDiscounts: VolumeDiscount[];
  /** Takes the quantity tier off the price; absent or false keeps the legacy maths. */
  volumeDiscountOnPrice?: boolean;
}

export interface CalculationResult {
  materialCost: number;
  energyCost: number;
  machineCost: number;
  hardwareCost: number;
  consumablesCost: number;
  laborCost: number;
  softwareCost: number;
  failureCost: number;
  extrasCost: number;
  postProcessingCost: number;
  subtotal: number;
  totalCost: number;
  sellPrice: number;
  profit: number;
  marketplaceFee: number;
  taxAmount: number;
  costPerGram: number;
  costPerUnit: number;
  unitWeight: number;
  estimatedPrintTime: number;
  targetMarginPercent: number;
  breakEvenPrice: number;
  actualMargin: number;
  carbonFootprintGrams: number;
  /** Net profit per billable hour, rounded to 2 decimals (Fase 2 #70). 0 when total hours <= 1e-9. */
  profitPerHour?: number;
  /** Billable hours behind profitPerHour: (print + post + setup minutes) / 60. */
  totalHoursForProfit?: number;
  /** True when taxPercent + marketplaceFeePercent >= 100%, making profit impossible. */
  feesConsumePrice?: boolean;
  /** Combined tax + marketplace fee percent used in the calculation. */
  totalFeePercent?: number;
}

export { type Customer, type CustomerFormData } from "./customer.js";
export { type Quote, type QuoteItem, type QuoteFormData } from "./quote.js";
export { type Product, type ProductFormData } from "./product.js";
export { type EstimationMode, type EstimateOptions } from "./estimation.js";

export interface HistoryEntry {
  id: string;
  timestamp: number;
  type: "fdm" | "resin";
  name: string;
  summary: string;
  totalCost: number;
  sellPrice: number;
  profit: number;
  result: CalculationResult;
  snapshot: CalculationSnapshot | null;
}

export interface CalculationSnapshot {
  id: string;
  timestamp: number;
  type: "fdm" | "resin";
  summary: string;
  spoolId?: string | null;
  fdmAmsEnabled?: boolean;
  fdmAmsSlots?: AMSSlot[];
  fdmMaterial: MaterialStateFDM;
  fdmPrintParams: PrintParameters;
  /** Slicer profile used by the STL estimators (D-EA1). Absent on old snapshots → keep current. */
  fdmSlicerProfile?: FdmSlicerProfile;
  /**
   * D-EA2 filament params (purge/diameter). Optional: snapshots written
   * before D-EA2 lack it and fall back to the store defaults on restore.
   */
  fdmFilament?: FdmFilamentParams;
  fdmMachine: MachineCosts;
  fdmHardware: FDMHardware;
  fdmFinishing: FDMFinishing;
  fdmLabor: LaborCosts;
  fdmExtras: AdditionalCosts;
  fdmSales: SalesParameters;
  fdmOps: OperationalCosts;
  fdmSoft: SoftwareCosts;
  fixedCosts: FixedCosts;
  resinMaterial: MaterialStateResin;
  resinPrintParams: PrintParameters;
  resinPostProcess: PostProcessingResin;
  resinMachine: MachineCosts;
  resinHardware: ResinHardware;
  resinLabor: LaborCosts;
  resinExtras: AdditionalCosts;
  resinSales: SalesParameters;
  resinOps: OperationalCosts;
  resinSoft: SoftwareCosts;
  selectedPrinterId: string;
  selectedMarketplaceId: string;
  productName: string;
  quantity: number;
  infillPercent: number;
  targetMarginMode: boolean;
  enabledSections: Record<string, boolean>;
  results: CalculationResult | null;
}
