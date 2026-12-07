import { create } from "zustand";
import { guardedStorage } from "@/shared/lib/manifestStorage";

/**
 * Layout mode preference — V2.0 Wave 1 (Adaptive Layouts).
 *
 * The app can present the calculator through different surfaces:
 * - "classic": section-based calculator (SectionNav + ResultsPanel) — the
 *   only surface implemented in W1; the others fall back to it until W3/W4.
 * - "guided": step-by-step wizard (W4 — not implemented yet).
 * - "bento": compact card grid (W3 — not implemented yet).
 *
 * Why a separate store instead of a calculatorStore field: `layoutMode` is an
 * ergonomic UI preference and MUST stay out of the calculator undo snapshot.
 * calculatorStore.captureSnapshot() whitelists data fields, but collocating
 * the preference there would still tempt future undo bugs (undoing a cost
 * edit would revert the layout the user chose). Keeping it in its own store
 * makes the isolation structural, not conventional.
 *
 * The sidebar presentation is an independent preference in this same store.
 * The original payload was a layout-mode string, so that format remains valid;
 * once a sidebar mode is selected, the registered key stores a small composite
 * preference object. No second storage key or persistence system is created.
 *
 * Persistence follows the colorPalette pattern: manual guardedStorage calls
 * against the SPEC-01 registered key, so the manifest gate owns the privacy
 * decision (class `ui_preference`, sync never, plaintext allowed).
 */
export const LAYOUT_STORAGE_KEY = "open3dcalc_layout_v1";

export type LayoutMode = "classic" | "guided" | "bento" | "farm";
export type SidebarMode = "compact" | "tabs" | "dock" | "expanded";
export type CompactView = "chart" | "bars";
export type StockView = "shelf" | "manager";
export type WorkspaceWidth = "focused" | "standard" | "wide";

const DEFAULT_LAYOUT_MODE: LayoutMode = "classic";
export const DEFAULT_SIDEBAR_MODE: SidebarMode = "compact";
export const DEFAULT_COMPACT_VIEW: CompactView = "chart";
export const DEFAULT_WORKSPACE_WIDTH: WorkspaceWidth = "standard";
const VALID_LAYOUT_MODES: readonly LayoutMode[] = [
  "classic",
  "guided",
  "bento",
  "farm",
];
const VALID_SIDEBAR_MODES: readonly SidebarMode[] = [
  "compact",
  "tabs",
  "dock",
  "expanded",
];
const VALID_COMPACT_VIEWS: readonly CompactView[] = ["chart", "bars"];
const VALID_STOCK_VIEWS: readonly StockView[] = ["shelf", "manager"];
const VALID_WORKSPACE_WIDTHS: readonly WorkspaceWidth[] = [
  "focused",
  "standard",
  "wide",
];

interface LayoutPreferences {
  layoutMode: LayoutMode;
  sidebarMode: SidebarMode;
  /** Default visualization inside the compact results card. */
  compactView: CompactView;
  /** My Workshop stock presentation; absent = the shelf default. */
  stockView?: StockView;
  /** Studio container width profile for laptop vs standard vs ultrawide displays. */
  workspaceWidth: WorkspaceWidth;
}

function isLayoutMode(value: unknown): value is LayoutMode {
  return (VALID_LAYOUT_MODES as readonly string[]).includes(value as string);
}

function isSidebarMode(value: unknown): value is SidebarMode {
  return (VALID_SIDEBAR_MODES as readonly string[]).includes(value as string);
}

function isCompactView(value: unknown): value is CompactView {
  return (VALID_COMPACT_VIEWS as readonly string[]).includes(value as string);
}

function isStockView(value: unknown): value is StockView {
  return (VALID_STOCK_VIEWS as readonly string[]).includes(value as string);
}

function isWorkspaceWidth(value: unknown): value is WorkspaceWidth {
  return (VALID_WORKSPACE_WIDTHS as readonly string[]).includes(
    value as string,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function defaultPreferences(): LayoutPreferences {
  return {
    layoutMode: DEFAULT_LAYOUT_MODE,
    sidebarMode: DEFAULT_SIDEBAR_MODE,
    compactView: DEFAULT_COMPACT_VIEW,
    workspaceWidth: DEFAULT_WORKSPACE_WIDTH,
  };
}

/** Read either the legacy layout-only string or the composite preference. */
function loadLayoutPreferences(): LayoutPreferences {
  if (typeof window === "undefined") return defaultPreferences();
  try {
    const saved = guardedStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!saved) return defaultPreferences();
    const parsed: unknown = JSON.parse(saved);
    if (isLayoutMode(parsed)) {
      return {
        layoutMode: parsed,
        sidebarMode: DEFAULT_SIDEBAR_MODE,
        compactView: DEFAULT_COMPACT_VIEW,
        workspaceWidth: DEFAULT_WORKSPACE_WIDTH,
      };
    }
    if (
      isRecord(parsed) &&
      isLayoutMode(parsed.layoutMode) &&
      isSidebarMode(parsed.sidebarMode)
    ) {
      return {
        layoutMode: parsed.layoutMode,
        sidebarMode: parsed.sidebarMode,
        compactView: isCompactView(parsed.compactView)
          ? parsed.compactView
          : DEFAULT_COMPACT_VIEW,
        ...(isStockView(parsed.stockView)
          ? { stockView: parsed.stockView }
          : {}),
        workspaceWidth: isWorkspaceWidth(parsed.workspaceWidth)
          ? parsed.workspaceWidth
          : DEFAULT_WORKSPACE_WIDTH,
      };
    }
  } catch {
    return defaultPreferences();
  }
  return defaultPreferences();
}

function hasCompositePayload(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const saved = guardedStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!saved) return false;
    const parsed: unknown = JSON.parse(saved);
    return (
      isRecord(parsed) &&
      isLayoutMode(parsed.layoutMode) &&
      isSidebarMode(parsed.sidebarMode)
    );
  } catch {
    return false;
  }
}

