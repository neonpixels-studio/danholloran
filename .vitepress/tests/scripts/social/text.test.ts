import { describe, expect, it } from "vitest";
import {
  buildLinkFacet,
  buildText,
  cleanCopy,
  countGraphemes,
  escapeLinkedInText,
  trimToFit,
  xWeightedLength,
} from "../../../../scripts/social/text.mjs";
import { makePost } from "./fixtures";

const LONG_COPY = "word ".repeat(80).trim();

describe("xWeightedLength", () => {
  it.each([
    ["plain ASCII", "hello", 5],
    ["curly quotes", "it’s", 4],
    ["an ellipsis", "…", 2],
    ["CJK characters", "日本", 4],
    ["an emoji", "🔗", 2],
    ["a joined emoji sequence", "👩‍💻", 2],
    ["a short url", "https://a.co", 23],
    ["a long url", `https://danholloran.me/posts/${"a".repeat(90)}`, 23],
    ["a bare domain", "see web.dev", 27],
    ["a decimal amount", "$13.4", 5],
  ])("weighs %s", (_label, text, expected) => {
    expect(xWeightedLength(text)).toBe(expected);
  });
});

describe("cleanCopy", () => {
  it("replaces em dashes", () => {
    expect(cleanCopy("Fast — and small—really")).toBe(
      "Fast, and small, really",
    );
  });

  it.each(["My blog", "This post", "Two Posts", "On blogging", "", undefined])(
    "rejects %j",
    (text) => {
      expect(cleanCopy(text)).toBeNull();
    },
  );

  it("keeps words that only contain a banned word", () => {
    expect(cleanCopy("Postgres and postpone")).toBe("Postgres and postpone");
  });
});

describe("trimToFit", () => {
  const within = (limit: number) => (text: string) => text.length <= limit;

  it("leaves text that fits alone", () => {
    expect(trimToFit("one two", within(7))).toBe("one two");
  });

  it("cuts at a word boundary without dangling punctuation", () => {
    expect(trimToFit("one, two, three", within(9))).toBe("one, two…");
  });

  it("returns null when not even one word fits", () => {
    expect(trimToFit("extraordinary", within(3))).toBeNull();
  });
});

describe("X text", () => {
  it("joins the description, link and topic hashtags", () => {
    expect(buildText("x", makePost("a", { topic: "ai" }))).toBe(
      "About a. 🔗 https://danholloran.me/posts/a #ai #llm",
    );
  });

  it("adds no hashtags for a topic without a mapping", () => {
    expect(buildText("x", makePost("a", { topic: "travel" }))).toBe(
      "About a. 🔗 https://danholloran.me/posts/a",
    );
  });

  it("drops hashtags one at a time before trimming the description", () => {
    // 247 + " 🔗 " (4) + link (23) = 274, which leaves room for " #ai" only.
    const description = "a".repeat(247);
    const text = buildText("x", makePost("a", { topic: "ai", description }));
    expect(text).toBe(`${description} 🔗 https://danholloran.me/posts/a #ai`);
  });

  it("trims a long description to the weighted limit and keeps the link", () => {
    const text = buildText("x", makePost("a", { description: LONG_COPY }));
    expect(xWeightedLength(text)).toBeLessThanOrEqual(280);
    expect(xWeightedLength(text)).toBeGreaterThan(270);
    expect(text).toMatch(/word… 🔗 https:\/\/danholloran\.me\/posts\/a$/);
  });

  it("stops @ and $ syntax from becoming mentions or cashtags", () => {
    const description = "CSS @scope and $state for $5";
    expect(buildText("x", makePost("a", { description }))).toContain(
      "CSS @​scope and $​state for $5",
    );
  });

  it("falls back to the title when the description uses a banned word", () => {
    const post = makePost("a", { description: "A post about CSS" });
    expect(buildText("x", post)).toMatch(/^Title of a 🔗/);
  });
});

describe("Bluesky text", () => {
  it("puts the link on its own line", () => {
    expect(buildText("bluesky", makePost("a"))).toBe(
      "About a.\n\nhttps://danholloran.me/posts/a",
    );
  });

  it("stays within 300 graphemes", () => {
    const post = makePost("a", { description: LONG_COPY });
    const text = buildText("bluesky", post);
    expect(countGraphemes(text)).toBeLessThanOrEqual(300);
    expect(countGraphemes(text)).toBeGreaterThan(290);
    expect(text.endsWith(post.url)).toBe(true);
  });
});

describe("LinkedIn text", () => {
  it("separates title, description and link with blank lines", () => {
    expect(buildText("linkedin", makePost("a"))).toBe(
      "Title of a\n\nAbout a.\n\nhttps://danholloran.me/posts/a",
    );
  });

  it("escapes the characters LinkedIn reserves", () => {
    expect(escapeLinkedInText("if() @scope a_b #1 \\")).toBe(
      "if\\(\\) \\@scope a\\_b \\#1 \\\\",
    );
  });
});

it.each(["bluesky", "x", "linkedin"])(
  "%s has no text when every field uses a banned word",
  (platform) => {
    const post = makePost("a", { title: "My blog", description: "A post" });
    expect(buildText(platform, post)).toBeNull();
  },
);

describe("buildLinkFacet", () => {
  it("indexes the link by UTF-8 bytes", () => {
    const url = "https://danholloran.me/posts/a";
    const text = `It’s 🔗\n\n${url}`;
    const { index, features } = buildLinkFacet(text, url);
    const linked = Buffer.from(text).subarray(index.byteStart, index.byteEnd);
    expect(linked.toString()).toBe(url);
    expect(index.byteStart).toBeGreaterThan(text.indexOf(url));
    expect(features[0].uri).toBe(url);
  });
});
