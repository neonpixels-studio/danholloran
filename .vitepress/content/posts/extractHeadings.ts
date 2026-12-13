import MarkdownIt from "markdown-it";
import type { Token } from "markdown-it";

const HEADING_TAG = "h2";
const FRONTMATTER_BLOCK = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
// VitePress lets authors pin an anchor with a trailing `{#custom-id}`.
const CUSTOM_ID_SUFFIX = /\s*\{#[^}]*\}\s*$/;
const TEXT_TOKEN_TYPES = new Set(["text", "code_inline"]);

// Parsing with markdown-it (the parser VitePress renders with) means fenced
// code blocks, including ones nested in lists, never produce heading tokens,
// and inline markup is already split into tokens we can reduce to text.
const parser = new MarkdownIt();

function inlineText(inline: Token): string {
  return (inline.children ?? [])
    .filter((child) => TEXT_TOKEN_TYPES.has(child.type))
    .map((child) => child.content)
    .join("")
    .replace(CUSTOM_ID_SUFFIX, "")
    .trim();
}

function isHeadingContent(tokens: Token[], index: number): boolean {
  return (
    tokens[index].type === "heading_open" &&
    tokens[index].tag === HEADING_TAG &&
    tokens[index + 1]?.type === "inline"
  );
}

export function extractHeadings(source: string | undefined): string[] {
  if (!source) {
    return [];
  }
  const tokens = parser.parse(source.replace(FRONTMATTER_BLOCK, ""), {});
  return tokens
    .map((_token, index) =>
      isHeadingContent(tokens, index) ? inlineText(tokens[index + 1]) : "",
    )
    .filter(Boolean);
}
