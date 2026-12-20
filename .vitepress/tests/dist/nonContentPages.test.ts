import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it, expect } from "vitest";

const DIST_DIRECTORY = join(process.cwd(), ".vitepress/dist");
const SITE_URL_PREFIX = "https://danholloran.me/";

// Top-level pages that exist outside the post routes. A new page that is meant
// to be public must be added here on purpose; a repo README or tooling doc
// that VitePress picks up as a page fails this test instead of shipping.
const INTENDED_STATIC_PAGES = [
  "404",
  "index",
  "posts",
  "privacy",
  "resume",
  "themes/grimicorn",
  "themes/grimicorn-neon",
];
const POST_ROUTE_PREFIX = "posts/";
// Post tag and topic URLs are free-form words ("posts/tag/agents"), so the
// file-name check only applies outside the posts routes; a stray underscore
// notes file is rejected everywhere.
const NON_CONTENT_NAME = /(^|\/)(readme|claude|agents|changelog)$|^scripts\//i;
const NOTES_FILE_NAME = /(^|\/)_[^/]*$/;

const FREE_FORM_ROUTE = /^posts\/(tag|topic)\//;

function isNonContentUrl(page: string): boolean {
  if (NOTES_FILE_NAME.test(page)) {
    return true;
  }
  return !FREE_FORM_ROUTE.test(page) && NON_CONTENT_NAME.test(page);
}

function listHtmlPages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      return listHtmlPages(entryPath);
    }
    return entry.name.endsWith(".html")
      ? [relative(DIST_DIRECTORY, entryPath).replace(/\.html$/, "")]
      : [];
  });
}

function sitemapPaths(): string[] {
  const sitemap = readFileSync(join(DIST_DIRECTORY, "sitemap.xml"), "utf8");
  return [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) =>
      match[1].replace(SITE_URL_PREFIX, "").replace(/\/$/, "") || "index",
  );
}

describe("built pages are only intended content", () => {
  it("builds no page outside the intended static pages and post routes", () => {
    const unexpected = listHtmlPages(DIST_DIRECTORY).filter(
      (page) =>
        !page.startsWith(POST_ROUTE_PREFIX) &&
        !INTENDED_STATIC_PAGES.includes(page),
    );

    expect(unexpected).toEqual([]);
  });

  it("builds and lists no README, tooling, or notes page", () => {
    const offenders = [
      ...listHtmlPages(DIST_DIRECTORY),
      ...sitemapPaths(),
    ].filter(isNonContentUrl);

    expect(offenders).toEqual([]);
  });

  it("flags non-content names but not free-form tag routes", () => {
    expect(isNonContentUrl("posts/README")).toBe(true);
    expect(isNonContentUrl("posts/_notes")).toBe(true);
    expect(isNonContentUrl("docs/AGENTS")).toBe(true);
    expect(isNonContentUrl("posts/tag/agents")).toBe(false);
  });

  it("lists every intended static page in the sitemap", () => {
    const listed = sitemapPaths();
    const expectedListed = INTENDED_STATIC_PAGES.filter(
      (page) => page !== "404",
    );

    expect(listed).toEqual(expect.arrayContaining(expectedListed));
  });
});
