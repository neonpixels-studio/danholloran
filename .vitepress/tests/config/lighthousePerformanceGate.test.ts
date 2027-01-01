import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

// Resolved through @lhci/cli so this runs the assertion code `lhci assert` runs.
const requireFromLighthouseCli = createRequire(
  createRequire(import.meta.url).resolve("@lhci/cli/package.json"),
);
const { getAllAssertionResults } = requireFromLighthouseCli(
  "@lhci/utils/src/assertions.js",
);

const AUDITED_URLS = ["http://localhost/", "http://localhost/posts/"];
const PERFORMANCE_MIN_SCORE = 0.85;
const FIRST_CONTENTFUL_PAINT_MS = 860;

// "median-run" picks the run with the median `interactive`, whatever its score.
// The first slow run sits in the middle, so that method would judge it.
const FAST_EARLY = { score: 0.99, interactive: 1500 };
const FAST_LATE = { score: 0.99, interactive: 3500 };
const SLOW_MIDDLE = { score: 0.81, interactive: 3000 };
const SLOW_EARLY = { score: 0.81, interactive: 1600 };
const SLOW_LATE = { score: 0.81, interactive: 3600 };

type Run = typeof FAST_EARLY;
type AssertionResult = { auditProperty?: string; actual: number };

const assertOptions = JSON.parse(
  readFileSync(join(process.cwd(), ".lighthouserc.json"), "utf8"),
).ci.assert;

function lighthouseRun(url: string, { score, interactive }: Run) {
  return {
    finalUrl: url,
    categories: { performance: { score, auditRefs: [] } },
    audits: {
      "first-contentful-paint": { numericValue: FIRST_CONTENTFUL_PAINT_MS },
      interactive: { numericValue: interactive },
    },
  };
}

function performanceFailures(url: string, runs: Run[]) {
  const results: AssertionResult[] = getAllAssertionResults(
    assertOptions,
    runs.map((run) => lighthouseRun(url, run)),
  );
  return results.filter((result) => result.auditProperty === "performance");
}

describe.each(AUDITED_URLS)("lighthouse performance gate for %s", (url) => {
  it("passes when a single run out of three is slow", () => {
    const runs = [SLOW_MIDDLE, FAST_EARLY, FAST_LATE];
    expect(performanceFailures(url, runs)).toEqual([]);
  });

  it("fails when two runs out of three are slow", () => {
    const runs = [SLOW_MIDDLE, SLOW_EARLY, FAST_LATE];
    expect(performanceFailures(url, runs)).toMatchObject([
      { actual: SLOW_MIDDLE.score, expected: PERFORMANCE_MIN_SCORE },
    ]);
  });

  it("fails when every run is slow", () => {
    const runs = [SLOW_MIDDLE, SLOW_EARLY, SLOW_LATE];
    expect(performanceFailures(url, runs)).toMatchObject([
      { actual: SLOW_MIDDLE.score, expected: PERFORMANCE_MIN_SCORE },
    ]);
  });
});
