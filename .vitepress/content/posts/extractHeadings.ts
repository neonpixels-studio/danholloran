import MarkdownIt from "markdown-it";
import type { Token } from "markdown-it";

const HEADING_TAG = "h2";
const FRONTMATTER_BLOCK = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
// VitePress lets authors pin an anchor with a trailing `{#custom-id}`.
const CUSTOM_ID_SUFFIX = /\s*\{#[^}]*\}\s*$/;
const TEXT_TOKEN_TYPES = new Set(["text", "code_inline"]);
const LINE_BREAK_TOKEN_TYPES = new Set(["softbreak", "hardbreak"]);

// Parsing with markdown-it (the parser VitePress renders with) means fenced
// code blocks, including ones nested in lists, never produce heading tokens,
// and inline markup is already split into tokens we can reduce to text.
const parser = new MarkdownIt({ html: true });

function tokenText(child: Token): string {
  if (LINE_BREAK_TOKEN_TYPES.has(child.type)) {
    return " ";
  }
  return TEXT_TOKEN_TYPES.has(child.type) ? child.content : "";
}

// Only a trailing plain-text token can carry a `{#id}` suffix; stripping it
// from the joined string would also eat the same shape inside inline code.
function withoutCustomId(children: Token[]): Token[] {
  const last = children[children.length - 1];
  if (last?.type !== "text") {
    return children;
  }
  return [
    ...children.slice(0, -1),
    { ...last, content: last.content.replace(CUSTOM_ID_SUFFIX, "") } as Token,
  ];
}

function inlineText(inline: Token): string {
  return withoutCustomId(inline.children ?? [])
    .map(tokenText)
    .join("")
    .replace(/\s+/g, " ")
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
