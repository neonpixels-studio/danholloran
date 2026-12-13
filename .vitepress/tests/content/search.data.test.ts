import { describe, it, expect, vi, afterEach } from "vitest";
import type { ContentData } from "vitepress";
import type { PostSearchItem } from "@typedefs";
import { transformSearchData } from "../../content/posts/search.data.ts";
import { POSTS_GLOB } from "../../content/posts/transformPosts.ts";

// createContentLoader is provided by vitepress at build time and throws
// outside an active vitepress process (see posts.data.test.ts for the same
// pattern); capture the pattern/config it's handed so the wiring itself can
// be asserted. Behavior is exercised by calling the exported transform
// directly, matching how transformPosts.test.ts tests transformPosts.
// `var`, not `let`: the mocked `createContentLoader` below runs as a side
// effect of the static `transformSearchData` import above (search.data.ts
// calls createContentLoader at module scope), which executes before a
// hoisted-but-not-yet-initialized `let` binding would be reachable.
// eslint-disable-next-line no-var
var capturedPattern: string;
// eslint-disable-next-line no-var
var capturedConfig: { transform: (_data: ContentData[]) => PostSearchItem[] };

vi.mock("vitepress", () => ({
  createContentLoader: (pattern: string, config: typeof capturedConfig) => {
    capturedPattern = pattern;
    capturedConfig = config;
    return { watch: [], load: () => [] };
  },
}));

const DEFAULT_FRONTMATTER = {
  title: "Example Post",
  draft: false,
  topic: "development",
  date: "2025-01-01T00:00:00.000Z",
  description: "An example post.",
};

const DEFAULT_URL = "/.vitepress/content/posts/example-post";

// Most cases only vary one or two frontmatter fields; hoisting the rest of
// the frontmatter keeps each test focused on the one thing it's proving.
// `url` is a separate parameter (not a frontmatter override) so a future
// frontmatter field literally named `url` can't be silently rerouted onto
// the ContentData record instead of into frontmatter.
function makeRawPost(
  frontmatterOverrides: Record<string, unknown> = {},
  url: string = DEFAULT_URL,
): ContentData {
  return {
    url,
    src: undefined,
    html: undefined,
    excerpt: undefined,
    frontmatter: { ...DEFAULT_FRONTMATTER, ...frontmatterOverrides },
  } as ContentData;
}

function makeRawPostWithTags(tags: unknown): ContentData {
  return makeRawPost({ tags });
}

describe("search.data.ts list loader", () => {
  it("registers the shared posts glob and transformSearchData with createContentLoader", () => {
    expect(capturedPattern).toBe(POSTS_GLOB);
    expect(capturedConfig.transform).toBe(transformSearchData);
  });
});

