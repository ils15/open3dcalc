import { isWebPiiErasureLocked } from "./webPiiErasureJournal";

let withdrawalPending = false;
let webErasurePending = false;
let webErasureScrubbed = false;
const lifecycleListeners = new Set<() => void>();
const withdrawalScrubbers = new Set<() => void>();
const webErasureScrubbers = new Set<() => void | boolean>();

export const WEB_PII_WITHDRAWAL_CHANNEL = "open3dcalc:web-pii-withdrawal:v1";
export const WEB_PII_WITHDRAWAL_STORAGE_SIGNAL =
  "open3dcalc_web_pii_withdrawal_signal_v1";
export const WEB_PII_WITHDRAWAL_RECHECK_INTERVAL_MS = 2_000;
export const WEB_PII_ERASURE_STORAGE_SIGNAL =
  "open3dcalc_web_pii_erasure_signal_v1";

function scrubRendererState(): boolean {
  let succeeded = true;
  withdrawalScrubbers.forEach((scrub) => {
    try {
      scrub();
    } catch {
      // One cleanup failure must not prevent the gate from closing elsewhere.
      succeeded = false;
    }
  });
  return succeeded;
}

function notifyLifecycleListeners(): void {
  lifecycleListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Continue notifying remaining access gates if one subscriber fails.
    }
  });
}

function applyWithdrawalPending(value: boolean): void {
  if (withdrawalPending === value) return;
  withdrawalPending = value;
  if (value) scrubRendererState();
  notifyLifecycleListeners();
}

function receiveWithdrawalLockSignal(): void {
  // Notifications only close access. IndexedDB remains the durable authority
  // for writes, and an unlock is never inferred from a notification.
  applyWithdrawalPending(true);
}

function scrubWebErasureState(): boolean {
  let succeeded = true;
  webErasureScrubbers.forEach((scrub) => {
    try {
      if (scrub() === false) succeeded = false;
    } catch {
      // A failed scrub keeps the durable erasure lock in place.
      succeeded = false;
    }
  });
  return succeeded;
}

function receiveWebErasureLockSignal(): void {
  webErasurePending = true;
  applyWithdrawalPending(true);
  webErasureScrubbed = scrubRendererState() && scrubWebErasureState();
  // Repeated durable-poll checks retry any renderer scrub that previously
  // failed and wake the tab-lock manager only after this attempt completes.
  notifyLifecycleListeners();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === WEB_PII_WITHDRAWAL_STORAGE_SIGNAL) {
      receiveWithdrawalLockSignal();
    }
    if (event.key === WEB_PII_ERASURE_STORAGE_SIGNAL) {
      receiveWebErasureLockSignal();
    }
  });
}

if (typeof BroadcastChannel !== "undefined") {
  try {
    const channel = new BroadcastChannel(WEB_PII_WITHDRAWAL_CHANNEL);
    channel.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (
        typeof event.data === "object" &&
        event.data !== null &&
        "type" in event.data &&
        event.data.type === "withdrawal-locked"
      ) {
        receiveWithdrawalLockSignal();
      } else if (
        typeof event.data === "object" &&
        event.data !== null &&
        "type" in event.data &&
        event.data.type === "erasure-locked"
      ) {
        receiveWebErasureLockSignal();
      }
    });
  } catch {
    // Both transports are best-effort; the app also reconciles the durable lock.
  }
}

/** True while renderer-side local PII access is paused after withdrawal. */
export function isWithdrawalPending(): boolean {
  return withdrawalPending;
}

export function isWebPiiErasurePending(): boolean {
  return webErasurePending;
}

export function isWebPiiErasureRendererScrubbed(): boolean {
  return webErasureScrubbed;
}

/** Engage before sensitive transitions; release only after platform verification. */
export function setWithdrawalPending(value: boolean): void {
  const changed = withdrawalPending !== value;
  applyWithdrawalPending(value);
  if (!value || !changed) return;

  // These are hints, never confirmation that another tab observed the lock.
  // The initiating tab was already closed above; peers re-read IndexedDB.
  try {
    const sender =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(WEB_PII_WITHDRAWAL_CHANNEL);
    sender?.postMessage({ type: "withdrawal-locked" });
    sender?.close();
  } catch {
    // Polling is the fallback if this and the other notification hint both fail.
  }
  try {
    window.localStorage.setItem(
      WEB_PII_WITHDRAWAL_STORAGE_SIGNAL,
      `${Date.now()}:${Math.random()}`,
    );
  } catch {
    // Polling is the fallback if this and the other notification hint both fail.
  }
}

