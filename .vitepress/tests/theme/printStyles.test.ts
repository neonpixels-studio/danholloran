import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";

const STYLE_PATH = resolve(process.cwd(), ".vitepress/theme/style.css");
const NEWSLETTER_PATH = resolve(
  process.cwd(),
  ".vitepress/theme/components/NewsletterTerminal.vue",
);

function readPrintBlock(): string {
  const css = readFileSync(STYLE_PATH, "utf8");
  const start = css.indexOf("@media print");
  if (start === -1) {
    throw new Error("style.css has no @media print block");
  }
  const end = css.indexOf("\n}", start);
  if (end === -1) {
    throw new Error("style.css has an unclosed @media print block");
  }
  return css.slice(start, end);
}

function readTokens(blockPattern: RegExp): Record<string, string> {
  const css = readFileSync(STYLE_PATH, "utf8");
  const block = css.match(blockPattern);
  if (!block) {
    throw new Error(`style.css has no block matching ${blockPattern}`);
  }
  return Object.fromEntries(
    [...block[1].matchAll(/(--color-[\w-]+):\s*([^;]+);/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}

function ruleBodyFor(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rule = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  if (!rule) {
    throw new Error(`No rule for "${selector}"`);
  }
  return rule[1];
}

function readRules(css: string): { selectors: string[]; body: string }[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({
    selectors: rule[1].split(",").map((entry) => entry.trim()),
    body: rule[2],
  }));
}

describe("print styles", () => {
  const printCss = readPrintBlock();
  const printRules = readRules(printCss);

  it("resets every dark color token to its light value under html.dark", () => {
    const resetBody = ruleBodyFor(printCss, "html,\n  html.dark");
    const lightTokens = readTokens(/@theme\s*\{([^}]*)\}/);
    const darkTokens = readTokens(
      /\/\* Dark mode token overrides \*\/\s*html\.dark\s*\{([^}]*)\}/,
    );
    expect(Object.keys(darkTokens).length).toBeGreaterThan(0);
    for (const token of Object.keys(darkTokens)) {
      expect(resetBody).toContain(`${token}: ${lightTokens[token]};`);
    }
    expect(resetBody).toMatch(/color-scheme:\s*light/);
  });

  it("disables color transitions so print never captures a mid-fade color", () => {
    const body = ruleBodyFor(printCss, "*,\n  *::before,\n  *::after");
    expect(body).toMatch(/transition:\s*none\s*!important/);
  });

  it("replaces the dark checker pattern with the light one", () => {
    const body = ruleBodyFor(printCss, "html.dark .checker-bg");
    expect(body).toContain("#e8e6e1");
    expect(body).toContain("#dddbd6");
    expect(body).not.toContain("#1c1c1f");
    expect(body).not.toContain("#232326");
  });

  it("drops the dark-only topography brightness filter", () => {
    const body = ruleBodyFor(printCss, 'html.dark img[src*="topography"]');
    expect(body).toMatch(/filter:\s*none/);
  });

  it("restores the light code block border", () => {
    const body = ruleBodyFor(printCss, "html.dark pre");
    expect(body).toMatch(/border:\s*1px solid var\(--color-gray-200\)/);
  });

  it("uses the light Shiki colors for code blocks", () => {
    const body = ruleBodyFor(
      printCss,
      "html.dark .shiki,\n  html.dark .shiki span",
    );
    expect(body).toContain("var(--shiki-light)");
    expect(body).toContain("var(--shiki-light-bg)");
  });

  it.each([".progress-bar", ".header-anchor"])("hides %s", (selector) => {
    const hideRule = printCss.match(/\.no-print,([^{]*)\{([^}]*)\}/);
    expect(hideRule?.[1]).toContain(selector);
    expect(hideRule?.[2]).toMatch(/display:\s*none\s*!important/);
  });

  it.each([
    ".reveal",
    ".reveal-left",
    ".reveal-right",
    ".stagger > *",
    ".fade-in",
    ".accent-line",
  ])("forces %s fully visible and untransformed", (selector) => {
    const revealBodies = printRules
      .filter((rule) => rule.selectors.includes(selector))
      .map((rule) => rule.body)
      .join("\n");
    expect(revealBodies).toMatch(/opacity:\s*1\s*!important/);
    expect(revealBodies).toMatch(/transform:\s*none\s*!important/);
  });

  it("marks the newsletter section no-print so its margin does not print", () => {
    const source = readFileSync(NEWSLETTER_PATH, "utf8");
    expect(source).toMatch(/<section class="no-print\b/);
  });
});
