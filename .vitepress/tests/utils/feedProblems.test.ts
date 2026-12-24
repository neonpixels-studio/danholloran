import { describe, it, expect } from "vitest";
import { describeFeedProblem } from "../../theme/utils/feedProblems";

const POST_URL = "https://danholloran.me/posts/example";
const TITLE = "<title><![CDATA[Example]]></title>";
const LINK = `<link>${POST_URL}</link>`;
const GUID = `<guid isPermaLink="false">${POST_URL}</guid>`;

function feed(...items: string[]): string {
  const body = items.map((item) => `<item>${item}</item>`).join("");
  return `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>Site</title>${body}</channel></rss>`;
}

describe("describeFeedProblem", () => {
  it("accepts titled items and described items without a title", () => {
    const described = `<description><![CDATA[Words]]></description>${LINK}${GUID}`;
    expect(
      describeFeedProblem(feed(TITLE + LINK + GUID, described), 1),
    ).toBeNull();
  });

  it("accepts an empty feed only when no items are required", () => {
    expect(describeFeedProblem(feed(), 0)).toBeNull();
    expect(describeFeedProblem(feed(), 1)).toBe(
      "has 0 items, expected at least 1",
    );
  });

  it("accepts astral characters and legal character references", () => {
    const item = `<title>\u{1F600} &#x1F600; &#169; &amp;</title>${LINK}${GUID}`;
    expect(describeFeedProblem(feed(item), 1)).toBeNull();
  });

  it("accepts entities inside CDATA and comments after the root", () => {
    const item = `<title><![CDATA[A&nbsp;B]]></title>${LINK}${GUID}`;
    expect(describeFeedProblem(`${feed(item)}<!-- end -->\n`, 1)).toBeNull();
  });

  it.each([
    ["a bare ampersand", feed(`<title>A & B</title>${LINK}${GUID}`)],
    ["a mismatched tag", "<rss><channel></rss>"],
    ["a truncated document", "<rss><channel><item>"],
    ["a truncated closing tag", "<rss><channel></channel></rss"],
    ["a control character", feed(`<title><![CDATA[A\u0008]]></title>`)],
    ["text after the root", `${feed()}junk`],
    ["a noncharacter", feed(`<title><![CDATA[A\uFFFF]]></title>`)],
    ["a forbidden character reference", feed(`<title>A&#8;</title>`)],
    ["an out-of-range character reference", feed(`<title>&#x110000;</title>`)],
    ["an HTML entity", feed(`<title>A&nbsp;B</title>${LINK}${GUID}`)],
    ["an unterminated comment after the root", `${feed()}<!-- cut`],
    ["an unterminated CDATA section after the root", `${feed()}<![CDATA[cut`],
  ])("rejects %s as malformed", (_case, xml) => {
    expect(describeFeedProblem(xml, 0)).toMatch(/^is not well-formed XML: /);
  });

  it.each([
    ["an empty file", ""],
    ["an HTML page", "<html></html>"],
    ["a feed without a channel", "<rss></rss>"],
    ["two root elements", feed() + "<rss></rss>"],
    ["a foreign root before the feed", "<html></html><rss><channel/></rss>"],
    ["two channels", "<rss><channel></channel><channel></channel></rss>"],
  ])("rejects %s", (_case, xml) => {
    expect(describeFeedProblem(xml, 0)).toBe(
      "is not a single <rss> document with a single <channel>",
    );
  });

  it.each([
    "/posts/example",
    "//danholloran.me/posts/example",
    "http://danholloran.me/posts/example",
    "https://example.com/posts/example",
    "https://danholloran.me.example.com/posts/example",
  ])("rejects the link %s", (link) => {
    const xml = feed(`${TITLE}<link>${link}</link>${GUID}`);
    expect(describeFeedProblem(xml, 1)).toBe(
      `item 1 ("Example") has a link that is not an absolute https URL on danholloran.me: "${link}"`,
    );
  });

  it.each([
    ["a link", TITLE + GUID, 'item 1 ("Example") has no link'],
    ["a guid", TITLE + LINK, 'item 1 ("Example") has no guid'],
    [
      "a title and a description",
      LINK + GUID,
      `item 1 ("${POST_URL}") has neither a title nor a description`,
    ],
  ])("rejects an item missing %s", (_case, item, problem) => {
    expect(describeFeedProblem(feed(item), 1)).toBe(problem);
  });

  it("joins a title split across CDATA sections", () => {
    const title = "<title><![CDATA[A]]><![CDATA[B]]></title>";
    expect(describeFeedProblem(feed(title + LINK), 1)).toBe(
      'item 1 ("AB") has no guid',
    );
  });

  it("treats a repeated link as absent", () => {
    expect(describeFeedProblem(feed(TITLE + LINK + LINK + GUID), 1)).toBe(
      'item 1 ("Example") has no link',
    );
  });

  it("names every bad item by its position", () => {
    const xml = feed(TITLE + LINK + GUID, TITLE + LINK, "");
    expect(describeFeedProblem(xml, 1)).toBe(
      [
        'item 2 ("Example") has no guid',
        'item 3 ("unnamed") has no link',
        'item 3 ("unnamed") has no guid',
        'item 3 ("unnamed") has neither a title nor a description',
      ].join("; "),
    );
  });
});