/** Close and scrub this renderer for an explicit Web PII erasure request. */
export function setWebPiiErasurePending(value: boolean): void {
  if (!value) {
    const changed = webErasurePending;
    webErasurePending = false;
    webErasureScrubbed = false;
    if (changed) notifyLifecycleListeners();
    applyWithdrawalPending(false);
    return;
  }

  receiveWebErasureLockSignal();
  try {
    const channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(WEB_PII_WITHDRAWAL_CHANNEL);
    channel?.postMessage({ type: "erasure-locked" });
    channel?.close();
  } catch {
    // Durable polling is the fallback when this hint cannot be delivered.
  }
  try {
    window.localStorage.setItem(
      WEB_PII_ERASURE_STORAGE_SIGNAL,
      `${Date.now()}:${Math.random()}`,
    );
  } catch {
    // Durable polling is the fallback when this hint cannot be delivered.
  }
}

/**
 * Reconcile peer-tab access with the durable lock. Polling is nominally every
 * two seconds, plus immediate checks on mount/focus/visibility. Browser timer
 * throttling can delay background execution; no synchronous cross-tab
 * revocation is promised when notification transports fail.
 */
export function startWebWithdrawalReconciliation(
  readDurableLock: () => Promise<boolean>,
  readDurableErasureLock: () => Promise<boolean> = async () =>
    isWebPiiErasureLocked(),
): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => undefined;
  }

  let stopped = false;
  let checking = false;
  let rerunRequested = false;
  const reconcile = async (): Promise<void> => {
    if (stopped) return;
    if (checking) {
      rerunRequested = true;
      return;
    }
    checking = true;
    try {
      const [locked, erasureLocked] = await Promise.all([
        readDurableLock(),
        readDurableErasureLock(),
      ]);
      if (locked) {
        if (erasureLocked) receiveWebErasureLockSignal();
        else receiveWithdrawalLockSignal();
      } else if (erasureLocked) {
        receiveWebErasureLockSignal();
      } else if (webErasurePending) {
        // An unlock is accepted only after the durable read above succeeds.
        webErasurePending = false;
        webErasureScrubbed = false;
        applyWithdrawalPending(false);
      }
    } catch {
      // An unreadable lock cannot safely be interpreted as an unlocked state.
      receiveWithdrawalLockSignal();
    } finally {
      checking = false;
      if (!stopped && rerunRequested) {
        rerunRequested = false;
        void reconcile();
      }
    }
  };
  const onFocus = (): void => {
    void reconcile();
  };
  const onVisibilityChange = (): void => {
    void reconcile();
  };

  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibilityChange);
  const interval = window.setInterval(
    () => void reconcile(),
    WEB_PII_WITHDRAWAL_RECHECK_INTERVAL_MS,
  );
  void reconcile();

  return () => {
    stopped = true;
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.clearInterval(interval);
  };
}

/** Register synchronous in-memory cleanup for lock notifications. */
export function registerWithdrawalScrubber(scrub: () => void): () => void {
  withdrawalScrubbers.add(scrub);
  return () => withdrawalScrubbers.delete(scrub);
}

/** Register extra renderer-held state scrubbed only for explicit erasure. */
export function registerWebErasureScrubber(
  scrub: () => void | boolean,
): () => void {
  webErasureScrubbers.add(scrub);
  return () => webErasureScrubbers.delete(scrub);
}

export function resetLocalDataLifecycleForTests(): void {
  webErasurePending = false;
  webErasureScrubbed = false;
  setWithdrawalPending(false);
}

/** Subscribe to lock changes for app-level access gates. */
export function subscribeLocalDataLifecycle(listener: () => void): () => void {
  lifecycleListeners.add(listener);
  return () => lifecycleListeners.delete(listener);
}
