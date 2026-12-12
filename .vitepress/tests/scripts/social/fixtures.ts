import { parsePost } from "../../../../scripts/social/posts.mjs";

type Frontmatter = {
  title?: string;
  description?: string;
  topic?: string;
  draft?: string;
  date?: string;
};

export const NOW = Date.parse("2026-12-12T17:00:00Z");

export function makePost(slug: string, overrides: Frontmatter = {}) {
  const frontmatter = {
    title: `Title of ${slug}`,
    description: `About ${slug}.`,
    topic: "development",
    draft: "false",
    date: "2026-12-11T09:00:00.000-08:00",
    ...overrides,
  };
  const lines = [
    `title: ${JSON.stringify(frontmatter.title)}`,
    `description: ${JSON.stringify(frontmatter.description)}`,
    `topic: ${frontmatter.topic}`,
    `draft: ${frontmatter.draft}`,
    `date: ${JSON.stringify(frontmatter.date)}`,
  ];
  return parsePost(slug, `---\n${lines.join("\n")}\n---\n\nBody`);
}

export function emptyLedger() {
  return { bluesky: {}, x: {}, linkedin: {} };
}

export function jsonResponse(
  body: unknown,
  { status = 200, headers = {} }: ResponseInit = {},
) {
  return new Response(JSON.stringify(body), { status, headers });
}
