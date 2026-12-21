import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import {
  NEON_BG,
  NEON_HUES,
  NEON_RAINBOW,
  neonLabelHex,
  hasLabelOverride,
} from "@data/grimicornNeonTheme";

/**
 * The Neon theme was moved onto the accessible on-dark colors. These are the
 * retired values; none may linger in a shipped text-based theme file (or the
 * page's palette data), or the download would drift from the preview.
 */
const NEON_THEME_DIR = resolve(
  process.cwd(),
  "public",
  "grimicorn-neon-themes",
);
const CALM_THEME_DIR = resolve(process.cwd(), "public", "grimicorn-themes");
const CALM_TOWER_THEME_FILE = "gittower/Grimicorn-Dark.towertheme";
const BINARY_EXTENSIONS = new Set([".zip"]);
// keyword blue (now 7B7BFF), faint gray (now A7A39C), hover blue (now 9C9CFF)
const RETIRED_COLORS = ["2323FF", "75726B", "5A5AFF"];
const NEON_BLUE = "#7B7BFF";
// iTerm, Terminal and Prompt store colors as decimal components, not hex
const RETIRED_COMPONENTS = ["0.13725490196", "0.137254902"];
const NEW_BLUE_COMPONENTS = ["0.48235294117", "0.482352941"];
const TOWER_THEME_FILE = "gittower/Grimicorn-Neon.towertheme";
const COMPONENT_THEME_FILES = [
  "iterm/Grimicorn-Neon.itermcolors",
  "prompt/Grimicorn-Neon.promptTheme",
  "terminal/Grimicorn-Neon.terminal",
];

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
  });
}

function containsHex(content: string, hex: string): boolean {
  // An optional alpha pair catches 8-digit hex such as 2323FF33; the trailing
  // hyphen guard skips the 2323FF33-... UUID in the Tower theme
  return new RegExp(
    `(?<![0-9a-f])${hex}(?:[0-9a-f]{2})?(?![0-9a-f-])`,
    "i",
  ).test(content);
}

// Terminal and Prompt wrap their component strings in base64 <data> blocks
function readWithDecodedData(file: string): string {
  const content = readFileSync(file, "utf8");
  const decodedBlocks = [...content.matchAll(/<data>([^<]*)<\/data>/g)].map(
    (block) =>
      Buffer.from(block[1].replace(/\s/g, ""), "base64").toString("latin1"),
  );
  return [content, ...decodedBlocks].join("\n");
}

function readTowerTheme(
  directory: string,
  file: string,
): Record<string, unknown> {
  return JSON.parse(readFileSync(join(directory, file), "utf8"));
}

// Dotted paths catch damage inside nested objects (hexValue, font.name) too
function keyPaths(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

function containsAny(content: string, needles: string[]): boolean {
  return needles.some((needle) => content.includes(needle));
}

describe("Grimicorn Neon shipped theme colors", () => {
  const textFiles = listFiles(NEON_THEME_DIR).filter(
    (file) => !BINARY_EXTENSIONS.has(extname(file)),
  );

  it("finds the theme files to check", () => {
    expect(textFiles.length).toBeGreaterThan(10);
  });

  it("matches retired colors with alpha but not the Tower UUID", () => {
    expect(containsHex("#2323FF33", "2323FF")).toBe(true);
    expect(containsHex("#2323FF", "2323FF")).toBe(true);
    expect(containsHex("2323FF33-13BB-4284-84F4-5202C08494A2", "2323FF")).toBe(
      false,
    );
  });

  it("keeps retired colors out of the page palette data", () => {
    const pageColors = [
      ...NEON_HUES.map((hue) => hue.hex),
      ...NEON_BG,
      ...NEON_RAINBOW,
    ].map((hex) => hex.replace("#", "").toUpperCase());

    expect(pageColors.filter((hex) => RETIRED_COLORS.includes(hex))).toEqual(
      [],
    );
  });

  it("uses the accessible blue for the Blue swatch", () => {
    const blue = NEON_HUES.find((hue) => hue.role === "Blue");

    expect(blue?.hex).toBe(NEON_BLUE);
  });

  it.each(textFiles.map((file) => [relative(NEON_THEME_DIR, file), file]))(
    "%s has no retired colors",
    (_name, file) => {
      const content = readFileSync(file, "utf8");
      const lingering = RETIRED_COLORS.filter((hex) =>
        containsHex(content, hex),
      );

      expect(lingering).toEqual([]);
    },
  );

  it.each(COMPONENT_THEME_FILES)("%s stores the accessible blue", (name) => {
    const content = readWithDecodedData(join(NEON_THEME_DIR, name));

    expect(containsAny(content, NEW_BLUE_COMPONENTS)).toBe(true);
    expect(containsAny(content, RETIRED_COMPONENTS)).toBe(false);
  });

  describe("Git Tower theme", () => {
    const calmTheme = readTowerTheme(CALM_THEME_DIR, CALM_TOWER_THEME_FILE);
    const neonTheme = readTowerTheme(NEON_THEME_DIR, TOWER_THEME_FILE);

    it("has the same keys as the calm dark theme", () => {
      expect(keyPaths(neonTheme).sort()).toEqual(keyPaths(calmTheme).sort());
    });

    it("is named Grimicorn Neon", () => {
      expect(neonTheme.name).toBe("Grimicorn Neon");
    });
  });
});

const SWATCH_CARD_HEX = NEON_BG[1];
const MIN_TEXT_CONTRAST = 4.5;

function channelLuminance(channel: number): number {
  const scaled = channel / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) =>
    channelLuminance(parseInt(hex.slice(start, start + 2), 16)),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (first, second) => second - first,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Grimicorn Neon swatch label contrast", () => {
  it("matches the WCAG reference ratios", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 1);
    expect(contrastRatio("#767676", "#FFFFFF")).toBeCloseTo(4.54, 2);
    expect(contrastRatio(SWATCH_CARD_HEX, SWATCH_CARD_HEX)).toBeCloseTo(1);
  });

  it.each(NEON_HUES)("$role label is at least 4.5:1 on the card", (hue) => {
    expect(
      contrastRatio(neonLabelHex(hue), SWATCH_CARD_HEX),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it("does not draw the Black label in its own color", () => {
    const black = NEON_HUES.find((hue) => hue.role === "Black");

    expect(black).toBeDefined();
    expect(hasLabelOverride(black!)).toBe(true);
  });

  it("leaves other swatch labels in their own color", () => {
    const changed = NEON_HUES.filter(hasLabelOverride);

    expect(changed.map((hue) => hue.role)).toEqual(["Black"]);
  });
});
