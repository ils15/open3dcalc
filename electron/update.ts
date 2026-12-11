import fs from "node:fs";
import pkg from "electron-updater";
import type {
  ProgressInfo,
  UpdateCheckResult,
  UpdateInfo,
} from "electron-updater";
import { shell, type BrowserWindow } from "electron";

const { autoUpdater } = pkg;

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type AutoUpdateMode = "auto" | "notify" | "manual";

interface UpdateServiceStatus {
  status:
    | "idle"
    | "checking"
    | "available"
    | "not-available"
    | "downloading"
    | "downloaded"
    | "error";
  progress?: number;
  version?: string;
  errorMessage?: string;
}

// Accept any DB-like object with $client.prepare
type DbHandle = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $client: any;
};

export interface UpdateServiceOptions {
  /** Returns true when an LGPD erasure lock or invalid journal blocks restart. */
  isErasureLocked?: () => boolean;
}

/* ------------------------------------------------------------------ */
/*  State                                                              */
/* ------------------------------------------------------------------ */

let mainWindow: BrowserWindow | null = null;
let db: DbHandle | null = null;
let currentStatus: UpdateServiceStatus = { status: "idle" };
let updateCheckResult: UpdateCheckResult | null = null;
let currentMode: AutoUpdateMode = "auto";
let lastCheckAt = 0;
let periodicCheckTimer: ReturnType<typeof setInterval> | null = null;
let erasureLockCheck: (() => boolean) | null = null;

export const AUTO_UPDATE_MODE_STORAGE_KEY =
  "open3dcalc_desktop_auto_update_mode";
const CHECK_THROTTLE_MS = 6 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/*  Configuration                                                      */
/* ------------------------------------------------------------------ */

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

/**
 * Releases page used when the update cannot be applied in place. Must match
 * `build.publish` in package.json and the `v*.*.*` tags from release-publish.
 */
const RELEASES_URL = "https://github.com/ils15/open3dcalc/releases";

/**
 * macOS builds are ad-hoc signed (`identity: "-"`) and not notarized, so
 * Squirrel.Mac refuses in-place updates. On Linux, only writable AppImages
 * can self-update; deb/rpm/tarball or read-only AppImages fall back to the
 * release page.
 */
export function isManualUpdate(): boolean {
  if (process.platform === "darwin") return true;
  if (process.platform === "linux") {
    const appImagePath = process.env.APPIMAGE;
    if (!appImagePath) return true;
    try {
      fs.accessSync(appImagePath, fs.constants.W_OK);
      return false;
    } catch {
      return true;
    }
  }
  return false;
}

function isValidAutoUpdateMode(value: unknown): value is AutoUpdateMode {
  return value === "auto" || value === "notify" || value === "manual";
}

function syncAutoUpdaterConfig(mode: AutoUpdateMode): void {
  const canAuto = mode === "auto" && !isManualUpdate();
  autoUpdater.autoDownload = canAuto;
  autoUpdater.autoInstallOnAppQuit = canAuto;
}

function isErasureLocked(): boolean {
  try {
    return erasureLockCheck ? erasureLockCheck() : false;
  } catch {
    return true;
  }
}

function checkpointAndCloseDb(): void {
  if (!db?.$client) return;
  try {
    db.$client.pragma?.("wal_checkpoint(TRUNCATE)");
  } catch (error) {
    console.warn("[update] Failed to checkpoint DB before install:", error);
  }
  try {
    db.$client.close?.();
  } catch (error) {
    console.warn("[update] Failed to close DB before install:", error);
  }
}

/**
 * Release page for a version reported by the update feed. The version comes
 * from the network, so anything that is not a plain semver string falls back
 * to the releases list instead of being interpolated into the URL.
 */
export function getReleaseUrl(version: string | undefined): string {
  if (version && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/.test(version)) {
    return `${RELEASES_URL}/tag/v${version}`;
  }
  return RELEASES_URL;
}

/**
 * Extract a human-readable release notes string from the UpdateInfo,
 * handling both string and array-of-objects formats.
 */
