import { useId, useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { WikiBundleArticle } from "@/shared/lib/wiki/loadWikiBundle";
import { matchWikiArticle } from "@/shared/lib/wiki/searchWiki";
import { WIKI_GROUPS } from "@/shared/lib/wiki/wikiGroups";

/** One nav entry: the bundle is keyed by slug, the article carries no slug. */
export interface WikiEntry {
  slug: string;
  article: WikiBundleArticle;
}

interface WikiIndexProps {
  /** Every article of the locale, already in display order. */
  entries: WikiEntry[];
  /** The article on screen. */
  activeSlug: string;
  /** Open an article, optionally at one of its headings. */
  onSelect: (slug: string, headingSlug?: string) => void;
}

/** Shared row look for grouped articles and search hits. */
function rowClass(isActive: boolean): string {
  return `block w-full min-h-11 rounded-lg px-3 py-2 text-left text-sm leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
    isActive
      ? "bg-[var(--color-accent-muted)] font-semibold text-[var(--color-accent-light)]"
      : "font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
  }`;
}

/**
 * Search box plus the articles grouped by subject.
 *
 * From `lg` up it is a column beside the article. Below that the list is folded
 * behind a button with the current title, so the article itself stays on the
 * first screen of a phone.
 */
export function WikiIndex({ entries, activeSlug, onSelect }: WikiIndexProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();

  const searching = query.trim() !== "";
  const activeTitle = entries.find((entry) => entry.slug === activeSlug)
    ?.article.title;

  const sections = useMemo(
    () =>
      [...WIKI_GROUPS, undefined]
        .map((group) => ({
          group,
          items: entries.filter((entry) => entry.article.group === group),
        }))
        .filter((section) => section.items.length > 0),
    [entries],
  );

  const hits = useMemo(
    () =>
      searching
        ? entries
            .flatMap((entry) => {
              const match = matchWikiArticle(entry.article, query);
              return match ? [{ ...entry, match }] : [];
            })
            // Stable sort: ties keep the index order.
            .sort((a, b) => a.match.rank - b.match.rank)
        : [],
    [entries, query, searching],
  );

  const select = (slug: string, headingSlug?: string) => {
    setOpen(false);
    setQuery("");
    onSelect(slug, headingSlug);
  };

  return (
    <div className="space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-11rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
      <label className="relative block">
        <span className="sr-only">{t("wiki.search")}</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("wiki.search")}
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-input)] py-2 pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        />
      </label>

      <button
        type="button"
        aria-expanded={open || searching}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="surface flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2 text-left text-sm font-semibold text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] lg:hidden"
      >
        <span className="min-w-0 truncate">
          {t("wiki.allArticles")}
          <span className="font-normal text-[var(--color-text-secondary)]">
            {" "}
            · {activeTitle}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform ${open || searching ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      <nav
        id={listId}
        aria-label={t("nav.wiki")}
        className={`${open || searching ? "block" : "hidden"} surface rounded-xl border border-[var(--color-border)] p-2 lg:block`}
      >
        {searching ? (
          <>
            <p
              role="status"
              className="px-3 py-1.5 text-xs text-[var(--color-text-secondary)]"
            >
              {t("wiki.results", { count: hits.length })}
            </p>
            <ul>
              {hits.map(({ slug, article, match }) => (
                <li key={slug}>
                  <button
                    type="button"
                    onClick={() => select(slug, match.heading?.slug)}
                    aria-current={slug === activeSlug ? "true" : undefined}
                    className={rowClass(slug === activeSlug)}
                  >
                    {article.title}
                    {match.heading ? (
                      <span className="mt-0.5 block text-xs font-normal text-[var(--color-text-secondary)]">
                        {match.heading.text}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          sections.map(({ group, items }) => (
            <section key={group ?? "other"} className="py-1">
              {group ? (
                <h2 className="px-3 pb-1 pt-2 text-xs font-semibold text-[var(--color-text-muted)]">
                  {t(`wiki.groups.${group}`)}
                </h2>
              ) : null}
              <ul>
                {items.map(({ slug, article }) => (
                  <li key={slug}>
                    <button
                      type="button"
                      onClick={() => select(slug)}
                      aria-current={slug === activeSlug ? "true" : undefined}
                      className={rowClass(slug === activeSlug)}
                    >
                      {article.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </nav>
    </div>
  );
}
