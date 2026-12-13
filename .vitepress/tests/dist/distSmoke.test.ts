import { readFileSync } from "node:fs";
import { join } from "path";
import { describe, it, expect } from "vitest";
import { findDistProblems } from "../../theme/utils/distArtifacts";

const DIST_DIRECTORY = join(process.cwd(), ".vitepress/dist");

// Runs after `npm run build` (see `npm run test:dist`): the generators are
// unit-tested in isolation, this proves buildEnd actually wired them in.
describe("built site output", () => {
  it("contains every expected artifact", () => {
    expect(findDistProblems(DIST_DIRECTORY)).toEqual([]);
  });

  it("serves one enforced policy and no header twice", () => {
    const lines = readFileSync(join(DIST_DIRECTORY, "_headers"), "utf8")
      .split("\n")
      .filter((line) => /^\s+\S/.test(line));
    const names = lines.map((line) => line.slice(0, line.indexOf(":")).trim());
    const cacheNames = names.filter(
      (name) => name.toLowerCase() === "cache-control",
    );
    const securityNames = names.filter(
      (name) => name.toLowerCase() !== "cache-control",
    );

    expect(names).not.toContain("Content-Security-Policy-Report-Only");
    expect(
      names.filter((name) => name === "Content-Security-Policy"),
    ).toHaveLength(1);
    expect(new Set(securityNames).size).toBe(securityNames.length);
    expect(cacheNames).toHaveLength(3);
    expect(lines.join("\n")).not.toContain("'unsafe-inline'");
  });
});
