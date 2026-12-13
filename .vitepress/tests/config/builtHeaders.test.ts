import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cspReportEndpoint,
  writeSecurityHeaders,
} from "@utils/contentSecurityPolicy";
import { SOURCE_HEADERS, generateHeaders } from "../helpers/generatedHeaders";

const CSP_HEADER = "Content-Security-Policy:";
const REPORT_ONLY_HEADER = "Content-Security-Policy-Report-Only:";
const SINGLE_USE_HEADERS = [
  "Content-Security-Policy",
  "Reporting-Endpoints",
  "Strict-Transport-Security",
  "X-Frame-Options",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "Permissions-Policy",
  "Cross-Origin-Opener-Policy",
];
const CACHE_RULE_PATHS = ["/images/*", "/assets/*", "/image-variants/*"];

function headerLines(text: string, header: string): string[] {
  return text.split("\n").filter((line) => line.trim().startsWith(header));
}

function headerNames(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => /^\s+\S/.test(line))
    .map((line) => line.slice(0, line.indexOf(":")).trim().toLowerCase());
}

// The nearest unindented line above the header is the path rule it sits under.
function pathBlockOf(text: string, header: string): string | undefined {
  const lines = text.split("\n");
  const headerIndex = lines.findIndex((line) => line.includes(header));
  return lines
    .slice(0, headerIndex)
    .reverse()
    .find(
      (line) => line.length > 0 && !/^\s/.test(line) && !line.startsWith("#"),
    );
}

describe("_headers a deploy serves", () => {
  it("has exactly one enforced policy for /* and no report-only policy", async () => {
    const built = await generateHeaders();

    expect(headerLines(built, CSP_HEADER)).toHaveLength(1);
    expect(headerLines(built, REPORT_ONLY_HEADER)).toHaveLength(0);
    expect(pathBlockOf(built, CSP_HEADER)).toBe("/*");
  });

  it("keeps every line of public/_headers", async () => {
    const built = await generateHeaders();

    expect(built.startsWith(SOURCE_HEADERS)).toBe(true);
    CACHE_RULE_PATHS.forEach((path) => {
      expect(built).toContain(`\n${path}\n`);
    });
  });

  it("sets each security header exactly once", async () => {
    const names = headerNames(await generateHeaders());

    SINGLE_USE_HEADERS.forEach((header) => {
      expect(
        names.filter((name) => name === header.toLowerCase()),
        header,
      ).toHaveLength(1);
    });
  });

  it("has no duplicate header inside any path block", async () => {
    const blocks = (await generateHeaders()).split("\n\n");

    blocks.forEach((block) => {
      const names = headerNames(block);
      expect(new Set(names).size, block).toBe(names.length);
    });
  });

  it("sends reports to Sentry tagged with the build environment", async () => {
    const built = await generateHeaders("deploy-preview");

    expect(headerLines(built, "Reporting-Endpoints")[0]).toContain(
      cspReportEndpoint("deploy-preview"),
    );
    expect(headerLines(built, CSP_HEADER)[0]).toContain(
      `report-uri ${cspReportEndpoint("deploy-preview")}`,
    );
  });

  it("hashes inline code instead of allowing 'unsafe-inline' or 'unsafe-eval'", async () => {
    const [policy] = headerLines(await generateHeaders(), CSP_HEADER);

    expect(policy).not.toContain("'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy).toContain("'sha256-");
    expect(policy).toMatch(/script-src 'self'/);
  });
});

describe("build fails on unhashable inline markup", () => {
  let outDir: string;

  beforeEach(() => {
    outDir = mkdtempSync(join(tmpdir(), "unhashable-"));
    writeFileSync(join(outDir, "_headers"), SOURCE_HEADERS);
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(outDir, { recursive: true, force: true });
  });

  it.each([
    ["a style attribute", '<p style="color:red">x</p>'],
    ["an event handler", '<img src="a.png" onerror="alert(1)">'],
    ["a javascript: URL", '<a href="javascript:void(0)">x</a>'],
  ])("rejects a page with %s", async (_label, markup) => {
    writeFileSync(
      join(outDir, "bad.html"),
      `<html><body>${markup}</body></html>`,
    );

    await expect(writeSecurityHeaders(outDir, "production")).rejects.toThrow(
      /bad\.html/,
    );
  });
});