function extractReleaseNotes(
  releaseNotes: UpdateInfo["releaseNotes"],
): string | undefined {
  if (typeof releaseNotes === "string") {
    return releaseNotes;
  }
  if (Array.isArray(releaseNotes)) {
    const notes = releaseNotes.map((r) => r.note).filter(Boolean) as string[];
    return notes.length > 0 ? notes.join("\n") : undefined;
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/*  Event Listeners                                                    */
/* ------------------------------------------------------------------ */

function setupEventListeners(): void {
  autoUpdater.on("checking-for-update", () => {
    currentStatus = { status: "checking" };
    mainWindow?.webContents.send("update:checking", {});
  });

  autoUpdater.on("update-available", (info: UpdateInfo) => {
    const skippedVersion = getSkippedVersion();
    if (skippedVersion && info.version === skippedVersion) {
      console.log(
        `[update] Version ${skippedVersion} was skipped — suppressing update:available event.`,
      );
      currentStatus = { status: "not-available" };
      return;
    }
    currentStatus = { status: "available", version: info.version };
    mainWindow?.webContents.send("update:available", {
      version: info.version,
      releaseNotes: extractReleaseNotes(info.releaseNotes),
      manual: isManualUpdate(),
    });
  });

  autoUpdater.on("update-not-available", () => {
    currentStatus = { status: "not-available" };
    mainWindow?.webContents.send("update:not-available", {});
  });

  autoUpdater.on("download-progress", (progressInfo: ProgressInfo) => {
    currentStatus = {
      status: "downloading",
      progress: progressInfo.percent,
    };
    mainWindow?.webContents.send("update:progress", {
      percent: progressInfo.percent,
      bytesPerSecond: progressInfo.bytesPerSecond,
      total: progressInfo.total,
      transferred: progressInfo.transferred,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    currentStatus = { status: "downloaded", version: info.version };
    mainWindow?.webContents.send("update:downloaded", {
      version: info.version,
    });
  });

  autoUpdater.on("error", (error: Error) => {
    const message = error?.message ?? String(error);
    currentStatus = { status: "error", errorMessage: message };
    mainWindow?.webContents.send("update:error", { message });
  });

  // electron-updater emits "before-quit-for-update" before autoInstallOnAppQuit
  (autoUpdater as unknown as NodeJS.EventEmitter).on(
    "before-quit-for-update",
    () => {
      if (isErasureLocked()) {
        autoUpdater.autoInstallOnAppQuit = false;
        console.warn(
          "[update] Blocking auto-install on quit while LGPD erasure is active.",
        );
        return;
      }
      checkpointAndCloseDb();
    },
  );
}

/* ------------------------------------------------------------------ */
/*  Retry + friendly errors (Fase 1 #75)                               */
/* ------------------------------------------------------------------ */

const MAX_CHECK_ATTEMPTS = 3;
const CHECK_RETRY_BASE_DELAY_MS = 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Remove tokens/credentials so logs and UI messages never leak secrets.
 */
function scrubSecrets(message: string): string {
  return message
    .replace(
      /(token|secret|password|authorization|api[_-]?key)\s*[:=]\s*\S+/gi,
      "$1=***",
    )
    .replace(/gh[pous]_[A-Za-z0-9_]+/g, "***")
    .replace(/x-access-token:[^@\s]+@/gi, "***@");
}

/**
 * Map technical failures to a friendly PT-BR message for the UI.
 */
function toFriendlyUpdateError(message: string): string {
  const clean = scrubSecrets(message);
  if (/ENOENT|channel file.*not found|latest\.ya?ml/i.test(clean)) {
    return "Arquivo de atualização não encontrado. Verifique sua conexão e tente novamente.";
  }
  if (
    /ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|network|offline|getaddrinfo|internet/i.test(
      clean,
    )
  ) {
    return "Sem conexão com o servidor de atualizações. Verifique sua internet e tente novamente.";
  }
  if (/\b404\b/.test(clean)) {
    return "Informações da nova versão não encontradas no servidor. Tente novamente mais tarde.";
  }
  return "Não foi possível verificar atualizações. Tente novamente mais tarde.";
}

/* ------------------------------------------------------------------ */
/*  Skip-Version Helpers                                               */
/* ------------------------------------------------------------------ */

function getSkippedVersion(): string | null {
  try {
    if (!db?.$client) return null;
    const stmt = db.$client.prepare("SELECT value FROM storage WHERE key = ?");
    const row = stmt.get("skipped_version") as { value: string } | undefined;
    return row ? row.value : null;
  } catch {
    return null;
  }
}

export function getAutoUpdateMode(): AutoUpdateMode {
  try {
    if (db?.$client) {
      const stmt = db.$client.prepare(
        "SELECT value FROM storage WHERE key = ?",
      );
      const row = stmt.get(AUTO_UPDATE_MODE_STORAGE_KEY) as
        { value: string } | undefined;
      if (row && isValidAutoUpdateMode(row.value)) {
        currentMode = row.value;
        return row.value;
      }
      return "auto";
    }
  } catch {
    // Fall back to in-memory mode / default when DB is unavailable
  }
  return currentMode;
}

export function setAutoUpdateMode(mode: AutoUpdateMode): void {
  if (!isValidAutoUpdateMode(mode)) {
    throw new Error(
      'Invalid autoUpdateMode: expected "auto", "notify", or "manual"',
    );
  }
  currentMode = mode;
  syncAutoUpdaterConfig(mode);
  try {
    if (!db?.$client) return;
    const stmt = db.$client.prepare(
      `INSERT INTO storage (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    );
    stmt.run(AUTO_UPDATE_MODE_STORAGE_KEY, mode, Date.now());
  } catch (error) {
    console.error("[update] Failed to persist autoUpdateMode:", error);
  }
}

function clearPeriodicCheckTimer(): void {
  if (periodicCheckTimer !== null) {
    clearInterval(periodicCheckTimer);
    periodicCheckTimer = null;
  }
}

function maybeTriggerBackgroundCheck(): void {
  if (getAutoUpdateMode() === "manual") return;
  if (Date.now() - lastCheckAt < CHECK_THROTTLE_MS) return;
  void checkForUpdates().catch((error) => {
    console.error("[update] Background check failed:", error);
  });
}

/* ------------------------------------------------------------------ */
/*  Public API                                                         */
/* ------------------------------------------------------------------ */

export function initUpdateService(
  window: BrowserWindow,
  database: DbHandle,
  options?: UpdateServiceOptions,
): void {
  clearPeriodicCheckTimer();
  mainWindow = window;
  db = database;
  erasureLockCheck = options?.isErasureLocked ?? null;
  currentMode = getAutoUpdateMode();
  syncAutoUpdaterConfig(currentMode);
  setupEventListeners();

  if (typeof window.on === "function") {
    window.on("focus", maybeTriggerBackgroundCheck);
    window.on("closed", () => {
      clearPeriodicCheckTimer();
      if (mainWindow === window) {
        mainWindow = null;
      }
    });
  }

  periodicCheckTimer = setInterval(
    maybeTriggerBackgroundCheck,
    CHECK_THROTTLE_MS,
  );
  periodicCheckTimer.unref?.();
}

export function stopUpdateService(): void {
  clearPeriodicCheckTimer();
  mainWindow = null;
}

/**
 * Rebinds the database handle used by the update service.
 *
 * The main process must call this whenever the database is reconnected
 * (e.g. after a db:import swap or a restore). initUpdateService() retains
 * the original handle, whose better-sqlite3 client was closed by
 * closeDatabase(); without the rebind, skipVersion() would silently fail
 * and checkForUpdates() could no longer read the skipped version until the
 * app restarted.
 */
export function setDatabase(database: DbHandle): void {
  db = database;
  currentMode = getAutoUpdateMode();
  syncAutoUpdaterConfig(currentMode);
}

export async function checkForUpdates(): Promise<{
  available: boolean;
  version?: string;
  releaseNotes?: string;
  manual?: boolean;
  error?: string;
}> {
  lastCheckAt = Date.now();
  syncAutoUpdaterConfig(getAutoUpdateMode());
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_CHECK_ATTEMPTS; attempt++) {
    try {
      const result = await autoUpdater.checkForUpdates();
      if (!result) return { available: false };
      updateCheckResult = result;

      const skippedVersion = getSkippedVersion();
      if (skippedVersion && result.updateInfo.version === skippedVersion) {
        console.log(
          `[update] Version ${skippedVersion} was skipped — ignoring.`,
        );
        return { available: false };
      }

      const available =
        typeof result.isUpdateAvailable === "boolean"
          ? result.isUpdateAvailable
          : result.updateInfo.version !== autoUpdater.currentVersion.format();

      return {
        available,
        version: result.updateInfo.version,
        releaseNotes: extractReleaseNotes(result.updateInfo.releaseNotes),
        manual: isManualUpdate(),
      };
    } catch (error: unknown) {
      lastError = error;
      if (attempt < MAX_CHECK_ATTEMPTS) {
        await sleep(CHECK_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
      }
    }
  }
  const raw =
    lastError instanceof Error ? lastError.message : String(lastError);
  const friendly = toFriendlyUpdateError(raw);
  console.error("[update] Check failed:", friendly);
  currentStatus = { status: "error", errorMessage: friendly };
  mainWindow?.webContents.send("update:error", { message: friendly });
  return { available: false, error: friendly };
}

export async function downloadUpdate(): Promise<void> {
  if (!updateCheckResult) {
    throw new Error(
      "No update available to download. Call checkForUpdates() first.",
    );
  }
  if (isManualUpdate()) {
    await shell.openExternal(
      getReleaseUrl(updateCheckResult.updateInfo.version),
    );
    return;
  }
  await autoUpdater.downloadUpdate();
}

export function installUpdate(): void {
  if (isManualUpdate()) {
    throw new Error("In-place install is not supported on this platform.");
  }
  if (isErasureLocked()) {
    throw new Error("Cannot install update while data erasure is active.");
  }
  checkpointAndCloseDb();
  autoUpdater.quitAndInstall(true, true);
}

export function skipVersion(version: string): void {
  try {
    if (!db?.$client) {
      console.warn(
        "[update] DB not available — cannot persist skipped version",
      );
      return;
    }
    const stmt = db.$client.prepare(
      `INSERT INTO storage (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    );
    stmt.run("skipped_version", version, Date.now());
    console.log(
      `[update] Version ${version} will be skipped on future checks.`,
    );
  } catch (error) {
    console.error("[update] Failed to persist skipped version:", error);
  }
}

export function getUpdateStatus(): {
  status: string;
  progress?: number;
  version?: string;
  errorMessage?: string;
} {
  return {
    status: currentStatus.status,
    progress: currentStatus.progress,
    version: currentStatus.version,
    errorMessage: currentStatus.errorMessage,
  };
}
