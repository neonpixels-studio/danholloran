import { setTimeout as delay } from "node:timers/promises";
import { MAX_POSTS_PER_PLATFORM, PLATFORMS, RESULT } from "./config.mjs";
import { recordPosted } from "./ledger.mjs";
import { PAGE_STATUS, checkLivePage } from "./livePage.mjs";
import { selectUnposted } from "./posts.mjs";
import { StateSaveError } from "./stateBranch.mjs";
import { buildText } from "./text.mjs";

const MIN_DELAY_MS = 5_000;
const MAX_DELAY_MS = 10_000;

function pauseBetweenPosts() {
  return delay(MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS));
}

// Each page is fetched once per run, even when several platforms announce it.
function cachePageChecks(checkPage) {
  const checks = new Map();
  return (url) => {
    if (!checks.has(url)) {
      checks.set(url, checkPage(url));
    }
    return checks.get(url);
  };
}

// Returns what to announce, or null when the post has to wait for a later run.
async function prepareAnnouncement({ platform, post, checkPage, report }) {
  const warn = (detail) =>
    report.add({ platform, slug: post.slug, result: RESULT.WARNING, detail });

  const page = await checkPage(post.url);
  if (page.status === PAGE_STATUS.NOT_LIVE) {
    return null;
  }
  if (page.status === PAGE_STATUS.ERROR) {
    warn(`Live check failed (${page.reason}); retrying next run.`);
    return null;
  }
  const text = buildText(platform, post);
  if (!text) {
    warn("Title and description are missing or use a banned word.");
    return null;
  }
  return { post, text, openGraph: page.openGraph };
}

// The cap counts prepared announcements, not candidates, so posts that are not
// live yet cannot block the ones behind them.
async function prepareAnnouncements({ candidates, ...options }) {
  const announcements = [];
  for (const post of candidates) {
    if (announcements.length === MAX_POSTS_PER_PLATFORM) {
      break;
    }
    const announcement = await prepareAnnouncement({ ...options, post });
    announcements.push(...(announcement ? [announcement] : []));
  }
  return announcements;
}

function hasCredentials({ platform, names, environment, report }) {
  const missing = names.filter((name) => !environment[name]);
  if (missing.length === 0) {
    return true;
  }
  if (missing.length === names.length) {
    report.add({
      platform,
      result: RESULT.WARNING,
      detail: "Skipped: none of its secrets are set.",
    });
    return false;
  }
  report.add({
    platform,
    result: RESULT.FAILED,
    detail: `Missing secrets: ${missing.join(", ")}`,
  });
  return false;
}

function previewAnnouncements({ platform, announcements, report }) {
  announcements.forEach(({ post, text }) => {
    report.add({
      platform,
      slug: post.slug,
      result: RESULT.DRY_RUN,
      detail: post.url,
      text,
    });
  });
}

async function publishOne({ platform, announcement, publish, session }) {
  const { slug } = announcement.post;
  let url;
  try {
    url = await publish(announcement);
  } catch (error) {
    session.report.add({
      platform,
      slug,
      result: RESULT.FAILED,
      detail: error.message,
    });
    return;
  }
  session.report.add({ platform, slug, result: RESULT.POSTED, detail: url });
  session.ledger = recordPosted(session.ledger, platform, slug, {
    url,
    postedAt: new Date().toISOString(),
  });
  session.state.save(session.ledger, `Record ${slug} on ${platform}`);
}

async function publishAnnouncements({
  platform,
  announcements,
  publish,
  session,
  pause,
}) {
  for (const [index, announcement] of announcements.entries()) {
    if (index > 0) {
      await pause();
    }
    await publishOne({ platform, announcement, publish, session });
  }
}

async function announceOnPlatform({
  platform,
  client,
  posts,
  now,
  environment,
  dryRun,
  session,
  checkPage,
  pause,
}) {
  const { report } = session;
  if (
    !dryRun &&
    !hasCredentials({
      platform,
      names: client.credentials,
      environment,
      report,
    })
  ) {
    return;
  }
  const announcements = await prepareAnnouncements({
    candidates: selectUnposted({
      posts,
      ledger: session.ledger,
      platform,
      now,
    }),
    platform,
    checkPage,
    report,
  });
  if (dryRun) {
    previewAnnouncements({ platform, announcements, report });
    return;
  }
  if (announcements.length === 0) {
    return;
  }
  const publish = await client.connect({
    environment,
    state: session.state,
  });
  await publishAnnouncements({
    platform,
    announcements,
    publish,
    session,
    pause,
  });
}

// A platform's own failure is reported and the next platform still runs. Losing
// the ability to save state is different: carrying on would announce posts that
// the next run announces again, so that error stops everything.
async function announceOrReport({ platform, report, ...options }) {
  try {
    await announceOnPlatform({ platform, ...options });
  } catch (error) {
    if (error instanceof StateSaveError) {
      throw error;
    }
    report.add({ platform, result: RESULT.FAILED, detail: error.message });
  }
}

export async function runCrossPost({
  posts,
  state,
  clients,
  report,
  environment,
  dryRun,
  now = Date.now(),
  checkPage = checkLivePage,
  pause = pauseBetweenPosts,
}) {
  const session = { ledger: state.read(), state, report };
  if (!dryRun) {
    state.assertWritable();
  }
  const cachedCheckPage = cachePageChecks(checkPage);
  for (const platform of PLATFORMS) {
    await announceOrReport({
      platform,
      client: clients[platform],
      posts,
      now,
      environment,
      dryRun,
      session,
      report,
      checkPage: cachedCheckPage,
      pause,
    });
  }
}
