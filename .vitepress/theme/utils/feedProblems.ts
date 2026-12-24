import { xml2js, type ElementCompact } from "xml-js";
import { SITE_URL } from "./constants";

const SITE_HOST = new URL(SITE_URL).host;

// Anything outside the XML 1.0 `Char` range makes feed readers reject the whole
// document, CDATA included, but xml-js lets it through.
const FORBIDDEN_XML_CHARACTER =
  /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const CHARACTER_REFERENCE = /&#(x?)([\da-fA-F]+);/g;

// Text inside these is not markup, so it is removed before the checks below.
const CDATA_AND_COMMENTS = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g;
// xml-js silently accepts HTML entities such as &nbsp; that XML does not define.
const UNDEFINED_ENTITY = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/;
// An unterminated comment or CDATA section after the root also goes unreported.
const CLOSING_ROOT_TAG = /<\/rss\s*>\s*$/;

function toList(node: ElementCompact | ElementCompact[] | undefined) {
  return node === undefined ? [] : [node].flat();
}

// The `feed` library wraps titles and descriptions in CDATA (split into several
// sections when the text contains "]]>") and leaves links and guids as text.
// A repeated element arrives as an array and reads as absent.
function nodeText(node: ElementCompact | undefined): string {
  const value = node?._cdata ?? node?._text ?? "";
  return [value].flat().join("").trim();
}

// xml-js does not throw on a truncated document. It leaves a parent reference
// on each unclosed element instead, which makes the result circular.
function hasUnclosedElement(document: ElementCompact): boolean {
  try {
    JSON.stringify(document);
    return false;
  } catch {
    return true;
  }
}

// A reference such as &#8; smuggles in a character XML forbids.
function hasForbiddenReference(markup: string): boolean {
  return [...markup.matchAll(CHARACTER_REFERENCE)].some(([, hex, digits]) => {
    const codePoint = Number.parseInt(digits, hex ? 16 : 10);
    return FORBIDDEN_XML_CHARACTER.test(String.fromCodePoint(codePoint));
  });
}

// Throws a readable reason when the contents are not well-formed XML.
function parseXml(contents: string): ElementCompact {
  if (FORBIDDEN_XML_CHARACTER.test(contents)) {
    throw new Error("forbidden character");
  }
  const document = xml2js(contents, { compact: true }) as ElementCompact;
  if (hasUnclosedElement(document)) {
    throw new Error("unclosed element");
  }
  const markup = contents.replace(CDATA_AND_COMMENTS, "");
  if (UNDEFINED_ENTITY.test(markup)) {
    throw new Error("undefined entity");
  }
  if (hasForbiddenReference(markup)) {
    throw new Error("forbidden character reference");
  }
  if (document.rss && !CLOSING_ROOT_TAG.test(markup)) {
    throw new Error("content is cut off after the root element");
  }
  return document;
}

function describeLinkProblem(link: string): string | null {
  if (!link) {
    return "has no link";
  }
  const url = URL.parse(link);
  if (url?.protocol === "https:" && url.host === SITE_HOST) {
    return null;
  }
  return `has a link that is not an absolute https URL on ${SITE_HOST}: "${link}"`;
}

function itemProblems(item: ElementCompact, index: number): string[] {
  const title = nodeText(item.title);
  const link = nodeText(item.link);
  const guid = nodeText(item.guid);
  const name = `item ${index + 1} ("${title || link || guid || "unnamed"}")`;
  const problems = [
    describeLinkProblem(link),
    guid ? null : "has no guid",
    title || nodeText(item.description)
      ? null
      : "has neither a title nor a description",
  ];
  return problems
    .filter((problem): problem is string => problem !== null)
    .map((problem) => `${name} ${problem}`);
}

function channelProblems(
  document: ElementCompact,
  minimumItems: number,
): string[] {
  // Keys starting with "_" are xml-js metadata, such as the XML declaration.
  const roots = Object.keys(document)
    .filter((key) => !key.startsWith("_"))
    .flatMap((key) => toList(document[key]).map((node) => ({ key, node })));
  const channels = toList(roots[0]?.node.channel);
  if (roots.length !== 1 || roots[0].key !== "rss" || channels.length !== 1) {
    return ["is not a single <rss> document with a single <channel>"];
  }
  const items = toList(channels[0].item);
  if (items.length < minimumItems) {
    return [`has ${items.length} items, expected at least ${minimumItems}`];
  }
  return items.flatMap(itemProblems);
}

// Returns a description of everything wrong with an RSS feed, or null. Only
// parse failures are caught, so a bug in the item checks still surfaces.
export function describeFeedProblem(
  contents: string,
  minimumItems: number,
): string | null {
  let document: ElementCompact;
  try {
    document = parseXml(contents);
  } catch (error) {
    const reason = (error as Error).message.replaceAll("\n", " ");
    return `is not well-formed XML: ${reason}`;
  }
  return channelProblems(document, minimumItems).join("; ") || null;
}
