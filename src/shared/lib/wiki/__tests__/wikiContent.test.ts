import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { markdownToHtml } from "../markdownToHtml";
import { WIKI_GROUPS } from "../wikiGroups";

const ROOT = path.resolve(process.cwd(), "docs", "wiki");
const read = (locale: string) =>
  fs
    .readdirSync(path.join(ROOT, locale))
    .filter((file) => file.endsWith(".md"))
    .map((file) => ({
      file,
      ...markdownToHtml(fs.readFileSync(path.join(ROOT, locale, file), "utf8")),
    }));

describe.each(["pt-BR", "en-US"])("wiki content in %s", (locale) => {
  const articles = read(locale);

  it("puts every article in a group", () => {
    const loose = articles.filter(
      ({ frontmatter }) =>
        !frontmatter.group || !WIKI_GROUPS.includes(frontmatter.group),
    );
    expect(loose.map(({ file }) => file)).toEqual([]);
  });

  it("resolves every internal link", () => {
    const ids = new Set(
      articles.flatMap(({ html }) =>
        [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]),
      ),
    );
    const broken = articles.flatMap(({ file, html }) =>
      [...html.matchAll(/href="#([^"]+)"/g)]
        .map((match) => decodeURIComponent(match[1]))
        .filter((id) => !ids.has(id))
        .map((id) => `${file} -> ${id}`),
    );
    expect(broken).toEqual([]);
  });

  it("ships every image it shows, in its own language, with alt text", () => {
    const problems = articles.flatMap(({ file, html }) =>
      [...html.matchAll(/<img[^>]*>/g)].flatMap(([tag]) => {
        const src = /src="([^"]*)"/.exec(tag)?.[1] ?? "";
        const alt = /alt="([^"]*)"/.exec(tag)?.[1] ?? "";
        const ok =
          alt !== "" &&
          src.startsWith(`wiki/${locale}/`) &&
          fs.existsSync(path.resolve(process.cwd(), "public", src));
        return ok ? [] : [`${file} -> ${src}`];
      }),
    );
    expect(problems).toEqual([]);
  });
});
