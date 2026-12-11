import { render, screen, fireEvent, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  UpdateNotification,
  CheckForUpdatesButton,
} from "../UpdateNotification";
import { useUpdaterStore } from "../UpdaterStore";

// ── i18n Mock ───────────────────────────────────────────────────────

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const translations: Record<string, string> = {
        "update.checkForUpdates": "Check for Updates",
        "update.checking": "Checking for updates…",
        "update.checkingShort": "Checking…",
        "update.checkingDesc":
          "Please wait while we check for the latest version",
        "update.available": "Update v{{version}} Available",
        "update.availableDesc": "A new version is ready to download",
        "update.manualDesc": "Download the new DMG from the releases page.",
        "update.openReleasePage": "Open download page",
        "update.downloading": "Downloading v{{version}}…",
        "update.downloadingProgress": "Downloading update…",
        "update.download": "Download",
        "update.skipVersion": "Skip this version",
        "update.whatsNew": "What's new",
        "update.ready": "Update v{{version}} Ready",
        "update.readyDesc": "Restart the app to install the update",
        "update.restartInstall": "Restart & Install",
        "update.failed": "Update Failed",
        "update.retry": "Retry",
        "update.upToDate": "You're up to date!",
        "update.dismiss": "Dismiss",
      };
      let text = translations[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.replace(new RegExp(`\\{\\{${k}\\}\\}`, "g"), String(v));
        }
      }
      return text;
    },
    i18n: { language: "en-US" },
  }),
}));

// ── Mocks ──────────────────────────────────────────────────────────

function createMockUpdater(
  overrides: Partial<ElectronUpdaterApi> = {},
): ElectronUpdaterApi {
  return {
    check: vi.fn().mockResolvedValue({ available: false }),
    download: vi.fn().mockResolvedValue(undefined),
    install: vi.fn().mockResolvedValue(undefined),
    skip: vi.fn().mockResolvedValue(undefined),
    getStatus: vi.fn().mockResolvedValue({ status: "idle" }),
    getMode: vi.fn().mockResolvedValue("auto"),
    setMode: vi.fn().mockResolvedValue(undefined),
    onProgress: vi.fn().mockReturnValue(vi.fn()),
    onAvailable: vi.fn().mockReturnValue(vi.fn()),
    onDownloaded: vi.fn().mockReturnValue(vi.fn()),
    onError: vi.fn().mockReturnValue(vi.fn()),
    onNotAvailable: vi.fn().mockReturnValue(vi.fn()),
    onChecking: vi.fn().mockReturnValue(vi.fn()),
    ...overrides,
  };
}

