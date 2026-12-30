/**
 * Index sections of the wiki, in display order.
 *
 * Lives in its own module because both sides need it: the build-time parser
 * validates the `group` frontmatter against this list, and the client renders
 * the sections in this order. Importing it from `markdownToHtml` would pull the
 * remark/rehype pipeline into the client bundle.
 */
export const WIKI_GROUPS = [
  "start",
  "calculator",
  "sales",
  "workshop",
  "help",
] as const;

export type WikiGroup = (typeof WIKI_GROUPS)[number];
