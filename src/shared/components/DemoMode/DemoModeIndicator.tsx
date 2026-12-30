import { useEffect, useRef } from "react";
import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles, X } from "lucide-react";

import { useDemoModeStore } from "@/shared/stores/demoModeStore";
import { useDemoWindowTitle, useIsDemoMode } from "@/shared/hooks/useDemoMode";

/**
 * Persistent banner shown for the whole duration of a demo session.
 *
 * Rendered directly under the `Header` in both the web and desktop shells, so
 * it survives every tab switch: the user can never be inside the demo without
 * knowing it, and the exit action is always one keyboard focus away. It takes
 * over from `DemoModeButton`, which renders nothing while the demo is active.
 *
 * The entry button unmounting drops keyboard focus back to `<body>`; the effect
 * below moves it to the exit button, but only when focus is really orphaned —
 * a user who is mid-interaction elsewhere keeps their focus.
 *
 * Accessibility: accent ink on the accent wash clears AA (4.5:1) in both themes.
 */
export function DemoModeIndicator(): ReactElement | null {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n?.language?.startsWith("en"));
  const isActive = useIsDemoMode();
  useDemoWindowTitle();
  const exitButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isActive && document.activeElement === document.body) {
      exitButtonRef.current?.focus();
    }
  }, [isActive]);

  if (!isActive) {
    return null;
  }

  return (
    <section
      aria-label={t("demo.indicator.title")}
      className="w-full border-b bg-[var(--color-accent-muted)] border-[var(--color-accent)]/30"
    >
      <div className="max-w-[1600px] 2xl:max-w-[1920px] mx-auto w-full px-4 sm:px-6 lg:px-12 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1 flex items-center gap-2.5 sm:gap-3">
          <Sparkles
            className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-[var(--color-accent)]"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-3">
            <strong className="text-xs sm:text-sm font-bold text-[var(--color-accent)]">
              <span className="sm:hidden">
                {isEn ? "Demo Mode" : "Modo Demo"}
              </span>
              <span className="hidden sm:inline whitespace-nowrap">
                {t("demo.indicator.title")}
              </span>
            </strong>
            <p className="hidden sm:block text-[13px] text-[var(--color-accent)] truncate">
              {t("demo.indicator.description")}
            </p>
          </div>
        </div>

        <button
          ref={exitButtonRef}
          type="button"
          onClick={() => useDemoModeStore.getState().exit()}
          className="inline-flex items-center gap-1.5 shrink-0 px-3 py-1.5 min-h-10 sm:min-h-[36px] text-xs font-bold rounded-lg border border-[var(--color-accent)]/40 text-[var(--color-accent)] hover:border-[var(--color-accent)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          aria-label={t("demo.indicator.exitAriaLabel")}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="sm:hidden">{isEn ? "Exit" : "Sair"}</span>
          <span className="hidden sm:inline">{t("demo.indicator.exit")}</span>
        </button>
      </div>
    </section>
  );
}
