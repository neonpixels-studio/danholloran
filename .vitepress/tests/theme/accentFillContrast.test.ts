import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";

const STYLE_PATH = resolve(process.cwd(), ".vitepress/theme/style.css");
const AA_MINIMUM = 4.5;
const WHITE = "#ffffff";

function readTokens(blockPattern: RegExp): Record<string, string> {
  const css = readFileSync(STYLE_PATH, "utf8");
  const block = css.match(blockPattern);
  if (!block) {
    throw new Error(`style.css has no block matching ${blockPattern}`);
  }
  return Object.fromEntries(
    [...block[1].matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [
      match[1],
      match[2].trim(),
    ]),
  );
}

function token(tokens: Record<string, string>, name: string): string {
  const value = tokens[name];
  if (!value) {
    throw new Error(`style.css is missing --${name}`);
  }
  return value;
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`Expected a 6 digit hex color, got "${hex}"`);
  }
  const [red, green, blue] = [1, 3, 5].map((start) =>
    channelLuminance(parseInt(hex.slice(start, start + 2), 16)),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (first, second) => second - first,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

const modes = {
  light: readTokens(/@theme\s*\{([^}]*)\}/),
  print: readTokens(/@media print[\s\S]*?html,\s*html\.dark\s*\{([^}]*)\}/),
  dark: readTokens(/Dark mode token overrides \*\/\s*html\.dark\s*\{([^}]*)\}/),
};

describe.each(Object.entries(modes))("%s mode accent fill", (_mode, tokens) => {
  it("keeps white text on the fill at AA", () => {
    expect(
      contrast(WHITE, token(tokens, "color-accent-fill")),
    ).toBeGreaterThanOrEqual(AA_MINIMUM);
  });

  it("keeps white text on the hover fill at AA", () => {
    expect(
      contrast(WHITE, token(tokens, "color-accent-fill-hover")),
    ).toBeGreaterThanOrEqual(AA_MINIMUM);
  });
});

describe("dark mode accent text", () => {
  it("leaves --color-accent alone so it still reads on the page background", () => {
    const { "color-accent": accent, "color-bg": background } = modes.dark;
    expect(accent).toBe("#ad46ff");
    expect(contrast(accent, background)).toBeGreaterThanOrEqual(AA_MINIMUM);
  });
});

describe("light mode", () => {
  it("keeps the fill identical to the accent tokens", () => {
    const { light } = modes;
    expect(light["color-accent-fill"]).toBe(light["color-accent"]);
    expect(light["color-accent-fill-hover"]).toBe(light["color-accent-hover"]);
  });
});
