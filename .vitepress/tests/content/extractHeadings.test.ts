import { describe, it, expect } from "vitest";
import { extractHeadings } from "../../content/posts/extractHeadings.ts";

describe("extractHeadings", () => {
  it("returns the h2 headings in document order", () => {
    const source = "Intro\n\n## First\n\ntext\n\n## Second\n";

    expect(extractHeadings(source)).toEqual(["First", "Second"]);
  });

  it("ignores lines starting with # inside backtick and tilde fences", () => {
    const source = [
      "## Real",
      "```bash",
      "## not a heading",
      "```",
      "~~~md",
      "## also not",
      "~~~",
    ].join("\n");

    expect(extractHeadings(source)).toEqual(["Real"]);
  });

  it("ignores a fence nested in a list item", () => {
    const source =
      "- step\n\n  ```sh\n  ## nested comment\n  ```\n\n## After\n";

    expect(extractHeadings(source)).toEqual(["After"]);
  });

  it("reduces links, inline code and emphasis to their text", () => {
    const source = "## The [`useFetch`](https://example.test) *composable*\n";

    expect(extractHeadings(source)).toEqual(["The useFetch composable"]);
  });

  it("drops a custom id suffix", () => {
    expect(extractHeadings("## Setup {#setup-steps}\n")).toEqual(["Setup"]);
  });

  it("does not treat frontmatter as a setext heading", () => {
    const source = "---\ntitle: Hello\ndate: 2025-01-01\n---\n\n## Body\n";

    expect(extractHeadings(source)).toEqual(["Body"]);
  });

  it("skips headings other than h2", () => {
    expect(extractHeadings("# Title\n\n### Deep\n")).toEqual([]);
  });

  it("returns an empty list for a missing source", () => {
    expect(extractHeadings(undefined)).toEqual([]);
  });
});
