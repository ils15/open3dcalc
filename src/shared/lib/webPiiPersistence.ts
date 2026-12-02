import type { PersistStorage, StorageValue } from "zustand/middleware";
import {
  WebPiiDatabaseError,
  type WebPiiDatabase,
  type WebPiiPersistedSnapshot,
  webPiiDatabase,
  type WebPiiStore,
} from "./webPiiDatabase";

const TYPE_BY_KEY: Readonly<Record<string, WebPiiStore>> = {
  open3dcalc_customers_v1: "customers",
  open3dcalc_quotes_v1: "quotes",
  open3dcalc_history_v2: "history",
};

let writesSuppressed = false;
let hydrationSnapshot: WebPiiPersistedSnapshot | null = null;
let hydrationStores = new Set<WebPiiStore>();
export const WEB_PII_WRITE_FAILURE_EVENT = "open3dcalc:web-pii-write-failure";

/** Reuse one consistent database snapshot across the three Zustand rehydrates. */
export function prepareWebPiiHydrationSnapshot(
  snapshot: WebPiiPersistedSnapshot,
): void {
  hydrationSnapshot = snapshot;
  hydrationStores = new Set(["customers", "quotes", "history"]);
}

export function clearWebPiiHydrationSnapshot(): void {
  hydrationSnapshot = null;
  hydrationStores.clear();
}

function takeHydrationValue(
  type: WebPiiStore,
): WebPiiPersistedSnapshot[WebPiiStore] | null {
  if (!hydrationSnapshot || !hydrationStores.has(type)) return null;
  const value = hydrationSnapshot[type];
  hydrationStores.delete(type);
  if (hydrationStores.size === 0) clearWebPiiHydrationSnapshot();
  return value;
}

function reportWriteFailure(error: unknown): void {
  if (typeof window === "undefined") return;
  const code =
    error instanceof WebPiiDatabaseError ? error.code : "write_failed";
  window.dispatchEvent(
    new CustomEvent(WEB_PII_WRITE_FAILURE_EVENT, { detail: { code } }),
  );
}

function typeForKey(name: string, expected: string): WebPiiStore {
  if (name !== expected || !TYPE_BY_KEY[expected]) {
    throw new WebPiiDatabaseError("unexpected_store_key");
  }
  return TYPE_BY_KEY[expected];
}

/**
 * The Stable web adapter. All PII reads and writes use IndexedDB; this adapter
 * never writes or removes the legacy localStorage keys.
 */
export function webPiiPersistStorage<S>(key: string): PersistStorage<S> {
  return createWebPiiPersistStorage<S>(webPiiDatabase, key);
}

export function createWebPiiPersistStorage<S>(
  database: WebPiiDatabase,
  key: string,
): PersistStorage<S> {
  const type = typeForKey(key, key);
  if (import.meta.env.MODE === "test" && typeof indexedDB === "undefined") {
    return {
      getItem: async () => null,
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
  }
  return {
    getItem: async (name: string): Promise<StorageValue<S> | null> => {
      typeForKey(name, key);
      const snapshotValue = takeHydrationValue(type);
      if (snapshotValue) return snapshotValue as StorageValue<S>;
      return (await database.readPersisted(type)) as StorageValue<S>;
    },
    setItem: async (name: string, value: StorageValue<S>): Promise<void> => {
      typeForKey(name, key);
      if (writesSuppressed) return;
      try {
        await database.writePersisted(
          type,
          value as StorageValue<Record<string, unknown>>,
        );
      } catch (error) {
        reportWriteFailure(error);
      }
    },
    removeItem: async (name: string): Promise<void> => {
      typeForKey(name, key);
      if (writesSuppressed) return;
      try {
        await database.removePersisted(type);
      } catch (error) {
        reportWriteFailure(error);
      }
    },
  };
}

/** Avoid redundant adapter writes when applying a committed, re-read snapshot. */
export function withoutWebPiiPersistence<T>(operation: () => T): T {
  const previous = writesSuppressed;
  writesSuppressed = true;
  try {
    return operation();
  } finally {
    writesSuppressed = previous;
  }
}

/** Hold the write suppression across asynchronous Zustand rehydration. */
export async function withoutWebPiiPersistenceAsync<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const previous = writesSuppressed;
  writesSuppressed = true;
  try {
    return await operation();
  } finally {
    writesSuppressed = previous;
  }
}
