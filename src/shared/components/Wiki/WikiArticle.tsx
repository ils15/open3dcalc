import { memo, useState } from "react";
import type { MouseEvent } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { WikiTocItem } from "@/shared/lib/wiki/markdownToHtml";
import type { WikiBundleArticle } from "@/shared/lib/wiki/loadWikiBundle";

import "./wiki.css";

/**
 * Indent per heading depth so the table of contents reads as nested.
 */
const TOC_INDENT: Record<WikiTocItem["depth"], string> = {
  1: "pl-0",
  2: "pl-4",
  3: "pl-8",
};

interface WikiArticleProps {
  /**
   * The bundle entry to render: `{ title, order, toc, html }`. The `html` was
   * compiled and sanitized at build time (see
   * `src/shared/lib/wiki/markdownToHtml.ts`), so it is injected as-is.
   */
  article: WikiBundleArticle;
  /**
   * Delegated click handler over the article body.
   *
   * The body is raw HTML (`dangerouslySetInnerHTML`), so its anchors are not
   * React elements and no `onClick` prop can be attached to them individually.
   * React still bubbles synthetic clicks through the container, which is what
   * lets `WikiPage` intercept same-document fragments — the case that matters:
   * a cross-link points at the heading id of ANOTHER article, and the browser
   * cannot find it on the current page. `WikiPage` owns the bundle, so only it
   * can map the id to the owning slug and switch articles. Same-article
   * anchors and unknown ids are left to the browser / left inert.
   */
  onAnchorClick: (event: MouseEvent<HTMLElement>) => void;
}

/**
 * Renders one wiki article: a table of contents built from the build-time `toc`
 * field, whose anchors point at the ids `rehype-slug` wrote onto the headings
 * (`#user-content-<slug>`), and the body.
 *
 * On wide screens the contents sit beside the text; elsewhere they fold above
 * it, closed, so a phone still shows the article first.
 *
 * The body goes through a SINGLE `dangerouslySetInnerHTML`: the whole
 * remark/rehype pipeline (including `rehype-sanitize`) ran at build time, so no
 * markdown parser and no raw HTML reach the client.
 *
 * Memoized because the page around it holds the search text: a re-render would
 * rewrite the injected HTML and drop the focus placed on a heading.
 */
export const WikiArticle = memo(function WikiArticle({
  article,
  onAnchorClick,
}: WikiArticleProps) {
  const { t } = useTranslation();
  const [tocOpen, setTocOpen] = useState(false);

  const { toc } = article;

  return (
    <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_15rem] 2xl:gap-6">
      {toc.length > 0 ? (
        <nav
          aria-label={t("wiki.toc")}
          className="surface rounded-xl border border-[var(--color-border)] 2xl:sticky 2xl:top-4 2xl:order-2 2xl:max-h-[calc(100dvh-11rem)] 2xl:self-start 2xl:overflow-y-auto 2xl:border-0 2xl:bg-transparent 2xl:shadow-none"
        >
          <button
            type="button"
            aria-expanded={tocOpen}
            onClick={() => setTocOpen((value) => !value)}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-4 py-2 text-left text-sm font-semibold text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] 2xl:hidden"
          >
            {t("wiki.onThisPage")}
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${tocOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          <ul
            className={`${tocOpen ? "block" : "hidden"} px-4 pb-3 2xl:block 2xl:border-l 2xl:border-[var(--color-border)] 2xl:pb-0 2xl:pl-3 2xl:pr-0`}
          >
            {toc.map((item) => (
              <li key={item.slug}>
                <a
                  href={`#${item.slug}`}
                  className={`block py-1.5 text-sm leading-snug text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-accent)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${TOC_INDENT[item.depth]}`}
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <article
        className="wiki-prose surface min-w-0 rounded-xl border border-[var(--color-border)] p-5 sm:p-6 lg:p-8 [&_blockquote]:max-w-[75ch] [&_li]:max-w-[75ch] [&_p]:max-w-[75ch]"
        onClick={onAnchorClick}
        dangerouslySetInnerHTML={{ __html: article.html }}
      />
    </div>
  );
});
