import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { parseFrontmatter } from "../../theme/utils/frontmatter";
import { isPublished } from "../../theme/utils/loadPublishedPosts";

const LIGHTHOUSE_CONFIG_PATH = ".lighthouserc.json";
const LIGHTHOUSE_ORIGIN = "http://localhost";
const POSTS_DIR = ".vitepress/content/posts";
// lhci's static server (staticDistDir) does not apply cleanUrls, so
// extensionless URLs 404; audited pages must name the built .html file.
const HTML_EXTENSION = ".html";
const POSTS_PATH_PREFIX = "posts/";
const POST_URL_PREFIX = `${LIGHTHOUSE_ORIGIN}/${POSTS_PATH_PREFIX}`;
const CODE_HEAVY_POST_SLUG = "laravel-and-websockets";
const PRIVACY_PAGE = "privacy";
const GRIMICORN_THEME_PAGES = ["themes/grimicorn", "themes/grimicorn-neon"];
// VitePress generates the 404 page from its theme's NotFoundView, so it has
// no markdown source; the static server serves dist/404.html with a 200 here.
const NOT_FOUND_PAGE = "404";
const GENERATED_PAGES = [NOT_FOUND_PAGE];
const NEWLY_AUDITED_PAGES = [
  PRIVACY_PAGE,
  ...GRIMICORN_THEME_PAGES,
  NOT_FOUND_PAGE,
];
// Counts opening and closing fence lines, so two per code block.
const CODE_FENCE = /^(```|~~~)/gm;
const FENCES_PER_CODE_BLOCK = 2;
const MIN_CODE_BLOCKS = 3;

function readLighthouseConfig() {
  return JSON.parse(
    readFileSync(join(process.cwd(), LIGHTHOUSE_CONFIG_PATH), "utf8"),
  );
}

function readAuditedUrls(): string[] {
  const config = readLighthouseConfig();
  const urls = config?.ci?.collect?.url;
  expect(Array.isArray(urls), "ci.collect.url must be an array").toBe(true);
  return urls;
}

function pageUrl(pagePath: string): string {
  return `${LIGHTHOUSE_ORIGIN}/${pagePath}${HTML_EXTENSION}`;
}

function postUrl(slug: string): string {
  return pageUrl(`${POSTS_PATH_PREFIX}${slug}`);
}

function readPost(slug: string) {
  const filePath = join(process.cwd(), POSTS_DIR, `${slug}.md`);
  expect(existsSync(filePath), `${filePath} must exist`).toBe(true);
  return parseFrontmatter(readFileSync(filePath, "utf8"));
}

function readAuditedPagePaths(): string[] {
  return readAuditedUrls()
    .filter((url) => url.endsWith(HTML_EXTENSION))
    .map((url) =>
      url.slice(`${LIGHTHOUSE_ORIGIN}/`.length, -HTML_EXTENSION.length),
    );
}

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

describe(".lighthouserc.json collect.url", () => {
  // The blog index (a grid of post hero images) is the image-heavy audit target.
  it("audits the home page, the blog index and the resume page", () => {
    const urls = readAuditedUrls();
    expect(urls).toContain(`${LIGHTHOUSE_ORIGIN}/`);
    expect(urls).toContain(POST_URL_PREFIX);
    expect(urls).toContain(pageUrl("resume"));
  });

  it("audits a code-heavy post page", () => {
    const urls = readAuditedUrls();
    expect(urls).toContain(postUrl(CODE_HEAVY_POST_SLUG));
  });

  it("only uses URLs the static server can resolve", () => {
    const unresolvable = readAuditedUrls().filter(
      (url) => !url.endsWith("/") && !url.endsWith(HTML_EXTENSION),
    );
    expect(unresolvable).toEqual([]);
  });

  it("audits the privacy page, both Grimicorn theme pages and the 404 page", () => {
    const urls = readAuditedUrls();
    NEWLY_AUDITED_PAGES.forEach((page) => {
      expect(urls).toContain(pageUrl(page));
    });
  });

  it("backs every non-post page URL with a markdown source", () => {
    const pagePaths = readAuditedPagePaths().filter(
      (pagePath) =>
        !pagePath.startsWith(POSTS_PATH_PREFIX) &&
        !GENERATED_PAGES.includes(pagePath),
    );
    expect(pagePaths.length).toBeGreaterThan(0);
    pagePaths.forEach((pagePath) => {
      const sourcePath = join(process.cwd(), `${pagePath}.md`);
      expect(existsSync(sourcePath), `${sourcePath} must exist`).toBe(true);
    });
  });

  it("only points at published posts so the audited URL never 404s", () => {
    const slugs = readAuditedPagePaths()
      .filter((pagePath) => pagePath.startsWith(POSTS_PATH_PREFIX))
      .map((pagePath) => pagePath.slice(POSTS_PATH_PREFIX.length));
    expect(slugs.length).toBeGreaterThan(0);
    slugs.forEach((slug) => {
      const { data } = readPost(slug);
      expect(isPublished(data, slug)).toBe(true);
    });
  });

  it("keeps the code-heavy post code-heavy", () => {
    const { content } = readPost(CODE_HEAVY_POST_SLUG);
    const codeBlocks =
      countMatches(content, CODE_FENCE) / FENCES_PER_CODE_BLOCK;
    expect(codeBlocks).toBeGreaterThanOrEqual(MIN_CODE_BLOCKS);
  });
});

type AssertMatrixEntry = {
  matchingUrlPattern: string;
  assertions: Record<string, [string, Record<string, unknown>]>;
};

const CATCH_ALL_PATTERN = ".*";
const IMAGE_BUDGET_ASSERTIONS = [
  "total-byte-weight",
  "unsized-images",
  "image-size-responsive",
];
const PERFORMANCE_CATEGORY = "categories:performance";
const CATEGORY_MIN_SCORES: Record<string, number> = {
  [PERFORMANCE_CATEGORY]: 0.85,
  "categories:accessibility": 1,
  "categories:best-practices": 0.95,
  "categories:seo": 1,
};
// Measured 345-375 KB on the audited pages (Nov 2026); the cap leaves headroom
// for CI variance and catches large regressions (several unoptimized images).
const MAX_BUDGET_BYTES = 600_000;

// assertMatrix cannot be combined with top-level assertions, so the category
// scores live in a catch-all entry next to the image budget entry.
function readAssertMatrix(): AssertMatrixEntry[] {
  const matrix = readLighthouseConfig()?.ci?.assert?.assertMatrix;
  expect(Array.isArray(matrix), "assertMatrix must be an array").toBe(true);
  return matrix;
}

function accessibilityMinScoresFor(
  matrix: AssertMatrixEntry[],
  url: string,
): { level: string; minScore: unknown }[] {
  return matrix
    .filter((entry) => new RegExp(entry.matchingUrlPattern).test(url))
    .map((entry) => entry.assertions["categories:accessibility"])
    .filter(Boolean)
    .map((gate) => ({ level: gate[0], minScore: gate[1]?.minScore }));
}

function readImageBudget(): AssertMatrixEntry {
  const entry = readAssertMatrix().find(
    (candidate) => candidate.assertions?.["total-byte-weight"],
  );
  expect(
    entry,
    "an assertMatrix entry must budget total-byte-weight",
  ).toBeDefined();
  return entry as AssertMatrixEntry;
}

describe(".lighthouserc.json image and page weight budget", () => {
  it("applies to the blog index and the code-heavy post only", () => {
    const pattern = new RegExp(readImageBudget().matchingUrlPattern);
    expect(pattern.test(POST_URL_PREFIX)).toBe(true);
    expect(pattern.test(postUrl(CODE_HEAVY_POST_SLUG))).toBe(true);
    expect(pattern.test(`${LIGHTHOUSE_ORIGIN}/`)).toBe(false);
    expect(pattern.test(pageUrl("resume"))).toBe(false);
    expect(pattern.test(postUrl("some-other-post"))).toBe(false);
    expect(pattern.test(`${POST_URL_PREFIX}laravel-and-websocketsXhtml`)).toBe(
      false,
    );
  });

  it("matches exactly the index and code-heavy post in collect.url", () => {
    const pattern = new RegExp(readImageBudget().matchingUrlPattern);
    const budgetedUrls = readAuditedUrls().filter((url) => pattern.test(url));
    expect(budgetedUrls.sort()).toEqual(
      [POST_URL_PREFIX, postUrl(CODE_HEAVY_POST_SLUG)].sort(),
    );
  });

  it("asserts page weight and image sizing as errors", () => {
    const { assertions } = readImageBudget();
    IMAGE_BUDGET_ASSERTIONS.forEach((auditId) => {
      expect(assertions[auditId]?.[0], auditId).toBe("error");
    });
  });

  it("caps total byte weight at the budget", () => {
    const { assertions } = readImageBudget();
    expect(assertions["total-byte-weight"][1].maxNumericValue).toBe(
      MAX_BUDGET_BYTES,
    );
  });

  it("uses median weight and worst-case image sizing across runs", () => {
    const { assertions } = readImageBudget();
    expect(assertions["total-byte-weight"][1].aggregationMethod).toBe(
      "median-run",
    );
    expect(assertions["unsized-images"][1].aggregationMethod).toBe(
      "pessimistic",
    );
    expect(assertions["image-size-responsive"][1].aggregationMethod).toBe(
      "pessimistic",
    );
  });

  it("requires sized, responsive images", () => {
    const { assertions } = readImageBudget();
    expect(assertions["unsized-images"][1].minScore).toBe(1);
    expect(assertions["image-size-responsive"][1].minScore).toBe(1);
  });
});

describe(".lighthouserc.json home page image sizing", () => {
  const homeUrl = `${LIGHTHOUSE_ORIGIN}/`;

  function readHomeBudget(): AssertMatrixEntry {
    const entries = readAssertMatrix().filter(
      (candidate) =>
        candidate.matchingUrlPattern !== CATCH_ALL_PATTERN &&
        new RegExp(candidate.matchingUrlPattern).test(homeUrl),
    );
    expect(
      entries,
      "exactly one assertMatrix entry must target the home page",
    ).toHaveLength(1);
    return entries[0];
  }

  it("matches the home page and nothing else", () => {
    const pattern = new RegExp(readHomeBudget().matchingUrlPattern);
    const matchedUrls = readAuditedUrls().filter((url) => pattern.test(url));
    expect(matchedUrls).toEqual([homeUrl]);
    expect(pattern.test(POST_URL_PREFIX)).toBe(false);
    expect(pattern.test(pageUrl("resume"))).toBe(false);
    expect(pattern.test(`${LIGHTHOUSE_ORIGIN}/?x=1`)).toBe(false);
  });

  it("requires sized images on every run, as an error", () => {
    const assertion = readHomeBudget().assertions["unsized-images"];
    expect(assertion, "unsized-images must be asserted").toBeDefined();
    expect(assertion[0]).toBe("error");
    expect(assertion[1].minScore).toBe(1);
    expect(assertion[1].aggregationMethod).toBe("pessimistic");
  });

  it("does not add a page weight budget to the home page", () => {
    expect(readHomeBudget().assertions["total-byte-weight"]).toBeUndefined();
  });
});

describe(".lighthouserc.json category thresholds", () => {
  it("does not mix top-level assertions with assertMatrix", () => {
    expect(readLighthouseConfig()?.ci?.assert?.assertions).toBeUndefined();
  });

  it("never lowers the accessibility gate for the newly audited pages", () => {
    const matrix = readAssertMatrix();
    NEWLY_AUDITED_PAGES.map(pageUrl).forEach((url) => {
      const minScores = accessibilityMinScoresFor(matrix, url);
      expect(minScores.length, url).toBeGreaterThan(0);
      expect(minScores, url).toEqual(
        minScores.map(() => ({ level: "error", minScore: 1 })),
      );
    });
  });

  it("keeps the category score assertions on every audited page", () => {
    const catchAll = readAssertMatrix().find(
      (entry) => entry.matchingUrlPattern === CATCH_ALL_PATTERN,
    );
    expect(catchAll, "a catch-all assertMatrix entry must exist").toBeDefined();
    Object.entries(CATEGORY_MIN_SCORES).forEach(([categoryId, minScore]) => {
      const assertion = catchAll?.assertions[categoryId];
      expect(assertion?.[0], categoryId).toBe("error");
      expect(assertion?.[1].minScore, categoryId).toBe(minScore);
      expect(assertion?.[1].aggregationMethod, categoryId).toBe(
        categoryId === PERFORMANCE_CATEGORY ? "median" : "median-run",
      );
    });
  });
});
