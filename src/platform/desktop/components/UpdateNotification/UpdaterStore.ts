import { create } from "zustand";

// ── Types ──────────────────────────────────────────────────────────

export type UpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "downloaded"
  | "error"
  | "not-available";

export type AutoUpdateMode = "auto" | "notify" | "manual";

export interface UpdaterState {
  status: UpdateStatus;
  version: string | null;
  releaseNotes: string | null;
  progress: number; // 0–100
  downloadSpeed: number; // bytes per second
  downloadedBytes: number;
  totalBytes: number;
  errorMessage: string | null;
  skippedVersion: string | null;
  autoUpdateMode: AutoUpdateMode;
  /**
   * The update cannot be installed in place (unsigned macOS or non-AppImage
   * Linux build): the download action opens the release page instead.
   */
  manual: boolean;
}

export interface UpdaterActions {
  /** Load the persisted auto-update mode from main process */
  loadMode: () => Promise<void>;

  /** Persist and apply a new auto-update mode */
  setMode: (mode: AutoUpdateMode) => Promise<void>;

  /** Subscribe to passive background updater events from main process */
  initUpdateListeners: () => () => void;

  /** Check for updates via electronAPI.updater.check() */
  checkForUpdates: () => Promise<void>;

  /** Start downloading the update (or open the release page when manual) */
  startDownload: () => Promise<void>;

  /** Install the downloaded update */
  installUpdate: () => Promise<void>;

  /** Skip this version */
  skipVersion: () => Promise<void>;

  /** Dismiss the notification and return to idle */
  dismiss: () => void;

  /** Reset error state back to idle */
  clearError: () => void;
}

export type UpdaterStore = UpdaterState & UpdaterActions;

// ── Helpers ────────────────────────────────────────────────────────

function getUpdater(): ElectronUpdaterApi | null {
  return window.electronAPI?.updater ?? null;
}

/** Return a no-op unsubscribe function when electronAPI is unavailable. */
function noopUnsubscribe(): () => void {
  return () => {
    /* noop */
  };
}

let downloadUnsubs: (() => void)[] = [];

function cleanupDownloadListeners(): void {
  downloadUnsubs.forEach((fn) => fn());
  downloadUnsubs = [];
}

function subscribeDownloadListeners(
  updater: ElectronUpdaterApi,
  set: (partial: Partial<UpdaterState>) => void,
): void {
  cleanupDownloadListeners();

  const unsubError = updater.onError
    ? updater.onError((data) => {
        set({
          status: "error",
          errorMessage: data.message,
        });
        cleanupDownloadListeners();
      })
    : noopUnsubscribe();

  const unsubProgress = updater.onProgress
    ? updater.onProgress((data) => {
        set({
          status: "downloading",
          progress: data.percent,
          downloadSpeed: data.bytesPerSecond,
          downloadedBytes: data.transferred,
          totalBytes: data.total,
        });
      })
    : noopUnsubscribe();

  const unsubDownloaded = updater.onDownloaded
    ? updater.onDownloaded((data) => {
        set({
          status: "downloaded",
          version: data.version,
          progress: 100,
        });
        cleanupDownloadListeners();
      })
    : noopUnsubscribe();

  downloadUnsubs = [unsubError, unsubProgress, unsubDownloaded];
}

// ── Store ──────────────────────────────────────────────────────────

