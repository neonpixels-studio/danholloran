import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";

const WORKFLOWS_DIRECTORY = ".github/workflows";
const SCRIPTS_PACKAGE = "@neon-pixels/scripts";
const SHARED_WORKFLOW_PATTERN =
  /^neonpixels-studio\/packages\/\.github\/workflows\/[\w-]+\.yml@([0-9a-f]{40})$/;
const SHARED_WORKFLOW_PREFIX = "neonpixels-studio/packages/";
const EXACT_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

type WorkflowJob = { uses?: string; with?: Record<string, unknown> };
type Workflow = { jobs?: Record<string, WorkflowJob> };
type SharedCall = {
  file: string;
  job: string;
  uses: string;
  scriptsVersion: unknown;
  line: string;
};

function readSharedCalls(): SharedCall[] {
  return readdirSync(WORKFLOWS_DIRECTORY)
    .filter((file) => file.endsWith(".yml"))
    .flatMap((file) => {
      const source = readFileSync(join(WORKFLOWS_DIRECTORY, file), "utf8");
      const workflow = parse(source) as Workflow;
      return Object.entries(workflow.jobs ?? {})
        .filter(([, job]) => job.uses?.startsWith(SHARED_WORKFLOW_PREFIX))
        .map(([job, definition]) => ({
          file,
          job,
          uses: definition.uses as string,
          scriptsVersion: definition.with?.["scripts-version"],
          line:
            source
              .split("\n")
              .find((text) => text.includes(definition.uses as string)) ?? "",
        }));
    });
}

function readInstalledScriptsVersion(): string {
  const manifest = JSON.parse(readFileSync("package.json", "utf8")) as {
    devDependencies?: Record<string, string>;
  };
  return manifest.devDependencies?.[SCRIPTS_PACKAGE] ?? "";
}

describe("shared @neon-pixels/packages workflows", () => {
  const calls = readSharedCalls();

  it("finds the reusable workflow calls", () => {
    expect(calls.length).toBeGreaterThanOrEqual(3);
  });

  it("pins every call to a full commit SHA with a trailing comment", () => {
    calls.forEach((call) => {
      expect(call.uses, `${call.file} ${call.job}`).toMatch(
        SHARED_WORKFLOW_PATTERN,
      );
      expect(call.line, `${call.file} ${call.job}`).toMatch(
        /@[0-9a-f]{40} # \S/,
      );
    });
  });

  it("pins every call to the same commit", () => {
    const commits = new Set(
      calls.map((call) => call.uses.match(SHARED_WORKFLOW_PATTERN)?.[1]),
    );
    expect([...commits]).toHaveLength(1);
  });

  it("installs @neon-pixels/scripts at an exact version", () => {
    expect(readInstalledScriptsVersion()).toMatch(EXACT_VERSION_PATTERN);
  });

  it("runs every scripts-version input at the installed version", () => {
    const installed = readInstalledScriptsVersion();
    const withScripts = calls.filter(
      (call) => call.scriptsVersion !== undefined,
    );
    expect(withScripts.length).toBeGreaterThanOrEqual(2);
    withScripts.forEach((call) => {
      expect(String(call.scriptsVersion), `${call.file} ${call.job}`).toBe(
        installed,
      );
    });
  });
});
