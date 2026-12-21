import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";

const WORKFLOWS_DIRECTORY = ".github/workflows";
const SCRIPTS_PACKAGE = "@neon-pixels/scripts";
const SHARED_WORKFLOW_PREFIX = "neonpixels-studio/packages/";
const SHARED_WORKFLOW_PATTERN =
  /^neonpixels-studio\/packages\/\.github\/workflows\/[\w-]+\.yml@([0-9a-f]{40})$/;
const PINNED_LINE_PATTERN = /@[0-9a-f]{40} # \S/;
const EXACT_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const WORKFLOW_FILE_PATTERN = /\.ya?ml$/;

type WorkflowJob = { uses?: string; with?: Record<string, unknown> };
type Workflow = { jobs?: Record<string, WorkflowJob> };
type SharedCall = {
  file: string;
  job: string;
  uses: string;
  withInputs: Record<string, unknown> | undefined;
  lines: string[];
};

function readSharedCallsFromFile(file: string): SharedCall[] {
  const source = readFileSync(join(WORKFLOWS_DIRECTORY, file), "utf8");
  const workflow = parse(source) as Workflow;
  return Object.entries(workflow.jobs ?? {})
    .filter(([, job]) => job.uses?.startsWith(SHARED_WORKFLOW_PREFIX))
    .map(([job, definition]) => {
      const uses = definition.uses as string;
      return {
        file,
        job,
        uses,
        withInputs: definition.with,
        lines: source.split("\n").filter((line) => line.includes(uses)),
      };
    });
}

function readSharedCalls(): SharedCall[] {
  return readdirSync(WORKFLOWS_DIRECTORY)
    .filter((file) => WORKFLOW_FILE_PATTERN.test(file))
    .flatMap(readSharedCallsFromFile);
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
      call.lines.forEach((line) => {
        expect(line, `${call.file} ${call.job}`).toMatch(PINNED_LINE_PATTERN);
      });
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

  it("passes scripts-version to at least two shared workflows", () => {
    const withScripts = calls.filter(
      (call) => call.withInputs?.["scripts-version"] !== undefined,
    );
    expect(withScripts.length).toBeGreaterThanOrEqual(2);
  });

  it("checks scripts-version inputs against the installed version in CI", () => {
    const ci = parse(
      readFileSync(join(WORKFLOWS_DIRECTORY, "ci.yml"), "utf8"),
    ) as {
      jobs: Record<
        string,
        {
          if?: string;
          "continue-on-error"?: boolean;
          steps: {
            run?: string;
            if?: string;
            "continue-on-error"?: boolean;
          }[];
        }
      >;
    };
    const ciJob = ci.jobs.ci;
    expect(ciJob, "ci.yml must define a ci job").toBeDefined();
    const checkStep = ciJob.steps.find(
      (step) => step.run === "npx --no-install np-check-scripts-version",
    );
    expect(checkStep).toBeDefined();
    expect(checkStep?.if).toBeUndefined();
    expect(checkStep?.["continue-on-error"]).toBeFalsy();
    expect(ciJob.if).toBeUndefined();
    expect(ciJob["continue-on-error"]).toBeFalsy();
  });

  it("audits dev dependencies in the dependency audit", () => {
    const audit = calls.find(
      (call) =>
        call.file === "dependency-audit.yml" && call.job === "dependency-audit",
    );
    expect(audit?.uses).toContain("/dependency-audit.yml@");
    expect(audit?.withInputs).toMatchObject({
      "package-manager": "npm",
      "include-dev": true,
    });
  });
});