export const useUpdaterStore = create<UpdaterStore>()((set, get) => ({
  // ── State ──
  status: "idle",
  version: null,
  releaseNotes: null,
  progress: 0,
  downloadSpeed: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  errorMessage: null,
  skippedVersion: null,
  autoUpdateMode: "auto",
  manual: false,

  // ── Actions ──

  loadMode: async () => {
    const updater = getUpdater();
    if (!updater?.getMode) return;
    try {
      const mode = await updater.getMode();
      if (mode === "auto" || mode === "notify" || mode === "manual") {
        set({ autoUpdateMode: mode });
      }
    } catch {
      // Keep default/current mode if IPC is unavailable
    }
  },

  setMode: async (mode: AutoUpdateMode) => {
    set({ autoUpdateMode: mode });
    const updater = getUpdater();
    if (!updater?.setMode) return;
    try {
      await updater.setMode(mode);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to set update mode";
      set({ errorMessage: message });
    }
  },

  initUpdateListeners: () => {
    const updater = getUpdater();
    if (!updater) return noopUnsubscribe();

    void get().loadMode();
    subscribeDownloadListeners(updater, set);

    const unsubChecking = updater.onChecking
      ? updater.onChecking(() => {
          // Keep background checks silent in "auto" mode
          if (get().autoUpdateMode !== "auto") {
            set({ status: "checking" });
          }
        })
      : noopUnsubscribe();

    const unsubAvailable = updater.onAvailable
      ? updater.onAvailable((data) => {
          // In "auto" mode (non-manual), download proceeds silently until ready
          if (get().autoUpdateMode === "auto" && data.manual !== true) {
            set({
              version: data.version,
              releaseNotes: data.releaseNotes ?? null,
              manual: false,
            });
            return;
          }
          set({
            status: "available",
            version: data.version,
            releaseNotes: data.releaseNotes ?? null,
            manual: data.manual === true,
          });
        })
      : noopUnsubscribe();

    const unsubNotAvailable = updater.onNotAvailable
      ? updater.onNotAvailable(() => {
          if (get().status === "checking") {
            set({
              status: "not-available",
              version: null,
              releaseNotes: null,
            });
          }
        })
      : noopUnsubscribe();

    return () => {
      unsubChecking();
      unsubAvailable();
      unsubNotAvailable();
      cleanupDownloadListeners();
    };
  },

  checkForUpdates: async () => {
    const updater = getUpdater();
    if (!updater) {
      set({ status: "not-available", version: null, errorMessage: null });
      return;
    }

    void get().loadMode();
    set({ status: "checking", errorMessage: null });

    // Wire up real-time event listeners
    subscribeDownloadListeners(updater, set);

    const unsubChecking = updater.onChecking
      ? updater.onChecking(() => {
          set({ status: "checking" });
        })
      : noopUnsubscribe();

    const unsubAvailable = updater.onAvailable
      ? updater.onAvailable((data) => {
          set({
            status: "available",
            version: data.version,
            releaseNotes: data.releaseNotes ?? null,
            manual: data.manual === true,
          });
        })
      : noopUnsubscribe();

    const unsubNotAvailable = updater.onNotAvailable
      ? updater.onNotAvailable(() => {
          set({
            status: "not-available",
            version: null,
            releaseNotes: null,
          });
        })
      : noopUnsubscribe();

    // Start the check
    try {
      const result = await updater.check();

      // If no event was fired yet, handle the result directly
      const currentStatus = get().status;
      if (currentStatus === "checking") {
        if (result.available && result.version) {
          set({
            status: "available",
            version: result.version,
            releaseNotes: result.releaseNotes ?? null,
            manual: result.manual === true,
          });
        } else {
          set({ status: "not-available" });
        }
      }

      // Clean up check-only listeners; keep progress/downloaded/error active
      // when an update is available or already downloading in background.
      unsubChecking();
      unsubAvailable();
      unsubNotAvailable();
      const st = get().status;
      if (st !== "available" && st !== "downloading") {
        cleanupDownloadListeners();
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to check for updates";
      set({ status: "error", errorMessage: message });
      // Clean up on error
      unsubChecking();
      unsubAvailable();
      unsubNotAvailable();
      cleanupDownloadListeners();
    }
  },

  startDownload: async () => {
    const updater = getUpdater();
    if (!updater) return;

    // Manual update: the main process opens the release page in the
    // browser. There is no progress to track, so close the banner.
    if (get().manual) {
      try {
        await updater.download();
        get().dismiss();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to open release page";
        set({ status: "error", errorMessage: message });
      }
      return;
    }

    // version from state is used implicitly
    set({
      status: "downloading",
      progress: 0,
      downloadSpeed: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      errorMessage: null,
    });

    // Ensure download-phase listeners (progress, downloaded, error) are active
    // even if startDownload() was called without a preceding checkForUpdates().
    if (downloadUnsubs.length === 0) {
      subscribeDownloadListeners(updater, set);
    }

    try {
      await updater.download();
      // The onProgress and onDownloaded events will update state
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to download update";
      set({ status: "error", errorMessage: message });
      cleanupDownloadListeners();
    }
  },

  installUpdate: async () => {
    const updater = getUpdater();
    if (!updater) return;

    try {
      await updater.install();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to install update";
      set({ status: "error", errorMessage: message });
    }
  },

  skipVersion: async () => {
    const { version } = get();
    const updater = getUpdater();
    if (!updater || !version) {
      set({ status: "idle", skippedVersion: version });
      return;
    }

    try {
      await updater.skip(version);
    } catch {
      // Even if skip API fails, dismiss the banner
    }
    set({ status: "idle", skippedVersion: version });
  },

  dismiss: () => {
    cleanupDownloadListeners();
    set({
      status: "idle",
      version: null,
      releaseNotes: null,
      progress: 0,
      downloadSpeed: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      errorMessage: null,
    });
  },

  clearError: () => {
    set({ status: "idle", errorMessage: null });
  },
}));
