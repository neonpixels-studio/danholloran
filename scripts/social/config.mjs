export const SITE_URL = "https://danholloran.me";
export const POSTS_DIRECTORY = ".vitepress/content/posts";
export const LEDGER_FILE = "posted.json";
// The X refresh token, encrypted, next to the ledger on the state branch.
export const X_TOKEN_FILE = "x-token.json";
export const STATE_BRANCH = "social-state";
export const REQUEST_TIMEOUT_MS = 30_000;

export const PLATFORM = {
  BLUESKY: "bluesky",
  X: "x",
  LINKEDIN: "linkedin",
};

export const PLATFORMS = Object.values(PLATFORM);

// Platforms not listed here announce every topic.
export const PLATFORM_TOPICS = {
  [PLATFORM.LINKEDIN]: ["development", "ai"],
};

// A wrong or missing ledger entry can announce at most this many per platform.
export const MAX_POSTS_PER_PLATFORM = 5;

export const RESULT = {
  POSTED: "posted",
  DRY_RUN: "dry run",
  WARNING: "warning",
  FAILED: "failed",
};
