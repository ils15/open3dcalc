import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/platform/desktop/App";
import "@/shared/i18n/i18n";
import "./index.css";
import { initTheme } from "@/platform/desktop/hooks/useTheme";
import { installDesktopNewPiiErasureRenderer } from "@/platform/desktop/newPiiErasureRenderer";
import { ErasureRendererLockedScreen } from "@/platform/desktop/components/ErasureRendererLockedScreen";
import {
  DbErrorBanner,
  PiiUnavailableBanner,
  StartupBridgeFailure,
} from "@/platform/desktop/components/PersistenceBridgeError/PersistenceBridgeError";

let appRoot: ReturnType<typeof ReactDOM.createRoot> | null = null;

// Initialize theme BEFORE React renders to prevent flash of wrong theme.
initTheme();

// Initialize SQLite persistence bridge BEFORE React renders.
// This loads data from SQLite → localStorage so Zustand stores
// hydrate with durable data instead of stale/empty localStorage.
//
// BOTH outcomes below are terminal and neither is a blank window. The promise
// used to carry only a `.then`, so a rejection — a local storage refusal,
// an unreadable manifest, or a SQLite error
// on the first listKeys — left an empty #root with no message and no focusable
// element, and the app looked broken rather than refused. Failing closed is
// still the rule: a renderer that hydrated from stale localStorage would look
// like it worked and then lose every write. It just says so now.
const isBetaBuild = import.meta.env.VITE_BETA_CHANNEL === true;
const persistenceReady = isBetaBuild
  ? Promise.resolve()
  : import("@/platform/desktop/overrides/persistence-bridge").then(
      ({ initPersistenceBridge }) => initPersistenceBridge(),
    );

persistenceReady
  .then(() => {
    const rootElement = document.getElementById("root");
    if (!rootElement) throw new Error("Desktop renderer root is unavailable");
    appRoot = ReactDOM.createRoot(rootElement);

    // Main may ask any renderer (including auxiliary BrowserWindows) to clear
    // memory. Tear down the complete React tree before the bridge clears the
    // persistent stores and acknowledges the request.
    installDesktopNewPiiErasureRenderer({
      teardown: () => {
        if (!appRoot) throw new Error("Desktop renderer root is unavailable");
        appRoot.unmount();
        appRoot = ReactDOM.createRoot(rootElement);
        appRoot.render(
          <React.StrictMode>
            <ErasureRendererLockedScreen />
          </React.StrictMode>,
        );
      },
    });

    appRoot.render(
      <React.StrictMode>
        {/* The production subscribers for the bridge's two signals. They live
            here rather than in App because the app is not guaranteed to mount —
            a bridge that works at startup and fails later still has to be able
            to say so.

            `PiiUnavailableBanner` is the visible half of per-key isolation:
            the app starts on a profile where one stored value may be unreadable,
            leaves that key untouched and hydrates the rest, and this
            is what stops that from being indistinguishable from data loss. It
            is mounted unconditionally because the event fires DURING
            `initPersistenceBridge()`, i.e. before this tree exists — the
            banner reads it from a ref-free module-level latch so a signal
            raised before mount is not lost. */}
        <DbErrorBanner />
        <PiiUnavailableBanner />
        <App />
      </React.StrictMode>,
    );
  })
  .catch((error: unknown) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <StartupBridgeFailure error={error} />
      </React.StrictMode>,
    );
  });
