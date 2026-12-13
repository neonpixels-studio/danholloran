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
  return css.slice(start);
}

function readDarkTokens(): Record<string, string> {
  const css = readFileSync(STYLE_PATH, "utf8");
  const block = css.match(
    /\/\* Dark mode token overrides \*\/\s*html\.dark\s*\{([^}]*)\}/,
  );
  if (!block) {
    throw new Error("style.css has no dark token block");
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

describe("print styles", () => {
  const printCss = readPrintBlock();

  it("resets every dark color token to light under html.dark", () => {
    const resetBody = ruleBodyFor(printCss, "html,\n  html.dark");
    const darkTokens = Object.keys(readDarkTokens());
    expect(darkTokens.length).toBeGreaterThan(0);
    for (const token of darkTokens) {
      expect(resetBody).toContain(`${token}:`);
      expect(resetBody).not.toContain(`${token}: ${readDarkTokens()[token]}`);
    }
    expect(resetBody).toMatch(/color-scheme:\s*light/);
  });

  it("uses the light Shiki colors for code blocks", () => {
    const body = ruleBodyFor(
      printCss,
      "html.dark .shiki,\n  html.dark .shiki span",
    );
    expect(body).toContain("var(--shiki-light)");
    expect(body).toContain("var(--shiki-light-bg)");
  });

  it.each([".progress-bar", ".nl-term", ".header-anchor"])(
    "hides %s",
    (selector) => {
      const hideRule = printCss.match(/\.no-print,([^{]*)\{([^}]*)\}/);
      expect(hideRule?.[1]).toContain(selector);
      expect(hideRule?.[2]).toMatch(/display:\s*none\s*!important/);
    },
  );

  it("marks the newsletter section no-print so its margin does not print", () => {
    const source = readFileSync(NEWSLETTER_PATH, "utf8");
    expect(source).toMatch(/<section class="no-print\b/);
  });
});
