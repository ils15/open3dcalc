import { unstable_batchedUpdates } from "react-dom";
import type { Customer, HistoryEntry, Quote } from "@/shared/types";
import { useCustomerStore } from "@/shared/stores/customerStore";
import { useQuoteStore } from "@/shared/stores/quoteStore";
import { useHistoryStore } from "@/shared/stores/historyStore";
import { hasUnresolvedConsentWithdrawal } from "@/shared/stores/consentStore";
import {
  webPiiDatabase,
  WebPiiDatabaseError,
  type WebPiiDatabase,
  type WebPiiPersistedSnapshot,
} from "./webPiiDatabase";
import {
  clearWebPiiHydrationSnapshot,
  prepareWebPiiHydrationSnapshot,
  withoutWebPiiPersistence,
  withoutWebPiiPersistenceAsync,
} from "./webPiiPersistence";
import {
  isWithdrawalPending,
  setWithdrawalPending,
} from "./localDataLifecycle";

function readLegacyLocalStorage(key: string): string | null {
  if (typeof window === "undefined") {
    throw new WebPiiDatabaseError("legacy_read_failed");
  }
  return window.localStorage.getItem(key);
}

/** Initialize and confirm all three Stable Web PII stores before rendering. */
export async function initWebPiiPersistence(
  database: WebPiiDatabase = webPiiDatabase,
  options: { readonly allowLockedReadOnlyBootstrap?: boolean } = {},
): Promise<void> {
  const lockedBootstrap = options.allowLockedReadOnlyBootstrap === true;
  if (!lockedBootstrap && hasUnresolvedConsentWithdrawal()) {
    // The withdrawn receipt is the durable fallback when the IndexedDB lock
    // write was interrupted. Keep the app available for explicit reconsent,
    // but do not hydrate or process any Web PII stores while locked.
    setWithdrawalPending(true);
    return;
  }
  if (!lockedBootstrap && isWithdrawalPending()) {
    return;
  }
  let snapshot: WebPiiPersistedSnapshot;
  try {
    if (lockedBootstrap) {
      // Explicit reconsent may inspect and hydrate the already initialized
      // stores while UI and writers stay locked. This path is read-only: it
      // never migrates legacy localStorage into IndexedDB under the lock.
      snapshot = await database.readPersistedSnapshot({
        allowDeletionLock: true,
      });
    } else {
      await database.initializeLegacy(readLegacyLocalStorage);
      snapshot = await database.readPersistedSnapshot();
    }
  } catch (error) {
    if (
      error instanceof WebPiiDatabaseError &&
      error.code === "deletion_lock_active"
    ) {
      setWithdrawalPending(true);
      return;
    }
    throw error;
  }
  prepareWebPiiHydrationSnapshot(snapshot);
  try {
    const rehydrateStores = (): Promise<void[]> =>
      Promise.all([
        useCustomerStore.persist.rehydrate(),
        useQuoteStore.persist.rehydrate(),
        useHistoryStore.persist.rehydrate(),
      ]);
    if (lockedBootstrap) {
      await withoutWebPiiPersistenceAsync(rehydrateStores);
    } else {
      await rehydrateStores();
    }
  } finally {
    clearWebPiiHydrationSnapshot();
  }
  if (
    !useCustomerStore.persist.hasHydrated() ||
    !useQuoteStore.persist.hasHydrated() ||
    !useHistoryStore.persist.hasHydrated()
  ) {
    throw new WebPiiDatabaseError("hydration_failed");
  }
}

/** Apply only a committed IndexedDB snapshot to memory, with React updates batched. */
export async function refreshWebPiiStoresFromDatabase(): Promise<void> {
  const snapshot = await webPiiDatabase.readPersistedSnapshot();
  const { customers, quotes, history } = snapshot;
  const customerRows = customers.state.customers;
  const quoteRows = quotes.state.quotes;
  const historyRows = history.state.entries;
  const nextNumber = quotes.state.nextNumber;
  if (
    !Array.isArray(customerRows) ||
    !Array.isArray(quoteRows) ||
    !Array.isArray(historyRows) ||
    typeof nextNumber !== "number"
  ) {
    throw new WebPiiDatabaseError("hydration_failed");
  }

  withoutWebPiiPersistence(() => {
    unstable_batchedUpdates(() => {
      useCustomerStore.setState({ customers: customerRows as Customer[] });
      useQuoteStore.setState({
        quotes: quoteRows as Quote[],
        nextNumber,
      });
      useHistoryStore.setState({ entries: historyRows as HistoryEntry[] });
    });
  });
}
