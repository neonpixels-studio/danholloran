import {
  RESULT,
  UNANNOUNCED_LIMIT_DAYS,
  UNANNOUNCED_LIMIT_MS,
} from "./config.mjs";
import { isUnposted } from "./posts.mjs";

export const SKIP_REASON = {
  NOT_FOUND: "the page returns 404",
  NO_TEXT: "title and description are missing or use a banned word",
  PLATFORM_FAILED: "the platform failed earlier in this run",
  QUEUED: "it is still waiting behind older posts",
  liveCheck: (reason) => `the live check failed (${reason})`,
};

const skipKey = (platform, slug) => `${platform}/${slug}`;

export function noteSkip(session, platforms, post, reason) {
  platforms.forEach((platform) => {
    session.skipReasons.set(skipKey(platform, post.slug), reason);
  });
}

function explainSkip(session, platform, slug) {
  const noted = session.skipReasons.get(skipKey(platform, slug));
  if (noted) {
    return noted;
  }
  return session.platforms.includes(platform)
    ? SKIP_REASON.QUEUED
    : SKIP_REASON.PLATFORM_FAILED;
}

function hasFailure(report, platform, slug) {
  return report.rows.some(
    (row) =>
      row.result === RESULT.FAILED &&
      row.platform === platform &&
      row.slug === slug,
  );
}

function reportOverduePost({ post, platforms, session }) {
  const { ledger, report } = session;
  const { slug } = post;
  platforms
    .filter((platform) => isUnposted({ post, ledger, platform }))
    .filter((platform) => !hasFailure(report, platform, slug))
    .forEach((platform) => {
      report.add({
        platform,
        slug,
        result: RESULT.FAILED,
        detail: `Not announced more than ${UNANNOUNCED_LIMIT_DAYS} days after publishing: ${explainSkip(session, platform, slug)}.`,
      });
    });
}

// Fails the run for every post that has gone unannounced too long on a platform
// that is turned on, so it cannot go unnoticed.
export function reportOverdue({ posts, platforms, session, now }) {
  posts
    .filter((post) => now - post.publishTime > UNANNOUNCED_LIMIT_MS)
    .forEach((post) => reportOverduePost({ post, platforms, session }));
}