beforeEach(() => {
  // Reset the store before each test
  useUpdaterStore.setState({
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
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as Partial<Window>).electronAPI;
});

// ── Helper to make the updater available in window ─────────────────

function mockElectronAPI(updater?: ElectronUpdaterApi) {
  Object.defineProperty(window, "electronAPI", {
    value: updater ? { db: {} as ElectronDBApi, updater } : undefined,
    writable: true,
    configurable: true,
  });
}

// ── Tests ──────────────────────────────────────────────────────────

describe("UpdateNotification", () => {
  describe("idle state", () => {
    it("renders nothing when status is idle", () => {
      const { container } = render(<UpdateNotification />);
      expect(container.innerHTML).toBe("");
    });
  });

  describe("checking state", () => {
    it("renders checking banner with spinner", () => {
      useUpdaterStore.setState({ status: "checking" });
      render(<UpdateNotification />);
      expect(screen.getByText(/checking for updates/i)).toBeInTheDocument();
      expect(screen.getByRole("status")).toBeInTheDocument();
      expect(screen.getByText(/please wait/i)).toBeInTheDocument();
    });

    it('has aria-live="polite" for checking state', () => {
      useUpdaterStore.setState({ status: "checking" });
      render(<UpdateNotification />);
      const statusEl = screen.getByRole("status");
      expect(statusEl).toHaveAttribute("aria-live", "polite");
    });
  });

  describe("available state", () => {
    beforeEach(() => {
      useUpdaterStore.setState({
        status: "available",
        version: "2.0.0",
        releaseNotes: "Bug fixes and improvements",
      });
    });

    it("renders update available banner with version", () => {
      render(<UpdateNotification />);
      expect(
        screen.getByText(/update v2\.0\.0 available/i),
      ).toBeInTheDocument();
      expect(screen.getByText(/a new version is ready/i)).toBeInTheDocument();
    });

    it("renders Download button", () => {
      render(<UpdateNotification />);
      expect(
        screen.getByRole("button", { name: /download/i }),
      ).toBeInTheDocument();
    });

    it("renders Skip this version link", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/skip this version/i)).toBeInTheDocument();
    });

    it('has role="alert"', () => {
      render(<UpdateNotification />);
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    it('has aria-live="polite"', () => {
      render(<UpdateNotification />);
      expect(screen.getByRole("alert")).toHaveAttribute("aria-live", "polite");
    });

    it("shows release notes in expandable section", () => {
      render(<UpdateNotification />);
      const summary = screen.getByText(/what's new/i);
      expect(summary).toBeInTheDocument();
    });

    it("dismisses when close button is clicked", () => {
      render(<UpdateNotification />);
      const dismissButton = screen.getByLabelText("Dismiss");
      act(() => {
        fireEvent.click(dismissButton);
      });
      expect(useUpdaterStore.getState().status).toBe("idle");
    });

    it("triggers download when Download button is clicked", () => {
      const mockUpdater = createMockUpdater();
      mockElectronAPI(mockUpdater);
      render(<UpdateNotification />);
      const downloadButton = screen.getByRole("button", { name: /download/i });
      act(() => {
        fireEvent.click(downloadButton);
      });
      expect(useUpdaterStore.getState().status).toBe("downloading");
    });

    it("triggers skip when Skip this version is clicked", async () => {
      const mockUpdater = createMockUpdater();
      mockElectronAPI(mockUpdater);
      render(<UpdateNotification />);
      await act(async () => {
        fireEvent.click(screen.getByText(/skip this version/i));
      });
      await vi.waitFor(() => {
        expect(useUpdaterStore.getState().status).toBe("idle");
      });
      expect(useUpdaterStore.getState().skippedVersion).toBe("2.0.0");
    });

    it("calls updater.skip when skip is clicked with electronAPI", async () => {
      const skip = vi.fn().mockResolvedValue(undefined);
      const mockUpdater = createMockUpdater({ skip });
      mockElectronAPI(mockUpdater);
      render(<UpdateNotification />);
      await act(async () => {
        fireEvent.click(screen.getByText(/skip this version/i));
      });
      await vi.waitFor(() => {
        expect(skip).toHaveBeenCalledWith("2.0.0");
      });
    });
  });

  describe("available state — manual update (unsigned macOS)", () => {
    beforeEach(() => {
      useUpdaterStore.setState({
        status: "available",
        version: "2.0.0",
        releaseNotes: null,
        manual: true,
      });
    });

    it("explains the manual download and offers the release page", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/download the new dmg/i)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /open download page/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/a new version is ready/i),
      ).not.toBeInTheDocument();
    });

    it("opens the release page and closes the banner instead of downloading", async () => {
      const download = vi.fn().mockResolvedValue(undefined);
      mockElectronAPI(createMockUpdater({ download }));
      render(<UpdateNotification />);
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: /open download page/i }),
        );
      });
      expect(download).toHaveBeenCalledTimes(1);
      await vi.waitFor(() => {
        expect(useUpdaterStore.getState().status).toBe("idle");
      });
    });

    it("shows an error when the release page cannot be opened", async () => {
      const download = vi.fn().mockRejectedValue(new Error("no browser"));
      mockElectronAPI(createMockUpdater({ download }));
      render(<UpdateNotification />);
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: /open download page/i }),
        );
      });
      await vi.waitFor(() => {
        expect(useUpdaterStore.getState().status).toBe("error");
      });
      expect(useUpdaterStore.getState().errorMessage).toBe("no browser");
    });

    it("stores the manual flag reported by the check", async () => {
      useUpdaterStore.setState({ status: "idle", manual: false });
      mockElectronAPI(
        createMockUpdater({
          check: vi.fn().mockResolvedValue({
            available: true,
            version: "2.1.0",
            manual: true,
          }),
        }),
      );
      await act(async () => {
        await useUpdaterStore.getState().checkForUpdates();
      });
      expect(useUpdaterStore.getState()).toMatchObject({
        status: "available",
        version: "2.1.0",
        manual: true,
      });
    });
  });

  describe("downloading state", () => {
    beforeEach(() => {
      useUpdaterStore.setState({
        status: "downloading",
        version: "2.0.0",
        progress: 42,
        downloadSpeed: 2_500_000, // 2.5 MB/s
        downloadedBytes: 21_000_000, // 21 MB
        totalBytes: 50_000_000, // 50 MB
      });
    });

    it("renders downloading state with progress", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/downloading v2\.0\.0/i)).toBeInTheDocument();
    });

    it("renders progress bar with aria attributes", () => {
      render(<UpdateNotification />);
      const progressbar = screen.getByRole("progressbar");
      expect(progressbar).toBeInTheDocument();
      expect(progressbar).toHaveAttribute("aria-valuenow", "42");
      expect(progressbar).toHaveAttribute("aria-valuemin", "0");
      expect(progressbar).toHaveAttribute("aria-valuemax", "100");
    });

    it("shows downloaded / total bytes", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/21\.0 MB \/ 50\.0 MB/i)).toBeInTheDocument();
    });

    it("shows download speed", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/2\.5 MB\/s/i)).toBeInTheDocument();
    });

    it("shows percentage", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/42%/i)).toBeInTheDocument();
    });

    it("does not show Download button while downloading", () => {
      render(<UpdateNotification />);
      expect(
        screen.queryByRole("button", { name: /download/i }),
      ).not.toBeInTheDocument();
    });

    it("does not show Skip while downloading", () => {
      render(<UpdateNotification />);
      expect(screen.queryByText(/skip this version/i)).not.toBeInTheDocument();
    });
  });

  describe("downloaded state", () => {
    beforeEach(() => {
      useUpdaterStore.setState({
        status: "downloaded",
        version: "2.0.0",
        progress: 100,
      });
    });

    it("renders downloaded banner with version", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/update v2\.0\.0 ready/i)).toBeInTheDocument();
      expect(screen.getByText(/restart the app/i)).toBeInTheDocument();
    });

    it("renders Restart & Install button", () => {
      render(<UpdateNotification />);
      expect(
        screen.getByRole("button", { name: /restart & install/i }),
      ).toBeInTheDocument();
    });

    it('has role="alert"', () => {
      render(<UpdateNotification />);
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    it('has aria-live="assertive" for critical update', () => {
      render(<UpdateNotification />);
      expect(screen.getByRole("alert")).toHaveAttribute(
        "aria-live",
        "assertive",
      );
    });

    it("dismisses when close button is clicked", () => {
      render(<UpdateNotification />);
      fireEvent.click(screen.getByLabelText("Dismiss"));
      expect(useUpdaterStore.getState().status).toBe("idle");
    });

    it("triggers install when Restart & Install is clicked with electronAPI", async () => {
      const install = vi.fn().mockResolvedValue(undefined);
      const mockUpdater = createMockUpdater({ install });
      mockElectronAPI(mockUpdater);
      render(<UpdateNotification />);
      fireEvent.click(
        screen.getByRole("button", { name: /restart & install/i }),
      );
      await vi.waitFor(() => {
        expect(install).toHaveBeenCalledOnce();
      });
    });
  });

  describe("error state", () => {
    beforeEach(() => {
      useUpdaterStore.setState({
        status: "error",
        errorMessage: "Network error: failed to connect",
      });
    });

    it("renders error banner with message", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/update failed/i)).toBeInTheDocument();
      expect(
        screen.getByText(/network error: failed to connect/i),
      ).toBeInTheDocument();
    });

    it("renders Retry button", () => {
      render(<UpdateNotification />);
      expect(
        screen.getByRole("button", { name: /retry/i }),
      ).toBeInTheDocument();
    });

    it('has role="alert"', () => {
      render(<UpdateNotification />);
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    it("calls onCheck when Retry is clicked and onCheck is provided", () => {
      const onCheck = vi.fn();
      render(<UpdateNotification onCheck={onCheck} />);
      fireEvent.click(screen.getByRole("button", { name: /retry/i }));
      expect(onCheck).toHaveBeenCalledOnce();
    });

    it("calls checkForUpdates when Retry is clicked and no onCheck prop", async () => {
      // Mock electronAPI so checkForUpdates works
      const check = vi.fn().mockResolvedValue({ available: false });
      const mockUpdater = createMockUpdater({ check });
      mockElectronAPI(mockUpdater);
      render(<UpdateNotification />);
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /retry/i }));
      });
      // checkForUpdates was called (the mock resolves immediately, ending as not-available)
      expect(check).toHaveBeenCalledOnce();
      // After the async check resolves, status becomes 'not-available' (no update found)
      await vi.waitFor(() => {
        expect(useUpdaterStore.getState().status).toBe("not-available");
      });
    });

    it("dismisses when close button is clicked", () => {
      render(<UpdateNotification />);
      fireEvent.click(screen.getByLabelText("Dismiss"));
      expect(useUpdaterStore.getState().status).toBe("idle");
    });
  });

  describe("not-available state", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      useUpdaterStore.setState({
        status: "not-available",
      });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("renders up-to-date message", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/you're up to date!/i)).toBeInTheDocument();
    });

    it('has role="status" with aria-live="polite"', () => {
      render(<UpdateNotification />);
      const el = screen.getByRole("status");
      expect(el).toBeInTheDocument();
      expect(el).toHaveAttribute("aria-live", "polite");
    });

    it("auto-dismisses after 3 seconds", () => {
      render(<UpdateNotification />);
      expect(screen.getByText(/you're up to date!/i)).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(useUpdaterStore.getState().status).toBe("idle");
    });
  });

  describe("CheckForUpdatesButton", () => {
    it("renders with default text", () => {
      render(<CheckForUpdatesButton />);
      expect(screen.getByText(/check for updates/i)).toBeInTheDocument();
    });

    it("is clickable by default", () => {
      const onClick = vi.fn();
      render(<CheckForUpdatesButton onClick={onClick} />);
      fireEvent.click(screen.getByRole("button"));
      expect(onClick).toHaveBeenCalledOnce();
    });

    it("shows loading state when checking", () => {
      useUpdaterStore.setState({ status: "checking" });
      render(<CheckForUpdatesButton />);
      expect(screen.getByText(/checking…/i)).toBeInTheDocument();
      expect(screen.getByRole("button")).toBeDisabled();
    });

    it("has proper aria-label", () => {
      render(<CheckForUpdatesButton />);
      expect(screen.getByLabelText("Check for Updates")).toBeInTheDocument();
    });
  });

  describe("UpdaterStore download error listener", () => {
    it("keeps onError subscribed after checkForUpdates() so download errors update state", async () => {
      let errorCallback: ((data: { message: string }) => void) | null = null;
      const unsubError = vi.fn();

      const mockUpdater = createMockUpdater({
        check: vi.fn().mockResolvedValue({
          available: true,
          version: "2.1.6",
          manual: false,
        }),
        download: vi.fn().mockResolvedValue(undefined),
        onError: vi.fn((cb) => {
          errorCallback = cb;
          return unsubError;
        }),
      });
      mockElectronAPI(mockUpdater);

      await act(async () => {
        await useUpdaterStore.getState().checkForUpdates();
      });

      expect(useUpdaterStore.getState().status).toBe("available");
      expect(unsubError).not.toHaveBeenCalled();

      await act(async () => {
        await useUpdaterStore.getState().startDownload();
      });

      expect(errorCallback).not.toBeNull();
      act(() => {
        errorCallback?.({ message: "Checksum mismatch" });
      });

      expect(useUpdaterStore.getState().status).toBe("error");
      expect(useUpdaterStore.getState().errorMessage).toBe("Checksum mismatch");
      expect(unsubError).toHaveBeenCalledTimes(1);
    });
  });

  describe("autoUpdateMode & non-intrusive background behavior", () => {
    it("loads and sets autoUpdateMode via electronAPI.updater", async () => {
      const getMode = vi.fn().mockResolvedValue("notify");
      const setMode = vi.fn().mockResolvedValue(undefined);
      mockElectronAPI(createMockUpdater({ getMode, setMode }));

      await act(async () => {
        await useUpdaterStore.getState().loadMode();
      });
      expect(useUpdaterStore.getState().autoUpdateMode).toBe("notify");

      await act(async () => {
        await useUpdaterStore.getState().setMode("manual");
      });
      expect(useUpdaterStore.getState().autoUpdateMode).toBe("manual");
      expect(setMode).toHaveBeenCalledWith("manual");
    });

    it("does not steal focus from active input when AvailableBanner mounts", () => {
      const input = document.createElement("input");
      document.body.appendChild(input);
      input.focus();
      expect(document.activeElement).toBe(input);

      useUpdaterStore.setState({
        status: "available",
        version: "2.0.0",
      });
      render(<UpdateNotification />);
      expect(document.activeElement).toBe(input);
      document.body.removeChild(input);
    });

    it("initUpdateListeners keeps auto-mode background check/available silent until downloaded", async () => {
      let availableCb:
        ((d: { version: string; manual?: boolean }) => void) | null = null;
      let downloadedCb: ((d: { version: string }) => void) | null = null;
      const mockUpdater = createMockUpdater({
        getMode: vi.fn().mockResolvedValue("auto"),
        onAvailable: vi.fn((cb) => {
          availableCb = cb;
          return vi.fn();
        }),
        onDownloaded: vi.fn((cb) => {
          downloadedCb = cb;
          return vi.fn();
        }),
      });
      mockElectronAPI(mockUpdater);

      const unsub = useUpdaterStore.getState().initUpdateListeners();
      act(() => {
        availableCb?.({ version: "2.1.6", manual: false });
      });
      // Stays idle (non-intrusive) until downloaded
      expect(useUpdaterStore.getState().status).toBe("idle");

      act(() => {
        downloadedCb?.({ version: "2.1.6" });
      });
      expect(useUpdaterStore.getState().status).toBe("downloaded");
      expect(useUpdaterStore.getState().version).toBe("2.1.6");
      unsub();
    });

    it("renders HTML release notes cleanly without raw tags", () => {
      useUpdaterStore.setState({
        status: "available",
        version: "2.2.0",
        releaseNotes:
          '<h2>What\'s Changed</h2><h3>Features</h3><ul><li>feat: <strong>bold</strong> and <em>italic</em> <a href="https://example.com"><tt>ee96d10</tt></a></li></ul><ol><li>Step 1</li></ol><p>Paragraph<br/>line</p>',
      });
      render(<UpdateNotification />);
      expect(screen.getByText("What's Changed")).toBeInTheDocument();
      expect(screen.getByText("Features")).toBeInTheDocument();
      expect(screen.getByText("bold")).toBeInTheDocument();
      expect(screen.getByText("italic")).toBeInTheDocument();
      expect(screen.getByText("ee96d10")).toBeInTheDocument();
      expect(screen.getByText("Step 1")).toBeInTheDocument();
      expect(screen.queryByText(/<h2>/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/<a class=/i)).not.toBeInTheDocument();
    });

    it("loadMode and setMode sync autoUpdateMode with electronAPI.updater", async () => {
      const mockUpdater = createMockUpdater({
        getMode: vi.fn().mockResolvedValue("notify"),
        setMode: vi.fn().mockResolvedValue("manual"),
      });
      mockElectronAPI(mockUpdater);

      await useUpdaterStore.getState().loadMode();
      expect(useUpdaterStore.getState().autoUpdateMode).toBe("notify");

      await useUpdaterStore.getState().setMode("manual");
      expect(useUpdaterStore.getState().autoUpdateMode).toBe("manual");
      expect(mockUpdater.setMode).toHaveBeenCalledWith("manual");
    });

    it("initUpdateListeners handles progress and error events in auto mode", () => {
      let progressCb:
        | ((d: {
            percent: number;
            bytesPerSecond: number;
            total: number;
            transferred: number;
          }) => void)
        | null = null;
      let errorCb: ((d: { message: string }) => void) | null = null;
      const mockUpdater = createMockUpdater({
        getMode: vi.fn().mockResolvedValue("auto"),
        onProgress: vi.fn((cb) => {
          progressCb = cb;
          return vi.fn();
        }),
        onError: vi.fn((cb) => {
          errorCb = cb;
          return vi.fn();
        }),
      });
      mockElectronAPI(mockUpdater);

      const unsub = useUpdaterStore.getState().initUpdateListeners();
      act(() => {
        progressCb?.({
          percent: 42,
          bytesPerSecond: 1024,
          total: 2048,
          transferred: 860,
        });
      });
      expect(useUpdaterStore.getState().progress).toBe(42);

      act(() => {
        errorCb?.({ message: "Network failed" });
      });
      expect(useUpdaterStore.getState().status).toBe("error");
      expect(useUpdaterStore.getState().errorMessage).toBe("Network failed");
      unsub();
    });
  });
});