describe("transformSearchData", () => {
  it("derives the slug-based href from the content loader url", () => {
    const [item] = transformSearchData([makeRawPostWithTags(["js"])]);

    expect(item.href).toBe("/posts/example-post");
  });

  it("does not strip a url that merely resembles the content-folder prefix", () => {
    // Pins the escaped dot in the slug-derivation regex: `.` is a wildcard,
    // so an unescaped version would also match "/xvitepress/content/posts/"
    // and strip it down to "example-post" — the same href as a real post at
    // the actual content-folder path, a silent collision.
    const rawPost = makeRawPost(
      { tags: [] },
      "/xvitepress/content/posts/example-post",
    );

    const [item] = transformSearchData([rawPost]);

    expect(item.href).not.toBe("/posts/example-post");
  });

  it("joins array tags into the keyword string", () => {
    const [item] = transformSearchData([makeRawPostWithTags(["js", "css"])]);

    expect(item.kw).toBe("An example post. development js css");
  });

  it("drops a scalar string tag instead of exploding it into characters", () => {
    // A naive `...tags` spread of the string "javascript" would splice in
    // "j", "a", "v", ... as single-character keywords; normalizeTags guards
    // the container shape so none of that leaks into the index.
    const [item] = transformSearchData([makeRawPostWithTags("javascript")]);

    expect(item.kw).toBe("An example post. development");
  });

  it("drops the tag when frontmatter tags is a number", () => {
    const [item] = transformSearchData([makeRawPostWithTags(2025)]);

    expect(item.kw).toBe("An example post. development");
  });

  it("handles missing tags gracefully", () => {
    const [item] = transformSearchData([makeRawPostWithTags(undefined)]);

    expect(item.kw).toBe("An example post. development");
  });

  it("handles a bare null tags key gracefully", () => {
    // Frontmatter YAML with a bare `tags:` key (no value) parses to `null`,
    // distinct from the key being absent entirely.
    const [item] = transformSearchData([makeRawPostWithTags(null)]);

    expect(item.kw).toBe("An example post. development");
  });

  it("keeps only the string entries when a tags array mixes types", () => {
    const [item] = transformSearchData([makeRawPostWithTags(["js", 3, null])]);

    expect(item.kw).toBe("An example post. development js");
  });

  // A raw `as string` cast left `title` as whatever the frontmatter key held
  // — including undefined — and AppSearch's highlight() calls .toLowerCase()
  // on `item.title` once a query is typed, throwing on anything non-string.
  // These cases pin the coercion policy: missing/null becomes "", and a
  // non-string scalar is stringified rather than silently dropped.
  it("passes a normal string title through unchanged", () => {
    const [item] = transformSearchData([makeRawPostWithTags([])]);

    expect(item.title).toBe("Example Post");
  });

  it("coerces a missing title to an empty string instead of leaking undefined", () => {
    const [item] = transformSearchData([makeRawPost({ title: undefined })]);

    expect(item.title).toBe("");
  });

  it("coerces a bare null title to an empty string", () => {
    const [item] = transformSearchData([makeRawPost({ title: null })]);

    expect(item.title).toBe("");
  });

  it("coerces a non-string title rather than dropping it", () => {
    const [item] = transformSearchData([makeRawPost({ title: 2025 })]);

    expect(item.title).toBe("2025");
  });

  it("falls back to an empty string for a mapping title instead of '[object Object]'", () => {
    const [item] = transformSearchData([
      makeRawPost({ title: { en: "Example Post" } }),
    ]);

    expect(item.title).toBe("");
  });

  it("omits the topic segment from desc and kw when topic is missing, instead of rendering literal undefined", () => {
    const [item] = transformSearchData([
      makeRawPost({ topic: undefined, tags: [] }),
    ]);

    expect(item.desc).not.toContain("undefined");
    expect(item.desc).toBe("Jan 1, 2025");
    expect(item.kw).toBe("An example post.");
  });

  it("omits the topic segment when topic is a bare null key", () => {
    // Frontmatter YAML with a bare `topic:` key (no value) parses to `null`;
    // the `typeof === "string"` guard treats it the same as a missing key.
    const [item] = transformSearchData([
      makeRawPost({ topic: null, tags: [] }),
    ]);

    expect(item.desc).toBe("Jan 1, 2025");
    expect(item.kw).toBe("An example post.");
  });

  it("omits the topic segment when topic is an empty or blank string", () => {
    const [item] = transformSearchData([
      makeRawPost({ topic: "   ", tags: [] }),
    ]);

    expect(item.desc).toBe("Jan 1, 2025");
    expect(item.kw).toBe("An example post.");
  });

  it("drops a non-string topic instead of laundering it into desc/kw", () => {
    const [item] = transformSearchData([
      makeRawPost({ topic: 2025, tags: [] }),
    ]);

    expect(item.desc).toBe("Jan 1, 2025");
    expect(item.kw).toBe("An example post.");
  });

  it("trims whitespace around a valid topic in desc and kw", () => {
    const [item] = transformSearchData([
      makeRawPost({ topic: "  development  ", tags: [] }),
    ]);

    expect(item.desc).toBe("development · Jan 1, 2025");
    expect(item.kw).toBe("An example post. development");
  });

  it("does not leave a leading space in kw when description is missing but topic is present", () => {
    // Pins `.filter(Boolean)` on the kw join: without it, a missing
    // description leaves an empty leading segment that joins into a
    // leading space ahead of the topic instead of being dropped.
    const [item] = transformSearchData([
      makeRawPost({
        description: undefined,
        topic: "development",
        tags: ["js"],
      }),
    ]);

    expect(item.kw).toBe("development js");
  });
});

