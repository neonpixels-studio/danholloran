import { describe, expect, it } from "vitest";
import {
  isEligible,
  selectUnposted,
} from "../../../../scripts/social/posts.mjs";
import { NOW, emptyLedger, makePost } from "./fixtures";

const slugs = (posts: { slug: string }[]) => posts.map(({ slug }) => slug);

describe("isEligible", () => {
  it("accepts a non-draft post whose date has passed", () => {
    expect(isEligible(makePost("a"), NOW)).toBe(true);
  });

  it.each([
    ["a draft", { draft: "true" }],
    ["a missing draft flag", { draft: "" }],
    ["a future date", { date: "2026-12-13T09:00:00.000-08:00" }],
    ["an unparseable date", { date: "soon" }],
  ])("rejects %s", (_label, overrides) => {
    expect(isEligible(makePost("a", overrides), NOW)).toBe(false);
  });

  it("treats a date-only value as midnight Pacific", () => {
    const post = makePost("a", { date: "2026-12-12" });
    expect(isEligible(post, Date.parse("2026-12-12T07:59:59Z"))).toBe(false);
    expect(isEligible(post, Date.parse("2026-12-12T08:00:00Z"))).toBe(true);
  });
});

describe("selectUnposted", () => {
  it("returns the oldest post first", () => {
    const posts = [
      makePost("newer", { date: "2026-12-12T02:00:00.000-08:00" }),
      makePost("older", { date: "2026-12-10T02:00:00.000-08:00" }),
    ];
    const selected = selectUnposted({
      posts,
      ledger: emptyLedger(),
      platforms: ["x"],
      now: NOW,
    });
    expect(slugs(selected)).toEqual(["older", "newer"]);
  });

  it("skips a post only on the platform that already announced it", () => {
    const ledger = {
      ...emptyLedger(),
      x: { a: { url: null, postedAt: null } },
    };
    const options = { posts: [makePost("a")], ledger, now: NOW };
    expect(selectUnposted({ ...options, platforms: ["x"] })).toEqual([]);
    expect(
      slugs(selectUnposted({ ...options, platforms: ["bluesky"] })),
    ).toEqual(["a"]);
  });

  it("keeps a post until every given platform has announced it", () => {
    const entry = { url: null, postedAt: null };
    const ledger = { ...emptyLedger(), x: { a: entry } };
    const options = {
      posts: [makePost("a")],
      platforms: ["x", "bluesky"],
      now: NOW,
    };
    expect(slugs(selectUnposted({ ...options, ledger }))).toEqual(["a"]);
    const finished = { ...ledger, bluesky: { a: entry } };
    expect(selectUnposted({ ...options, ledger: finished })).toEqual([]);
  });

  it("limits LinkedIn to development and ai", () => {
    const topics = ["development", "ai", "finance", "obsidian", "travel"];
    const options = {
      posts: topics.map((topic) => makePost(topic, { topic })),
      ledger: emptyLedger(),
      now: NOW,
    };
    expect(
      slugs(selectUnposted({ ...options, platforms: ["linkedin"] })).sort(),
    ).toEqual(["ai", "development"]);
    expect(selectUnposted({ ...options, platforms: ["x"] })).toHaveLength(5);
    expect(selectUnposted({ ...options, platforms: ["bluesky"] })).toHaveLength(
      5,
    );
  });
});
