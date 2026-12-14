import { PLATFORM, PLATFORMS } from "./config.mjs";
import { isEligible } from "./posts.mjs";
import { resolvePublishTime } from "../../.vitepress/theme/utils/publishSchedule.ts";

// Posts published before this Pacific day count as announced everywhere.
const SEED_CUTOFF = resolvePublishTime("2026-12-10");

export const LOG_FILES = {
  [PLATFORM.BLUESKY]: "Bluesky Posts.md",
  [PLATFORM.X]: "Twitter Posts.md",
  [PLATFORM.LINKEDIN]: "LinkedIn Posts.md",
};

const LOG_COLUMN_COUNT = 4;
const TABLE_HEADER_ROWS = 2;
const UNESCAPED_PIPE_PATTERN = /(?<!\\)\|/;
const LOG_DATE_PATTERN = /^([A-Z][a-z]+) (\d{1,2})(?:st|nd|rd|th), (\d{4})$/;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function parseLogDate(text) {
  const match = LOG_DATE_PATTERN.exec(text);
  const month = MONTHS.indexOf(match?.[1]) + 1;
  const day =
    month &&
    `${match[3]}-${String(month).padStart(2, "0")}-${match[2].padStart(2, "0")}`;
  const time = resolvePublishTime(day);
  if (time === null) {
    throw new Error(`Unreadable date_posted "${text}"`);
  }
  return new Date(time).toISOString();
}

function parseLogRow(line) {
  const cells = line
    .trim()
    .split(UNESCAPED_PIPE_PATTERN)
    .slice(1, -1)
    .map((cell) => cell.trim());
  const [, slug, url, datePosted] = cells;
  if (cells.length !== LOG_COLUMN_COUNT || !slug) {
    throw new Error(`Unreadable log row: ${line}`);
  }
  const entry = {
    // A few rows hold a note such as "manually posted" instead of a link.
    url: URL.canParse(url) ? url : null,
    postedAt: parseLogDate(datePosted),
  };
  return [slug, entry];
}

export function parseLog(markdown) {
  const rows = markdown
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(TABLE_HEADER_ROWS);
  return Object.fromEntries(rows.map(parseLogRow));
}

// Logged posts keep their real link and date. Older posts missing from a log get
// an empty entry, so gaps in the history are never backfilled.
export function buildSeedLedger({ posts, logs, cutoff = SEED_CUTOFF }) {
  const skipped = posts
    .filter((post) => isEligible(post, cutoff - 1))
    .map((post) => [post.slug, { url: null, postedAt: null }]);
  const entries = PLATFORMS.map((platform) => [
    platform,
    { ...Object.fromEntries(skipped), ...logs[platform] },
  ]);
  return Object.fromEntries(entries);
}
