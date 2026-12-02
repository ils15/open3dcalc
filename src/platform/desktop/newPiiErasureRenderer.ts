import { isBetaChannel } from "@/shared/config/betaChannel";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useConsentStore } from "@/shared/stores/consentStore";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import { useWizardStore } from "@/shared/stores/wizardStore";
import { setDemoPersistenceSuppressed } from "@/shared/lib/manifestStorage";
import { setWithdrawalPending } from "@/shared/lib/localDataLifecycle";

export const NEW_PII_RENDERER_CLEAR_RESULT_EVENT =
  "open3dcalc:desktop-erasure-clear-result";

const LEGACY_DESKTOP_LOCAL_STORAGE_PII_KEYS = [
  "open3dcalc_customers_v1",
  "open3dcalc_quotes_v1",
  "open3dcalc_history_v2",
] as const;

interface RendererClearRequest {
  requestId: string;
  token: string;
}

export interface DesktopErasureRendererOptions {
  /** Synchronously unmount every React subtree that may retain transient PII. */
  teardown: () => void;
}

/** Install the main-originated, profile-authenticated in-memory clear handler. */
export function installDesktopNewPiiErasureRenderer(
  options: DesktopErasureRendererOptions,
): () => void {
  if (isBetaChannel || typeof window === "undefined") return () => undefined;
  const api = window.electronAPI?.erasure.newPii;
  if (!api) return () => undefined;

  const inFlight = new Set<string>();
  return api.onRendererClearRequested((request) => {
    void handleRendererClear(api, request, inFlight, options.teardown);
  });
}

async function handleRendererClear(
  api: NonNullable<Window["electronAPI"]>["erasure"]["newPii"],
  request: RendererClearRequest,
  inFlight: Set<string>,
  teardown: () => void,
): Promise<void> {
  if (
    typeof request?.requestId !== "string" ||
    request.requestId.length === 0 ||
    typeof request.token !== "string" ||
    request.token.length === 0 ||
    inFlight.has(request.requestId)
  ) {
    return;
  }
  inFlight.add(request.requestId);

  let clearFailed = false;
  try {
    // This is the boundary for transient customer/quote/history data held by
    // form state, dialogs, route components and other React-local state. The
    // caller replaces the root with a PII-free lock view synchronously.
    teardown();
  } catch {
    dispatchResult({ requestId: request.requestId, state: "clear_failed" });
    inFlight.delete(request.requestId);
    return;
  }

  // Root unmount drops React-local state, but these module-level Zustand
  // singletons remain reachable. Clear the transient user-entered name/undo
  // fields and demo snapshot before clearing persisted PII-store mirrors.
  const clearStores = [
    () => {
      setDemoPersistenceSuppressed(false);
      useDemoModeStore.setState({ isActive: false, snapshot: null });
    },
    () =>
      useCalculatorStore.setState({
        productName: "",
        history: [],
        lastHistoryKey: null,
      }),
    () => {
      const { draft } = useWizardStore.getState();
      useWizardStore.setState({ draft: { ...draft, productName: "" } });
    },
    () => useCustomerStore.setState({ customers: [], searchQuery: "" }),
    () =>
      useQuoteStore.setState({ quotes: [], nextNumber: 1, searchQuery: "" }),
    () => useHistoryStore.setState({ entries: [], search: "" }),
    () =>
      useConsentStore.setState({
        consentGiven: false,
        consentDate: null,
        receipt: null,
        receiptDigest: null,
        withdrawnReceipts: [],
        migrationConsentGiven: false,
        migrationConsentDate: null,
        migrationReceipt: null,
        migrationReceiptDigest: null,
        withdrawnMigrationReceipts: [],
      }),
  ];
  for (const clear of clearStores) {
    try {
      // Zustand setState updates the live store synchronously. The persistence
      // adapters may refuse these writes under main's erasure lock; the ack is
      // specifically for memory, while main owns durable deletion and rescan.
      clear();
    } catch {
      clearFailed = true;
    }
  }

  // v1.14.0 mirrored these exact legacy PII stores into the Electron
  // renderer's localStorage. Preserve every other key and refuse to ack unless
  // each historical PII key is verifiably absent from this Desktop origin.
  let legacyStorage: Storage | null = null;
  try {
    legacyStorage = window.localStorage;
  } catch {
    clearFailed = true;
  }
  if (legacyStorage) {
    for (const key of LEGACY_DESKTOP_LOCAL_STORAGE_PII_KEYS) {
      try {
        legacyStorage.removeItem(key);
      } catch {
        clearFailed = true;
      }
    }
    for (const key of LEGACY_DESKTOP_LOCAL_STORAGE_PII_KEYS) {
      try {
        if (legacyStorage.getItem(key) !== null) clearFailed = true;
      } catch {
        clearFailed = true;
      }
    }
  }

  if (clearFailed) {
    dispatchResult({ requestId: request.requestId, state: "clear_failed" });
    inFlight.delete(request.requestId);
    return;
  }

  // Main's durable erasure lock is still held until all acks and the final
  // rescan. Releasing this renderer-only withdrawal mirror now avoids a stale
  // local block after erasure; main remains authoritative throughout.
  setWithdrawalPending(false);

  try {
    const result = await api.ackRendererCleared(
      request.token,
      request.requestId,
    );
    dispatchResult({ requestId: request.requestId, ...result });
  } catch {
    // No ack means the durable main journal remains pending. The owning UI
    // checks main status and never turns this renderer-side event into success.
    dispatchResult({
      requestId: request.requestId,
      state: "ack_failed",
    });
  } finally {
    inFlight.delete(request.requestId);
  }
}

function dispatchResult(detail: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(NEW_PII_RENDERER_CLEAR_RESULT_EVENT, { detail }),
  );
}
