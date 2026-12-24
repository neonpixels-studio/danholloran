import { PLATFORMS, RESULT } from "./config.mjs";
import { recordPosted } from "./ledger.mjs";
import { PAGE_STATUS, checkLivePage } from "./livePage.mjs";
import { SKIP_REASON, noteSkip, reportOverdue } from "./overdue.mjs";
import { isUnposted, selectUnposted } from "./posts.mjs";
import { StateSaveError } from "./stateBranch.mjs";
import { buildText } from "./text.mjs";

const ALL_PLATFORMS = "all";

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

// Returns the page's Open Graph tags, or null when the post has to wait for a
// later run.
async function readLivePage({ post, platforms, checkPage, session }) {
  const page = await checkPage(post.url);
  if (page.status === PAGE_STATUS.NOT_LIVE) {
    noteSkip(session, platforms, post, SKIP_REASON.NOT_FOUND);
  }
  if (page.status === PAGE_STATUS.ERROR) {
    noteSkip(session, platforms, post, SKIP_REASON.liveCheck(page.reason));
    session.report.add({
      platform: ALL_PLATFORMS,
      slug: post.slug,
      result: RESULT.WARNING,
      detail: `Live check failed (${page.reason}); retrying next run.`,
    });
  }
  return page.status === PAGE_STATUS.LIVE ? page.openGraph : null;
}

async function publishAnnouncement({ platform, announcement, session }) {
  const { slug } = announcement.post;
  const publish = await session.clients[platform].connect({
    environment: session.environment,
    state: session.state,
  });
  const url = await publish(announcement);
  session.report.add({ platform, slug, result: RESULT.POSTED, detail: url });
  session.ledger = recordPosted(session.ledger, platform, slug, {
    url,
    postedAt: new Date().toISOString(),
  });
  session.state.save(session.ledger, `Record ${slug} on ${platform}`);
}

// Returns whether the post was announced, or would be in a dry run.
async function announceOnPlatform({ platform, post, openGraph, session }) {
  const { report } = session;
  const text = buildText(platform, post);
  if (!text) {
    noteSkip(session, [platform], post, SKIP_REASON.NO_TEXT);
    report.add({
      platform,
      slug: post.slug,
      result: RESULT.WARNING,
      detail: "Title and description are missing or use a banned word.",
    });
    return false;
  }
  if (session.dryRun) {
    report.add({
      platform,
      slug: post.slug,
      result: RESULT.DRY_RUN,
      detail: post.url,
      text,
    });
    return true;
  }
  await publishAnnouncement({
    platform,
    announcement: { post, text, openGraph },
    session,
  });
  return true;
}

// A platform that fails is left out for the rest of the run, and the others
// carry on. Losing the ability to save state is different: carrying on would
// announce posts that the next run announces again, so that error stops
// everything.
async function announceOrReport({ platform, post, openGraph, session }) {
  try {
    return await announceOnPlatform({ platform, post, openGraph, session });
  } catch (error) {
    if (error instanceof StateSaveError) {
      throw error;
    }
    session.report.add({
      platform,
      slug: post.slug,
      result: RESULT.FAILED,
      detail: error.message,
    });
    session.platforms = session.platforms.filter((name) => name !== platform);
    return false;
  }
}

// Returns whether any platform announced the post.
async function announcePost({ post, checkPage, session }) {
  const { ledger } = session;
  const platforms = session.platforms.filter((platform) =>
    isUnposted({ post, ledger, platform }),
  );
  if (platforms.length === 0) {
    return false;
  }
  const openGraph = await readLivePage({
    post,
    platforms,
    checkPage,
    session,
  });
  if (!openGraph) {
    return false;
  }
  let announced = false;
  for (const platform of platforms) {
    const succeeded = await announceOrReport({
      platform,
      post,
      openGraph,
      session,
    });
    announced ||= succeeded;
  }
  return announced;
}

function selectPlatforms({ clients, environment, dryRun, report }) {
  if (dryRun) {
    return PLATFORMS;
  }
  return PLATFORMS.filter((platform) =>
    hasCredentials({
      platform,
      names: clients[platform].credentials,
      environment,
      report,
    }),
  );
}

async function announceNextPost({ posts, checkPage, session }) {
  for (const post of posts) {
    if (await announcePost({ post, checkPage, session })) {
      return;
    }
  }
}

// Each run announces one post, on every platform that still needs it, so no feed
// gets several in a row. A post that nothing could announce is passed over, so
// one broken platform cannot hold up the others.
export async function runCrossPost({
  posts,
  state,
  clients,
  report,
  environment,
  dryRun,
  now = Date.now(),
  checkPage = checkLivePage,
}) {
  const ledger = state.read();
  if (!dryRun) {
    state.assertWritable();
  }
  const platforms = selectPlatforms({ clients, environment, dryRun, report });
  const session = {
    ledger,
    platforms,
    state,
    clients,
    report,
    environment,
    dryRun,
    skipReasons: new Map(),
  };
  const unposted = selectUnposted({ posts, ledger, platforms, now });
  await announceNextPost({ posts: unposted, checkPage, session });
  // A dry run cannot tell which platforms are turned on.
  if (!dryRun) {
    reportOverdue({ posts: unposted, platforms, session, now });
  }
}
