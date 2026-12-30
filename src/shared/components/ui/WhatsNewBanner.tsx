import React, { useContext, useEffect, useMemo, useState } from "react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { APP_VERSION } from "@/shared/version";
import { NavigateToTabContext } from "@/shared/components/AppShell/NavigationContext";
import { renderInlineMarkdown } from "@/shared/components/Changelog/renderInlineMarkdown";

export const LAST_SEEN_VERSION_KEY = "open3dcalc_last_seen_version";
const MAX_HIGHLIGHTS = 3;

interface VersionSection {
  title: string;
  items: string[];
}

interface VersionEntry {
  version: string;
  date: string;
  sections: VersionSection[];
}

export interface WhatsNewBannerProps {
  /** Optional callback to switch tabs in hosts that own local tab state (e.g. StudioLayout). */
  onViewChangelog?: () => void;
}

function readLastSeenVersion(): string | null {
  try {
    return typeof window !== "undefined"
      ? window.localStorage.getItem(LAST_SEEN_VERSION_KEY)
      : null;
  } catch {
    return null;
  }
}

function writeLastSeenVersion(version: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LAST_SEEN_VERSION_KEY, version);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing / quota exceeded)
  }
}

function extractHighlights(entry: VersionEntry | undefined): string[] {
  if (!entry || !Array.isArray(entry.sections)) return [];

  const nonContributorItems: string[] = [];
  const allItems: string[] = [];

  for (const section of entry.sections) {
    if (!Array.isArray(section.items)) continue;
    const isContributors = /contrib/i.test(section.title);
    for (const item of section.items) {
      if (typeof item !== "string" || !item.trim()) continue;
      allItems.push(item);
      if (!isContributors) {
        nonContributorItems.push(item);
      }
    }
  }

  const source =
    nonContributorItems.length > 0 ? nonContributorItems : allItems;
  return source.slice(0, MAX_HIGHLIGHTS);
}

export const WhatsNewBanner: React.FC<WhatsNewBannerProps> = ({
  onViewChangelog,
}) => {
  const { t, i18n } = useTranslation();
  const navigateToTab = useContext(NavigateToTabContext);

  const [visible, setVisible] = useState<boolean>(() => {
    const lastSeen = readLastSeenVersion();
    return lastSeen !== null && lastSeen !== APP_VERSION;
  });

  // On first-ever install (no stored version yet), record APP_VERSION silently
  // so brand-new users are not interrupted during onboarding.
  useEffect(() => {
    if (readLastSeenVersion() === null) {
      writeLastSeenVersion(APP_VERSION);
    }
  }, []);

  const highlights = useMemo(() => {
    const raw = t("changelog.versions", { returnObjects: true });
    if (!Array.isArray(raw)) return [];
    const entry = (raw as VersionEntry[]).find(
      (item) => item?.version === APP_VERSION,
    );
    return extractHighlights(entry);
  }, [t]);

  if (!visible) return null;

  const isEnglish = (i18n?.resolvedLanguage || i18n?.language || "")
    .toLowerCase()
    .startsWith("en");

  const dismiss = () => {
    writeLastSeenVersion(APP_VERSION);
    setVisible(false);
  };

  const handleViewChangelog = () => {
    writeLastSeenVersion(APP_VERSION);
    setVisible(false);
    onViewChangelog?.();
    navigateToTab?.("changelog");
  };

  return (
    <div
      role="region"
      aria-label={
        isEnglish
          ? `What's new in v${APP_VERSION}`
          : `Novidades da versão v${APP_VERSION}`
      }
      data-testid="whats-new-banner"
      className="w-full border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]/95 backdrop-blur-md shadow-xs"
    >
      <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 sm:px-6 py-2.5">
        <div className="flex items-start sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--color-accent-subtle)] border border-[var(--color-border-accent)] flex items-center justify-center shrink-0 text-[var(--color-accent)]">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-[var(--color-bg-primary)] text-[var(--color-accent)] border border-[var(--color-border-subtle)] shrink-0">
                v{APP_VERSION}
              </span>
              <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                {isEnglish
                  ? "What's new in this update"
                  : "Novidades desta atualização"}
              </span>
            </div>
            {highlights.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs text-[var(--color-text-secondary)] leading-relaxed">
                {highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span
                      className="text-[var(--color-accent)] shrink-0"
                      aria-hidden="true"
                    >
                      •
                    </span>
                    <span>{renderInlineMarkdown(item)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {isEnglish
                  ? `Open3DCalc was updated to v${APP_VERSION}. Check out the latest improvements and fixes.`
                  : `O Open3DCalc foi atualizado para a v${APP_VERSION}. Confira as melhorias e correções mais recentes.`}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={handleViewChangelog}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] hover:bg-[var(--color-accent-fill-hover)] transition-colors shadow-xs focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none font-display"
          >
            <span>
              {isEnglish ? "View full changelog" : "Ver changelog completo"}
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label={
              isEnglish ? "Dismiss what's new" : "Dispensar novidades"
            }
            className="shrink-0 p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
