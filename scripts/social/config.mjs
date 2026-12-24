export const SITE_URL = "https://danholloran.me";
export const POSTS_DIRECTORY = ".vitepress/content/posts";
export const LEDGER_FILE = "posted.json";
// The X refresh token, encrypted, next to the ledger on the state branch.
export const X_TOKEN_FILE = "x-token.json";
export const STATE_BRANCH = "social-state";
export const REQUEST_TIMEOUT_MS = 30_000;
// A post still unannounced this long after publishing fails the run, which
// files the social-post-failure issue.
export const UNANNOUNCED_LIMIT_DAYS = 3;
export const UNANNOUNCED_LIMIT_MS =
  UNANNOUNCED_LIMIT_DAYS * 24 * 60 * 60 * 1000;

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

export const RESULT = {
  POSTED: "posted",
  DRY_RUN: "dry run",
  WARNING: "warning",
  FAILED: "failed",
};
