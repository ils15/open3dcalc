import { describe, expect, it } from "vitest";

import type { WikiBundleArticle } from "../loadWikiBundle";
import { matchWikiArticle } from "../searchWiki";

const article = {
  title: "Custos da Máquina",
  html: "<h2>Depreciação</h2><p>Energia &amp; manutenção da <strong>impressora</strong>.</p>",
  toc: [{ depth: 2, text: "Depreciação", slug: "user-content-depreciação" }],
} as unknown as WikiBundleArticle;

describe("matchWikiArticle", () => {
  it("ignores accents and case in the title", () => {
    expect(matchWikiArticle(article, "maquina CUSTOS")).toEqual({ rank: 0 });
  });

  it("points to the heading that matched", () => {
    expect(matchWikiArticle(article, "depreciacao")).toEqual({
      rank: 1,
      heading: { text: "Depreciação", slug: "user-content-depreciação" },
    });
  });

  it("searches the visible text, not the markup", () => {
    expect(matchWikiArticle(article, "energia impressora")).toEqual({ rank: 2 });
    expect(matchWikiArticle(article, "strong")).toBeNull();
  });

  it("needs every word and ignores an empty query", () => {
    expect(matchWikiArticle(article, "energia resina")).toBeNull();
    expect(matchWikiArticle(article, "   ")).toBeNull();
  });
});
