import { PLATFORM } from "./config.mjs";

const X_MAX_WEIGHT = 280;
const X_URL_WEIGHT = 23;
const X_WIDE_WEIGHT = 2;
// Code points X counts as 1; everything else counts as 2. From twitter-text's
// v3 config: https://docs.x.com/fundamentals/counting-characters
const X_NARROW_RANGES = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
];
const X_HASHTAGS = {
  development: ["#webdev"],
  ai: ["#ai", "#llm"],
  obsidian: ["#obsidian", "#pkm"],
  finance: ["#fintech"],
};
const X_LINK_MARKER = "🔗";

const BLUESKY_MAX_GRAPHEMES = 300;

const ELLIPSIS = "…";
const ZERO_WIDTH_SPACE = "\u200B";
const EM_DASH_PATTERN = /\s*—\s*/g;
const BANNED_WORD_PATTERN = /\b(?:blog(?:s|ging|ged|ger|gers)?|posts?)\b/i;
const EMOJI_PATTERN = /\p{Emoji_Presentation}|\p{Emoji}\uFE0F/u;
// X also links bare domains ("web.dev", and "CLAUDE.md" because .md is a TLD).
// Over-counting a non-domain such as "Node.js" only trims a little early.
const X_LINK_PATTERN =
  /https?:\/\/\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/gi;
// "@scope" and "$state" are CSS and Svelte syntax in these descriptions, but X
// would tag a stranger's account or link a stock symbol.
const X_MENTION_OR_CASHTAG_PATTERN = /([@$])(?=[A-Za-z_])/g;
// https://learn.microsoft.com/linkedin/marketing/community-management/shares/little-text-format
const LINKEDIN_RESERVED_PATTERN = /[\\|{}@[\]()<>#*_~]/g;

const graphemeSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

function splitGraphemes(text) {
  return [...graphemeSegmenter.segment(text)].map(({ segment }) => segment);
}

export function countGraphemes(text) {
  return splitGraphemes(text).length;
}

function codePointWeight(character) {
  const codePoint = character.codePointAt(0);
  const isNarrow = X_NARROW_RANGES.some(
    ([start, end]) => codePoint >= start && codePoint <= end,
  );
  return isNarrow ? 1 : X_WIDE_WEIGHT;
}

function graphemeWeight(grapheme) {
  if (EMOJI_PATTERN.test(grapheme)) {
    return X_WIDE_WEIGHT;
  }
  return [...grapheme].reduce(
    (total, character) => total + codePointWeight(character),
    0,
  );
}

export function xWeightedLength(text) {
  const normalized = text.normalize("NFC");
  const links = normalized.match(X_LINK_PATTERN) ?? [];
  return splitGraphemes(normalized.replace(X_LINK_PATTERN, "")).reduce(
    (total, grapheme) => total + graphemeWeight(grapheme),
    links.length * X_URL_WEIGHT,
  );
}

// Returns null when the text is missing or uses a banned word, so the caller
// can fall back to other copy.
export function cleanCopy(text) {
  if (typeof text !== "string") {
    return null;
  }
  const cleaned = text.replace(EM_DASH_PATTERN, ", ").trim();
  if (!cleaned || BANNED_WORD_PATTERN.test(cleaned)) {
    return null;
  }
  return cleaned;
}

// Drops whole words from the end until `fits` accepts the shortened text.
export function trimToFit(text, fits) {
  if (fits(text)) {
    return text;
  }
  const words = text.split(/\s+/);
  while (words.length > 1) {
    words.pop();
    const shortened = `${words.join(" ").replace(/[\s.,;:!?]+$/, "")}${ELLIPSIS}`;
    if (fits(shortened)) {
      return shortened;
    }
  }
  return null;
}

function neutralizeXTags(text) {
  return text.replace(X_MENTION_OR_CASHTAG_PATTERN, `$1${ZERO_WIDTH_SPACE}`);
}

function fitsX(text) {
  return xWeightedLength(text) <= X_MAX_WEIGHT;
}

function buildXText(post) {
  const copy = cleanCopy(post.description) ?? cleanCopy(post.title);
  if (!copy) {
    return null;
  }
  const lead = neutralizeXTags(copy);
  const hashtags = X_HASHTAGS[post.topic] ?? [];
  const compose = (leadText, tags) =>
    [leadText, X_LINK_MARKER, post.url, ...tags].join(" ");

  for (let count = hashtags.length; count > 0; count--) {
    const text = compose(lead, hashtags.slice(0, count));
    if (fitsX(text)) {
      return text;
    }
  }
  const trimmed = trimToFit(lead, (text) => fitsX(compose(text, [])));
  return trimmed && compose(trimmed, []);
}

function buildBlueskyText(post) {
  const copy = cleanCopy(post.description) ?? cleanCopy(post.title);
  if (!copy) {
    return null;
  }
  const compose = (lead) => `${lead}\n\n${post.url}`;
  const trimmed = trimToFit(
    copy,
    (lead) => countGraphemes(compose(lead)) <= BLUESKY_MAX_GRAPHEMES,
  );
  return trimmed && compose(trimmed);
}

function buildLinkedInText(post) {
  const copy = [cleanCopy(post.title), cleanCopy(post.description)].filter(
    Boolean,
  );
  if (copy.length === 0) {
    return null;
  }
  return [...copy, post.url].join("\n\n");
}

const TEXT_BUILDERS = {
  [PLATFORM.BLUESKY]: buildBlueskyText,
  [PLATFORM.X]: buildXText,
  [PLATFORM.LINKEDIN]: buildLinkedInText,
};

// Null means no usable copy: the title and description are both missing or
// both use a banned word.
export function buildText(platform, post) {
  return TEXT_BUILDERS[platform](post);
}

export function escapeLinkedInText(text) {
  return text.replace(LINKEDIN_RESERVED_PATTERN, "\\$&");
}

// Bluesky facets index UTF-8 bytes, not JavaScript string positions.
export function buildLinkFacet(text, url) {
  const start = text.lastIndexOf(url);
  if (start === -1) {
    throw new Error(`The text does not contain ${url}`);
  }
  const byteStart = Buffer.byteLength(text.slice(0, start));
  return {
    index: { byteStart, byteEnd: byteStart + Buffer.byteLength(url) },
    features: [{ $type: "app.bsky.richtext.facet#link", uri: url }],
  };
}
