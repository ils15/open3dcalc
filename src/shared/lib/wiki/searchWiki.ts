import type { WikiBundleArticle } from "./loadWikiBundle";

/** Lowercase and accent-free, so "maquina" finds "Máquina". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Visible text of a compiled article: tags out, the common entities decoded. */
function articleText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x26;|&amp;/g, "&")
    .replace(/&#x3C;|&lt;/g, "<")
    .replace(/\s+/g, " ");
}

/** One search hit: the article, and the section that matched when known. */
export interface WikiSearchMatch {
  /** Heading that contains the terms, or `undefined` for a title/body match. */
  heading?: { text: string; slug: string };
  /** Lower is better: title, then heading, then body. */
  rank: 0 | 1 | 2;
}

/**
 * Match one article against a query. Every word has to appear, in any order.
 *
 * @returns the match, or `null` when the article does not have all the words.
 */
export function matchWikiArticle(
  article: WikiBundleArticle,
  query: string,
): WikiSearchMatch | null {
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const hasAll = (text: string) => {
    const normalized = normalizeSearchText(text);
    return words.every((word) => normalized.includes(word));
  };

  if (hasAll(article.title)) return { rank: 0 };

  const heading = article.toc.find((item) => hasAll(item.text));
  if (heading) {
    return { rank: 1, heading: { text: heading.text, slug: heading.slug } };
  }

  return hasAll(articleText(article.html)) ? { rank: 2 } : null;
}