describe("transformSearchData headings", () => {
  it("indexes the h2 headings from the post source", () => {
    const rawPost = {
      ...makeRawPost(),
      src: "---\ntitle: x\n---\n\n## One\n\n```\n## skipped\n```\n\n## Two\n",
    } as ContentData;

    const [item] = transformSearchData([rawPost]);

    expect(item.headings).toBe("One Two");
  });

  it("falls back to an empty string when the source is unavailable", () => {
    const [item] = transformSearchData([makeRawPost()]);

    expect(item.headings).toBe("");
  });
});

describe("transformSearchData publish filtering", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("drops a draft post", () => {
    expect(transformSearchData([makeRawPost({ draft: true })])).toEqual([]);
  });

  it("drops a scheduled post on a production build", () => {
    vi.stubEnv("CONTEXT", "production");
    const scheduled = makeRawPost({ date: "2999-01-01T00:00:00.000Z" });

    expect(transformSearchData([scheduled])).toEqual([]);
  });

  it("keeps a scheduled post outside production", () => {
    vi.stubEnv("CONTEXT", "deploy-preview");
    const scheduled = makeRawPost({ date: "2999-01-01T00:00:00.000Z" });

    expect(transformSearchData([scheduled])).toHaveLength(1);
  });
});

describe("transformSearchData date handling", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sorts a post with an unparseable date last and warns instead of scrambling order", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const goodPost = makeRawPostWithTags([]);
    const badDatePost = {
      ...makeRawPostWithTags([]),
      url: "/.vitepress/content/posts/bad-date-post",
      frontmatter: { ...DEFAULT_FRONTMATTER, date: "not-a-date", tags: [] },
    } as ContentData;

    // Bad-date post is passed first to prove it is actively re-sorted last,
    // not merely left where it started.
    const sorted = transformSearchData([badDatePost, goodPost]);

    expect(sorted.map((item) => item.href)).toEqual([
      "/posts/example-post",
      "/posts/bad-date-post",
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("unparseable date"),
    );
  });

  it("does not render 'Invalid Date' into desc when the frontmatter date is unparseable", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const badDatePost = {
      ...makeRawPostWithTags([]),
      frontmatter: { ...DEFAULT_FRONTMATTER, date: "not-a-date", tags: [] },
    } as ContentData;

    const [item] = transformSearchData([badDatePost]);

    expect(item.desc).not.toContain("Invalid Date");
    expect(item.desc).toBe("development");
  });

  it("renders the formatted date into desc when the frontmatter date is valid", () => {
    const [item] = transformSearchData([makeRawPostWithTags([])]);

    expect(item.desc).toBe("development · Jan 1, 2025");
  });

  it("treats a null frontmatter date as unparseable rather than rendering the epoch", () => {
    // `new Date(null).getTime()` is 0, not NaN — a bare `date:` YAML key
    // (which parses to `null`) must not silently sort as the epoch and
    // format as "Jan 1, 1970".
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const nullDatePost = {
      ...makeRawPostWithTags([]),
      frontmatter: { ...DEFAULT_FRONTMATTER, date: null, tags: [] },
    } as ContentData;

    const [item] = transformSearchData([nullDatePost]);

    expect(item.desc).toBe("development");
    expect(item.desc).not.toContain("1970");
  });

  it("omits the separator instead of leaving a dangling ' · ' when topic is missing", () => {
    // Special-casing only the date side of the join would leave an orphan
    // leading " · " once topic is falsy; both sides must be optional.
    const untopicedPost = {
      ...makeRawPostWithTags([]),
      frontmatter: { ...DEFAULT_FRONTMATTER, topic: undefined, tags: [] },
    } as ContentData;

    const [item] = transformSearchData([untopicedPost]);

    expect(item.desc).toBe("Jan 1, 2025");
    expect(item.desc.startsWith(" · ")).toBe(false);
  });

  it("falls back to an empty desc, not a dangling separator, when both topic and date are missing", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const bareRawPost = {
      ...makeRawPostWithTags([]),
      frontmatter: {
        ...DEFAULT_FRONTMATTER,
        topic: undefined,
        date: "not-a-date",
        tags: [],
      },
    } as ContentData;

    const [item] = transformSearchData([bareRawPost]);

    expect(item.desc).toBe("");
  });
});
