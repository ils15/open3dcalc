/**
 * Shareable calculation link via URL hash.
 *
 * Serializes calculator state into a compact base64-encoded JSON fragment
 * in the URL hash (`#calc=...`), and restores it on page load.
 *
 * Format: only calculation-relevant fields (no UI state like scroll position,
 * active tab in UI, etc.) to keep URLs compact.
 *
 * Versioning (payload.v) ensures forward compatibility.
 */

import { isValidQuantity } from "@/shared/lib/quantity";
import type {
  MaterialStateFDM,
  MaterialStateResin,
  PrintParameters,
  MachineCosts,
  LaborCosts,
  AdditionalCosts,
  SalesParameters,
  OperationalCosts,
  SoftwareCosts,
  FDMHardware,
  FDMFinishing,
  PostProcessingResin,
  ResinHardware,
  AMSSlot,
  FixedCosts,
} from '@/shared/types'

// ---------------------------------------------------------------------------
// Payload shape (short keys for compact encoding)
// ---------------------------------------------------------------------------

interface CalculationPayload {
  v: 1
  /** Active tab */
  t: 'fdm' | 'resin'

  // --- FDM sections ---
  fm?: MaterialStateFDM
  fp?: PrintParameters
  fc?: MachineCosts
  fh?: FDMHardware
  ff?: FDMFinishing
  fl?: LaborCosts
  fe?: AdditionalCosts
  fs?: SalesParameters
  fo?: OperationalCosts
  fw?: SoftwareCosts

  // --- Resin sections ---
  rm?: MaterialStateResin
  rp?: PrintParameters
  rc?: MachineCosts
  rh?: ResinHardware
  rr?: PostProcessingResin
  rl?: LaborCosts
  re?: AdditionalCosts
  rs?: SalesParameters
  ro?: OperationalCosts
  rw?: SoftwareCosts

  // --- Printer / Marketplace (by ID) ---
  pi?: string
  mi?: string

  // --- AMS ---
  ae?: boolean
  as?: AMSSlot[]

  // --- General ---
  fk?: FixedCosts
  pn?: string
  q?: number
  ip?: number
  tm?: boolean
  es?: Record<string, boolean>
}

// ---------------------------------------------------------------------------
// Result shape returned after decoding
// ---------------------------------------------------------------------------

export interface SharedCalculationState {
  activeTab: 'fdm' | 'resin'
  fdmMaterial?: MaterialStateFDM
  fdmPrintParams?: PrintParameters
  fdmMachine?: MachineCosts
  fdmHardware?: FDMHardware
  fdmFinishing?: FDMFinishing
  fdmLabor?: LaborCosts
  fdmExtras?: AdditionalCosts
  fdmSales?: SalesParameters
  fdmOps?: OperationalCosts
  fdmSoft?: SoftwareCosts
  resinMaterial?: MaterialStateResin
  resinPrintParams?: PrintParameters
  resinMachine?: MachineCosts
  resinHardware?: ResinHardware
  resinPostProcess?: PostProcessingResin
  resinLabor?: LaborCosts
  resinExtras?: AdditionalCosts
  resinSales?: SalesParameters
  resinOps?: OperationalCosts
  resinSoft?: SoftwareCosts
  selectedPrinterId?: string
  selectedMarketplaceId?: string
  fdmAmsEnabled?: boolean
  fdmAmsSlots?: AMSSlot[]
  fixedCosts?: FixedCosts
  productName?: string
  quantity?: number
  infillPercent?: number
  targetMarginMode?: boolean
  enabledSections?: Record<string, boolean>
}

// ---------------------------------------------------------------------------
// Encode
// ---------------------------------------------------------------------------

/**
 * Serializes calculator state into a URL-safe base64 string.
 */
export function encodeCalculationState(
  state: SharedCalculationState,
): string {
  const payload: CalculationPayload = {
    v: 1,
    t: state.activeTab,
  }

  // FDM
  if (state.fdmMaterial) payload.fm = state.fdmMaterial
  if (state.fdmPrintParams) payload.fp = state.fdmPrintParams
  if (state.fdmMachine) payload.fc = state.fdmMachine
  if (state.fdmHardware) payload.fh = state.fdmHardware
  if (state.fdmFinishing) payload.ff = state.fdmFinishing
  if (state.fdmLabor) payload.fl = state.fdmLabor
  if (state.fdmExtras) payload.fe = state.fdmExtras
  if (state.fdmSales) payload.fs = state.fdmSales
  if (state.fdmOps) payload.fo = state.fdmOps
  if (state.fdmSoft) payload.fw = state.fdmSoft

  // Resin
  if (state.resinMaterial) payload.rm = state.resinMaterial
  if (state.resinPrintParams) payload.rp = state.resinPrintParams
  if (state.resinMachine) payload.rc = state.resinMachine
  if (state.resinHardware) payload.rh = state.resinHardware
  if (state.resinPostProcess) payload.rr = state.resinPostProcess
  if (state.resinLabor) payload.rl = state.resinLabor
  if (state.resinExtras) payload.re = state.resinExtras
  if (state.resinSales) payload.rs = state.resinSales
  if (state.resinOps) payload.ro = state.resinOps
  if (state.resinSoft) payload.rw = state.resinSoft

  // Printer / Marketplace
  if (state.selectedPrinterId) payload.pi = state.selectedPrinterId
  if (state.selectedMarketplaceId) payload.mi = state.selectedMarketplaceId

  // AMS
  if (state.fdmAmsEnabled !== undefined) payload.ae = state.fdmAmsEnabled
  if (state.fdmAmsSlots) payload.as = state.fdmAmsSlots

  // General
  if (state.fixedCosts) payload.fk = state.fixedCosts
  if (state.productName) payload.pn = state.productName
  if (state.quantity !== undefined) payload.q = state.quantity
  if (state.infillPercent !== undefined) payload.ip = state.infillPercent
  if (state.targetMarginMode !== undefined) payload.tm = state.targetMarginMode
  if (state.enabledSections) payload.es = state.enabledSections

  const json = JSON.stringify(payload)
  // Use btoa + encodeURIComponent for safe URL transport.
  // encodeURIComponent ensures the JSON string is ASCII-safe first,
  // then btoa produces a base64 string that's URL-safe when placed in a hash.
  return btoa(encodeURIComponent(json))
}