function persistPreferences(
  preferences: LayoutPreferences,
  forceComposite: boolean,
): void {
  if (forceComposite || hasCompositePayload()) {
    const { workspaceWidth, compactView, ...rest } = preferences;
    const wirePayload = {
      ...rest,
      ...(compactView !== DEFAULT_COMPACT_VIEW ? { compactView } : {}),
      ...(workspaceWidth !== DEFAULT_WORKSPACE_WIDTH ? { workspaceWidth } : {}),
    };
    guardedStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(wirePayload));
    return;
  }
  // Preserve the original wire format until the user chooses a composite option.
  guardedStorage.setItem(
    LAYOUT_STORAGE_KEY,
    JSON.stringify(preferences.layoutMode),
  );
}

interface LayoutState extends LayoutPreferences {
  setLayoutMode: (mode: LayoutMode) => void;
  setSidebarMode: (mode: SidebarMode) => void;
  setCompactView: (view: CompactView) => void;
  setStockView: (view: StockView) => void;
  setWorkspaceWidth: (width: WorkspaceWidth) => void;
  cycleWorkspaceWidth: () => void;
}

const initialPreferences = loadLayoutPreferences();

export const useLayoutStore = create<LayoutState>((set) => ({
  ...initialPreferences,

  setLayoutMode: (mode) => {
    set((state) => {
      const preferences: LayoutPreferences = {
        layoutMode: mode,
        sidebarMode: state.sidebarMode,
        compactView: state.compactView,
        ...(state.stockView ? { stockView: state.stockView } : {}),
        workspaceWidth: state.workspaceWidth,
      };
      persistPreferences(preferences, false);
      return preferences;
    });
  },

  setSidebarMode: (mode) => {
    set((state) => {
      const preferences: LayoutPreferences = {
        layoutMode: state.layoutMode,
        sidebarMode: mode,
        compactView: state.compactView,
        ...(state.stockView ? { stockView: state.stockView } : {}),
        workspaceWidth: state.workspaceWidth,
      };
      // Selecting any sidebar mode opts into the composite format, including
      // compact, so the independent choice survives a reload.
      persistPreferences(preferences, true);
      return preferences;
    });
  },

  setCompactView: (view) => {
    set((state) => {
      const preferences: LayoutPreferences = {
        layoutMode: state.layoutMode,
        sidebarMode: state.sidebarMode,
        compactView: view,
        ...(state.stockView ? { stockView: state.stockView } : {}),
        workspaceWidth: state.workspaceWidth,
      };
      persistPreferences(preferences, true);
      return preferences;
    });
  },

  setStockView: (view) => {
    set((state) => {
      const preferences: LayoutPreferences = {
        layoutMode: state.layoutMode,
        sidebarMode: state.sidebarMode,
        compactView: state.compactView,
        stockView: view,
        workspaceWidth: state.workspaceWidth,
      };
      persistPreferences(preferences, true);
      return preferences;
    });
  },

  setWorkspaceWidth: (width) => {
    set((state) => {
      const preferences: LayoutPreferences = {
        layoutMode: state.layoutMode,
        sidebarMode: state.sidebarMode,
        compactView: state.compactView,
        ...(state.stockView ? { stockView: state.stockView } : {}),
        workspaceWidth: width,
      };
      persistPreferences(preferences, true);
      return preferences;
    });
  },

  cycleWorkspaceWidth: () => {
    set((state) => {
      const order: readonly WorkspaceWidth[] = ["focused", "standard", "wide"];
      const nextIndex =
        (order.indexOf(state.workspaceWidth) + 1) % order.length;
      const nextWidth = order[nextIndex] ?? DEFAULT_WORKSPACE_WIDTH;
      const preferences: LayoutPreferences = {
        layoutMode: state.layoutMode,
        sidebarMode: state.sidebarMode,
        compactView: state.compactView,
        ...(state.stockView ? { stockView: state.stockView } : {}),
        workspaceWidth: nextWidth,
      };
      persistPreferences(preferences, true);
      return preferences;
    });
  },
}));
