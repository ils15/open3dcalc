import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  WEB_PII_ERASURE_STORAGE_SIGNAL,
  WEB_PII_WITHDRAWAL_CHANNEL,
  WEB_PII_WITHDRAWAL_RECHECK_INTERVAL_MS,
  WEB_PII_WITHDRAWAL_STORAGE_SIGNAL,
  isWebPiiErasurePending,
  isWebPiiErasureRendererScrubbed,
  isWithdrawalPending,
  registerWebErasureScrubber,
  registerWithdrawalScrubber,
  resetLocalDataLifecycleForTests,
  setWebPiiErasurePending,
  setWithdrawalPending,
  startWebWithdrawalReconciliation,
  subscribeLocalDataLifecycle,
} from "../localDataLifecycle";

describe("localDataLifecycle", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLocalDataLifecycleForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetLocalDataLifecycleForTests();
    localStorage.clear();
  });

  it("notifies lifecycle subscribers and runs scrubbers safely even if one throws", () => {
    const events: boolean[] = [];
    const unsub = subscribeLocalDataLifecycle(() => {
      events.push(isWithdrawalPending());
    });
    const unsubThrowListener = subscribeLocalDataLifecycle(() => {
      throw new Error("listener error");
    });
    const scrubbed: string[] = [];
    const unsubScrubThrow = registerWithdrawalScrubber(() => {
      throw new Error("scrub error");
    });
    const unsubScrubOk = registerWithdrawalScrubber(() => {
      scrubbed.push("ok");
    });

    try {
      setWithdrawalPending(true);
      expect(isWithdrawalPending()).toBe(true);
      expect(scrubbed).toEqual(["ok"]);
      expect(events).toEqual([true]);

      // Setting true again is a no-op
      setWithdrawalPending(true);
      expect(events).toEqual([true]);

      setWithdrawalPending(false);
      expect(isWithdrawalPending()).toBe(false);
      expect(events).toEqual([true, false]);
    } finally {
      unsub();
      unsubThrowListener();
      unsubScrubThrow();
      unsubScrubOk();
    }
  });

  it("handles erasure scrubbing success and failure states", () => {
    let allowErasureScrub = false;
    const unsubFail = registerWebErasureScrubber(() => allowErasureScrub);
    const unsubThrow = registerWithdrawalScrubber(() => {
      throw new Error("withdrawal scrub boom");
    });

    try {
      setWebPiiErasurePending(true);
      expect(isWebPiiErasurePending()).toBe(true);
      expect(isWithdrawalPending()).toBe(true);
      expect(isWebPiiErasureRendererScrubbed()).toBe(false);

      // Removing failing withdrawal scrubber still blocks while erasure scrubber returns false
      unsubThrow();
      setWebPiiErasurePending(true);
      expect(isWebPiiErasureRendererScrubbed()).toBe(false);

      // Retry when both scrubbers succeed
      allowErasureScrub = true;
      setWebPiiErasurePending(true);
      expect(isWebPiiErasureRendererScrubbed()).toBe(true);

      setWebPiiErasurePending(false);
      expect(isWebPiiErasurePending()).toBe(false);
      expect(isWebPiiErasureRendererScrubbed()).toBe(false);
      expect(isWithdrawalPending()).toBe(false);
    } finally {
      unsubFail();
      unsubThrow();
    }
  });

  it("reacts to cross-tab storage events for withdrawal and erasure", () => {
    const unsubErasure = registerWebErasureScrubber(() => true);
    try {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: WEB_PII_WITHDRAWAL_STORAGE_SIGNAL,
          newValue: "1",
        }),
      );
      expect(isWithdrawalPending()).toBe(true);
      expect(isWebPiiErasurePending()).toBe(false);

      resetLocalDataLifecycleForTests();
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: WEB_PII_ERASURE_STORAGE_SIGNAL,
          newValue: "1",
        }),
      );
      expect(isWebPiiErasurePending()).toBe(true);
      expect(isWebPiiErasureRendererScrubbed()).toBe(true);
    } finally {
      unsubErasure();
    }
  });

  it("handles BroadcastChannel signaling when BroadcastChannel is present", () => {
    const posted: unknown[] = [];
    class MockBroadcastChannel {
      name: string;
      constructor(name: string) {
        this.name = name;
      }
      addEventListener = vi.fn();
      postMessage = (msg: unknown) => {
        posted.push({ name: this.name, msg });
      };
      close = vi.fn();
    }
    vi.stubGlobal("BroadcastChannel", MockBroadcastChannel);

    try {
      setWithdrawalPending(true);
      setWebPiiErasurePending(true);
      expect(posted).toEqual([
        {
          name: WEB_PII_WITHDRAWAL_CHANNEL,
          msg: { type: "withdrawal-locked" },
        },
        {
          name: WEB_PII_WITHDRAWAL_CHANNEL,
          msg: { type: "erasure-locked" },
        },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reconciles durable locks on mount, focus, visibilitychange, interval, and failures", async () => {
    vi.useFakeTimers();
    let locked = false;
    let erasureLocked = false;
    let shouldThrow = false;

    const stop = startWebWithdrawalReconciliation(
      async () => {
        if (shouldThrow) throw new Error("read failed");
        return locked;
      },
      async () => erasureLocked,
    );

    try {
      // Initial run: unlocked
      await vi.advanceTimersByTimeAsync(0);
      expect(isWithdrawalPending()).toBe(false);

      // Focus while locked=true, erasureLocked=true
      locked = true;
      erasureLocked = true;
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
      expect(isWithdrawalPending()).toBe(true);
      expect(isWebPiiErasurePending()).toBe(true);

      // Visibility change while unlocked clears erasure pending
      locked = false;
      erasureLocked = false;
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
      expect(isWebPiiErasurePending()).toBe(false);
      expect(isWithdrawalPending()).toBe(false);

      // Interval tick when erasureLocked=true alone
      erasureLocked = true;
      await vi.advanceTimersByTimeAsync(WEB_PII_WITHDRAWAL_RECHECK_INTERVAL_MS);
      expect(isWebPiiErasurePending()).toBe(true);

      // Locked without erasure
      resetLocalDataLifecycleForTests();
      locked = true;
      erasureLocked = false;
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
      expect(isWithdrawalPending()).toBe(true);
      expect(isWebPiiErasurePending()).toBe(false);

      // Unreadable durable lock closes gate
      resetLocalDataLifecycleForTests();
      shouldThrow = true;
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(0);
      expect(isWithdrawalPending()).toBe(true);
    } finally {
      stop();
    }
  });
});
