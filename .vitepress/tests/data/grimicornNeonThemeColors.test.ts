import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { NEON_HUES } from "@data/grimicornNeonTheme";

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
const BINARY_EXTENSIONS = new Set([".zip"]);
// keyword blue (now 7B7BFF), faint gray (now A7A39C), hover blue (now 9C9CFF)
const RETIRED_COLORS = ["2323FF", "75726B", "5A5AFF"];
const NEON_BLUE = "#7B7BFF";

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
  });
}

function containsHex(content: string, hex: string): boolean {
  // Lookarounds skip longer hex runs such as the 2323FF33-... UUID in the Tower theme
  return new RegExp(`(?<![0-9a-f])${hex}(?![0-9a-f])`, "i").test(content);
}

describe("Grimicorn Neon shipped theme colors", () => {
  const textFiles = listFiles(NEON_THEME_DIR).filter(
    (file) => !BINARY_EXTENSIONS.has(extname(file)),
  );

  it("finds the theme files to check", () => {
    expect(textFiles.length).toBeGreaterThan(10);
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
});
