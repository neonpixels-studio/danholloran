import { describe, it, expect } from "vitest";
import {
  extractInternalLinks,
  normalizeRoutePath,
} from "../../theme/utils/internalLinks";
import { loadPublishedPosts } from "../../theme/utils/loadPublishedPosts";

const EXPLAINER_SLUG =
  "priced-in-how-fed-funds-futures-turn-a-price-into-rate-hike-odds";
const CALCULATION_SLUG =
  "fed-funds-futures-how-a-futures-price-becomes-a-rate-hike-probability";

// The two posts share a subject, so they stay connected to keep their search
// intents distinct. The internal-links test only checks that links resolve.
describe("fed funds futures posts", () => {
  const posts = loadPublishedPosts();

  function linkedPaths(slug: string): string[] {
    const post = posts.find((candidate) => candidate.slug === slug);
    const links = extractInternalLinks(post?.body ?? "");
    return links.map((link) => normalizeRoutePath(link.href));
  }

  it.each([
    [EXPLAINER_SLUG, CALCULATION_SLUG],
    [CALCULATION_SLUG, EXPLAINER_SLUG],
  ])("%s links to %s", (from, to) => {
    expect(linkedPaths(from)).toContain(`/posts/${to}`);
  });
});
