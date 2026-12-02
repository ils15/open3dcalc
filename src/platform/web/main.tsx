import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/platform/web/App";
import "@/shared/i18n/i18n";
import "./index.css";
import { initTheme } from "@/shared/hooks/useTheme";
import { ErrorBoundary } from "@/shared/components/ErrorBoundary";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { initWebPiiPersistence } from "@/shared/lib/webPiiStartup";
import { startWebPiiTabSession } from "@/shared/lib/webPiiErasure";
import { WebPiiStartupFailure } from "@/platform/web/components/WebPiiStartupFailure";
import { WEB_PII_WRITE_FAILURE_EVENT } from "@/shared/lib/webPiiPersistence";
// Initialize theme BEFORE React renders to prevent flash of wrong theme.
try {
  initTheme();
} catch (e) {
  console.warn("[main.tsx] Failed to initialize theme:", e);
}

const rootEl = document.getElementById("root");
if (rootEl) {
  const root = ReactDOM.createRoot(rootEl);
  const renderApp = (): void => {
    root.render(
      <React.StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </React.StrictMode>,
    );
  };
  const renderWriteFailure = (): void => {
    root.render(
      <React.StrictMode>
        <WebPiiStartupFailure
          mode="write"
          onRetry={() => window.location.reload()}
        />
      </React.StrictMode>,
    );
  };
  window.addEventListener(WEB_PII_WRITE_FAILURE_EVENT, renderWriteFailure);

  if (isBetaChannel) {
    renderApp();
  } else {
    void startWebPiiTabSession()
      .then(() => initWebPiiPersistence())
      .then(renderApp)
      .catch(() => {
        root.render(
          <React.StrictMode>
            <WebPiiStartupFailure onRetry={() => window.location.reload()} />
          </React.StrictMode>,
        );
      });
  }
}
