import { readFileSync } from "node:fs";
import { join } from "path";
import { Window } from "happy-dom";
import { describe, it, expect, afterAll } from "vitest";
import { findDistProblems } from "../../theme/utils/distArtifacts";
import { coerceFrontmatterString } from "../../theme/utils/frontmatter";
import { loadPublishedPosts } from "../../theme/utils/loadPublishedPosts";

const DIST_DIRECTORY = join(process.cwd(), ".vitepress/dist");

// Characters that have to be escaped, or survive unescaped, in an attribute.
const MARKUP_CHARACTERS = /["'&<]/;
// Hundreds of pages get parsed, well past the default timeout on a slow runner.
const PARSE_ALL_POSTS_TIMEOUT_MS = 60_000;
const browserWindow = new Window();
afterAll(() => browserWindow.happyDOM.close());

function readBuiltPage(slug: string): Document {
  const html = readFileSync(
    join(DIST_DIRECTORY, "posts", `${slug}.html`),
    "utf8",
  );
  const parser = new browserWindow.DOMParser();
  return parser.parseFromString(html, "text/html") as unknown as Document;
}

function metaContent(page: Document, selector: string): string | null {
  return page.querySelector(selector)?.getAttribute("content") ?? null;
}

function builtDescriptions(slug: string): Record<string, unknown> {
  const page = readBuiltPage(slug);
  const jsonLd = page.querySelector('script[type="application/ld+json"]');
  return {
    slug,
    descriptionTagCount: page.querySelectorAll('meta[name="description"]')
      .length,
    description: metaContent(page, 'meta[name="description"]'),
    openGraph: metaContent(page, 'meta[property="og:description"]'),
    twitter: metaContent(page, 'meta[name="twitter:description"]'),
    jsonLd: JSON.parse(jsonLd?.textContent ?? "{}").description,
  };
}

function sourceDescriptions(
  slug: string,
  description: string,
): Record<string, unknown> {
  return {
    slug,
    descriptionTagCount: 1,
    description,
    openGraph: description,
    twitter: description,
    jsonLd: description,
  };
}

// Runs after `npm run build` (see `npm run test:dist`): the generators are
// unit-tested in isolation, this proves buildEnd actually wired them in.
describe("built site output", () => {
  it("contains every expected artifact", () => {
    expect(findDistProblems(DIST_DIRECTORY)).toEqual([]);
  });

  it(
    "keeps every post description whole and escaped only once",
    () => {
      const posts = loadPublishedPosts()
        .map((post) => ({
          slug: post.slug,
          description: coerceFrontmatterString(post.description),
        }))
        .filter((post) => MARKUP_CHARACTERS.test(post.description));

      expect(posts.some((post) => post.description.includes('"'))).toBe(true);
      expect(posts.map((post) => builtDescriptions(post.slug))).toEqual(
        posts.map((post) => sourceDescriptions(post.slug, post.description)),
      );
    },
    PARSE_ALL_POSTS_TIMEOUT_MS,
  );

  it("serves one enforced policy and no header twice", () => {
    const lines = readFileSync(join(DIST_DIRECTORY, "_headers"), "utf8")
      .split("\n")
      .filter((line) => /^\s+\S/.test(line));
    const names = lines.map((line) => line.slice(0, line.indexOf(":")).trim());
    const cacheNames = names.filter(
      (name) => name.toLowerCase() === "cache-control",
    );
    const securityNames = names.filter(
      (name) => name.toLowerCase() !== "cache-control",
    );

    expect(names).not.toContain("Content-Security-Policy-Report-Only");
    expect(
      names.filter((name) => name === "Content-Security-Policy"),
    ).toHaveLength(1);
    expect(new Set(securityNames).size).toBe(securityNames.length);
    expect(cacheNames).toHaveLength(3);
    expect(lines.join("\n")).not.toContain("'unsafe-inline'");
  });
});