// ---------------------------------------------------------------------------
// Decode
// ---------------------------------------------------------------------------

// A shared link is untrusted input: anyone can craft one. Every field is
// type-checked here so a malformed link can't put a non-string product name,
// a non-numeric quantity or a non-object section into the calculator store
// (fields outside the numeric sections are not re-normalized downstream).

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asObject<T>(value: unknown): T | undefined {
  return isPlainObject(value) ? (value as T) : undefined
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asObjectArray<T>(value: unknown): T[] | undefined {
  return Array.isArray(value) && value.every(isPlainObject)
    ? (value as T[])
    : undefined
}

function asBooleanRecord(value: unknown): Record<string, boolean> | undefined {
  if (!isPlainObject(value)) return undefined
  const out: Record<string, boolean> = {}
  for (const [key, flag] of Object.entries(value)) {
    if (typeof flag === 'boolean') out[key] = flag
  }
  return out
}

/**
 * Deserializes a base64-encoded hash back to calculator state.
 * Returns null if the payload is invalid or uses an incompatible version.
 * Optional fields with the wrong type are dropped instead of being trusted.
 */
export function decodeCalculationState(
  hash: string,
): SharedCalculationState | null {
  let payload: unknown
  try {
    payload = JSON.parse(decodeURIComponent(atob(hash)))
  } catch {
    return null
  }

  if (!isPlainObject(payload) || payload.v !== 1) return null
  if (payload.t !== 'fdm' && payload.t !== 'resin') return null

  const candidate: SharedCalculationState = {
    activeTab: payload.t,

    // FDM
    fdmMaterial: asObject<MaterialStateFDM>(payload.fm),
    fdmPrintParams: asObject<PrintParameters>(payload.fp),
    fdmMachine: asObject<MachineCosts>(payload.fc),
    fdmHardware: asObject<FDMHardware>(payload.fh),
    fdmFinishing: asObject<FDMFinishing>(payload.ff),
    fdmLabor: asObject<LaborCosts>(payload.fl),
    fdmExtras: asObject<AdditionalCosts>(payload.fe),
    fdmSales: asObject<SalesParameters>(payload.fs),
    fdmOps: asObject<OperationalCosts>(payload.fo),
    fdmSoft: asObject<SoftwareCosts>(payload.fw),

    // Resin
    resinMaterial: asObject<MaterialStateResin>(payload.rm),
    resinPrintParams: asObject<PrintParameters>(payload.rp),
    resinMachine: asObject<MachineCosts>(payload.rc),
    resinHardware: asObject<ResinHardware>(payload.rh),
    resinPostProcess: asObject<PostProcessingResin>(payload.rr),
    resinLabor: asObject<LaborCosts>(payload.rl),
    resinExtras: asObject<AdditionalCosts>(payload.re),
    resinSales: asObject<SalesParameters>(payload.rs),
    resinOps: asObject<OperationalCosts>(payload.ro),
    resinSoft: asObject<SoftwareCosts>(payload.rw),

    // Printer / Marketplace (empty IDs count as absent, as before)
    selectedPrinterId: asString(payload.pi) || undefined,
    selectedMarketplaceId: asString(payload.mi) || undefined,

    // AMS
    fdmAmsEnabled: asBoolean(payload.ae),
    fdmAmsSlots: asObjectArray<AMSSlot>(payload.as),

    // General
    fixedCosts: asObject<FixedCosts>(payload.fk),
    productName: asString(payload.pn) || undefined,
    quantity: asFiniteNumber(payload.q),
    infillPercent: asFiniteNumber(payload.ip),
    targetMarginMode: asBoolean(payload.tm),
    enabledSections: asBooleanRecord(payload.es),
  }

  // Keep the decoded object free of undefined keys, as before.
  const state: SharedCalculationState = { activeTab: candidate.activeTab }
  for (const [key, value] of Object.entries(candidate)) {
    if (value !== undefined) {
      ;(state as unknown as Record<string, unknown>)[key] = value
    }
  }
  return state
}

// ---------------------------------------------------------------------------
// URL helpers
// ---------------------------------------------------------------------------

const HASH_PREFIX = '#calc='

/**
 * Checks if the current URL has a shared calculation hash.
 */
export function hasSharedCalculation(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.location.hash.startsWith(HASH_PREFIX)
  )
}

/**
 * Gets the shared calculation data from the URL hash.
 */
export function getSharedCalculation(): SharedCalculationState | null {
  if (!hasSharedCalculation()) return null
  const hash = window.location.hash.replace(HASH_PREFIX, '')
  const decoded = decodeCalculationState(hash)
  if (!decoded) return null
  if (decoded.quantity !== undefined && !isValidQuantity(decoded.quantity)) {
    return null
  }
  // Keep the slot configuration for the future Phase 7m work, but never
  // activate the incomplete beta pricing path from a shared URL.
  return { ...decoded, fdmAmsEnabled: false }
}

/**
 * Generates a shareable URL with the current calculation state.
 */
export function generateShareUrl(state: SharedCalculationState): string {
  const encoded = encodeCalculationState(state)
  const url = new URL(window.location.href)
  url.hash = `${HASH_PREFIX}${encoded}`
  return url.toString()
}
