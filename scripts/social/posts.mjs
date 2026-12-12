import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "../../.vitepress/theme/utils/frontmatter.ts";
import { resolvePublishTime } from "../../.vitepress/theme/utils/publishSchedule.ts";
import { PLATFORM_TOPICS, POSTS_DIRECTORY, SITE_URL } from "./config.mjs";

const MARKDOWN_EXTENSION = ".md";

function buildPostUrl(slug) {
  return `${SITE_URL}/posts/${slug}`;
}

export function parsePost(slug, markdown) {
  const { data } = parseFrontmatter(markdown);
  return {
    slug,
    url: buildPostUrl(slug),
    title: data.title,
    description: data.description,
    topic: data.topic,
    draft: data.draft,
    publishTime: resolvePublishTime(data.date),
  };
}

export function loadPosts(postsDirectory = POSTS_DIRECTORY) {
  return readdirSync(postsDirectory)
    .filter((file) => file.endsWith(MARKDOWN_EXTENSION))
    .map((file) =>
      parsePost(
        file.slice(0, -MARKDOWN_EXTENSION.length),
        readFileSync(join(postsDirectory, file), "utf8"),
      ),
    );
}

export function isEligible(post, now) {
  return (
    post.draft === false && post.publishTime !== null && post.publishTime <= now
  );
}

function acceptsTopic(platform, topic) {
  const topics = PLATFORM_TOPICS[platform];
  return !topics || topics.includes(topic);
}

// Eligible posts this platform has not announced yet, oldest first.
export function selectUnposted({ posts, ledger, platform, now }) {
  return posts
    .filter((post) => isEligible(post, now))
    .filter((post) => acceptsTopic(platform, post.topic))
    .filter((post) => !Object.hasOwn(ledger[platform], post.slug))
    .sort(
      (left, right) =>
        left.publishTime - right.publishTime ||
        left.slug.localeCompare(right.slug),
    );
}
