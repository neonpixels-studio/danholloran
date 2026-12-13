import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";

const FIXED_NAV_HEIGHT_PX = 60;
const TAILWIND_SPACING_PX = 4;

const POST_VIEW_PATH = resolve(
  process.cwd(),
  ".vitepress/theme/views/PostView.vue",
);

function readPostViewStyles(): string {
  const source = readFileSync(POST_VIEW_PATH, "utf8");
  const styleBlock = source.match(/<style>([\s\S]*?)<\/style>/);
  if (!styleBlock) {
    throw new Error("PostView.vue has no <style> block");
  }
  return styleBlock[1].replace(/\/\*[\s\S]*?\*\//g, "");
}

function ruleBodyFor(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Anchor to the previous rule's close so selector lists don't match a member.
  const rule = css.match(
    new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`),
  );
  if (!rule) {
    throw new Error(`No standalone rule for "${selector}"`);
  }
  return rule[1];
}

describe("post body styles", () => {
  const css = readPostViewStyles();

  it("restores bullets on unordered lists stripped by Tailwind preflight", () => {
    expect(ruleBodyFor(css, ".post-body ul")).toMatch(/\blist-disc\b/);
  });

  it("restores numbers on ordered lists stripped by Tailwind preflight", () => {
    expect(ruleBodyFor(css, ".post-body ol")).toMatch(/\blist-decimal\b/);
  });

  it("borders table cells so rows and columns are distinguishable", () => {
    const cellRule = ruleBodyFor(css, ".post-body th,\n.post-body td");
    expect(cellRule).toMatch(/\bborder-b\b/);
    expect(cellRule).toMatch(/\bpx-\d/);
  });

  it("lets wide tables scroll horizontally instead of overflowing the column", () => {
    expect(ruleBodyFor(css, ".post-body .table-scroll")).toMatch(
      /\boverflow-x-auto\b/,
    );
  });

  it("stretches narrow tables to fill the column with no gap on the right", () => {
    const tableRule = ruleBodyFor(css, ".post-body table");
    expect(tableRule).toMatch(/\bw-full\b/);
    expect(tableRule).not.toMatch(/\bblock\b/);
  });

  it("distinguishes table headers from body cells", () => {
    expect(ruleBodyFor(css, ".post-body th")).toMatch(/\bfont-semibold\b/);
  });

  it("keeps TOC-linked h2s clear of the fixed 60px nav", () => {
    const scrollMargin = ruleBodyFor(css, ".post-body h2").match(
      /\bscroll-mt-(\d+)\b/,
    );
    expect(scrollMargin).not.toBeNull();
    const scrollMarginPx = Number(scrollMargin?.[1]) * TAILWIND_SPACING_PX;
    expect(scrollMarginPx).toBeGreaterThan(FIXED_NAV_HEIGHT_PX);
  });

  it("keeps H3 permalink jumps clear of the fixed nav like H2", () => {
    const scrollMargin = ruleBodyFor(css, ".post-body h3").match(
      /\bscroll-mt-(\d+)\b/,
    );
    expect(scrollMargin).not.toBeNull();
    const scrollMarginPx = Number(scrollMargin?.[1]) * TAILWIND_SPACING_PX;
    expect(scrollMarginPx).toBeGreaterThan(FIXED_NAV_HEIGHT_PX);
  });

  it("hides the permalink marker until it is revealed", () => {
    expect(ruleBodyFor(css, ".post-body .header-anchor::after")).toMatch(
      /opacity:\s*0\b/,
    );
  });

  it("reveals the permalink marker when the heading is hovered", () => {
    const hoverRule = ruleBodyFor(
      css,
      ".post-body :is(h2, h3, h4, h5, h6):hover > .header-anchor::after,\n.post-body .header-anchor:focus-visible::after",
    );
    expect(hoverRule).toMatch(/opacity:\s*1\b/);
  });

  it("reveals the permalink marker on keyboard focus with a visible outline", () => {
    expect(css).toMatch(
      /\.post-body \.header-anchor:focus-visible::after\s*\{/,
    );
    expect(ruleBodyFor(css, ".post-body .header-anchor:focus-visible")).toMatch(
      /outline:\s*2px solid var\(--color-accent\)/,
    );
  });

  it("places the no-hover override after the base rule so it wins the cascade", () => {
    const baseRuleIndex = css.indexOf(".post-body .header-anchor::after {");
    const touchRuleIndex = css.indexOf("@media (hover: none)");
    expect(baseRuleIndex).toBeGreaterThan(-1);
    expect(touchRuleIndex).toBeGreaterThan(baseRuleIndex);
  });

  it("always shows the permalink marker where there is no hover", () => {
    expect(css).toMatch(
      /@media \(hover: none\)\s*\{\s*\.post-body \.header-anchor::after\s*\{[^}]*opacity:\s*1\b/,
    );
  });
});
