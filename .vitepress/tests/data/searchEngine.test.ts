import { describe, it, expect, vi } from "vitest";
import type { PostSearchItem, SearchItem } from "@typedefs";

const mocks = vi.hoisted(() => ({
  posts: [] as PostSearchItem[],
}));

vi.mock("@content/posts/search.data.ts", () => ({
  get data() {
    return mocks.posts;
  },
}));

vi.mock("@data/staticSearch.data.ts", () => ({ data: [] as SearchItem[] }));

import {
  createSearchEngine,
  HEADINGS_BOOST,
  KEYWORD_BOOST,
  TITLE_BOOST,
} from "../../data/searchEngine.ts";

function makePost(overrides: Partial<PostSearchItem>): PostSearchItem {
  return {
    type: "post",
    title: "Untitled",
    desc: "",
    href: "/posts/untitled",
    kw: "",
    headings: "",
    ...overrides,
  };
}

describe("createSearchEngine headings field", () => {
  it("boosts headings below the keyword boost", () => {
    expect(HEADINGS_BOOST).toBeLessThan(KEYWORD_BOOST);
    expect(HEADINGS_BOOST).toBeLessThan(TITLE_BOOST);
  });

  it("finds a post by a term that only appears in a section heading", () => {
    mocks.posts = [
      makePost({ title: "Alpha", href: "/posts/alpha" }),
      makePost({
        title: "Beta",
        href: "/posts/beta",
        headings: "Gotchas with hydration",
      }),
    ];

    const results = createSearchEngine().search("hydration");

    expect(results.map((result) => result.href)).toEqual(["/posts/beta"]);
  });

  it("ranks a title match above a heading-only match", () => {
    mocks.posts = [
      makePost({
        title: "Notes",
        href: "/posts/heading-only",
        headings: "Caching strategies",
      }),
      makePost({ title: "Caching strategies", href: "/posts/title-match" }),
    ];

    const results = createSearchEngine().search("caching");

    expect(results.map((result) => result.href)).toEqual([
      "/posts/title-match",
      "/posts/heading-only",
    ]);
  });

  it("ranks a keyword match above a heading-only match", () => {
    mocks.posts = [
      makePost({
        title: "One",
        href: "/posts/heading-only",
        headings: "Caching",
      }),
      makePost({ title: "Two", href: "/posts/keyword", kw: "caching" }),
    ];

    const results = createSearchEngine().search("caching");

    expect(results[0].href).toBe("/posts/keyword");
  });
});
