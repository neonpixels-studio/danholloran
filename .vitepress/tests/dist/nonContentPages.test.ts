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
  "privacy",
  "resume",
  "themes/grimicorn",
  "themes/grimicorn-neon",
];
const POST_ROUTE_PREFIX = "posts/";
const NON_CONTENT_URL =
  /(^|\/)(readme|claude|agents|changelog)$|^scripts\/|(^|\/)_[^/]*$/i;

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
  return [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
    match[1].replace(SITE_URL_PREFIX, "").replace(/\/$/, ""),
  );
}

describe("built pages are only intended content", () => {
  it("builds no page outside the intended static pages and post routes", () => {
    const unexpected = listHtmlPages(DIST_DIRECTORY).filter(
      (page) =>
        !page.startsWith(POST_ROUTE_PREFIX) &&
        !INTENDED_STATIC_PAGES.includes(page) &&
        page !== "posts",
    );

    expect(unexpected).toEqual([]);
  });

  it("builds and lists no README, tooling, or notes page", () => {
    const offenders = [
      ...listHtmlPages(DIST_DIRECTORY),
      ...sitemapPaths(),
    ].filter((page) => NON_CONTENT_URL.test(page));

    expect(offenders).toEqual([]);
  });

  it("lists every intended static page in the sitemap", () => {
    const listed = sitemapPaths();
    const expectedListed = INTENDED_STATIC_PAGES.filter(
      (page) => page !== "404" && page !== "index",
    );

    expect(listed).toEqual(expect.arrayContaining(expectedListed));
  });
});
