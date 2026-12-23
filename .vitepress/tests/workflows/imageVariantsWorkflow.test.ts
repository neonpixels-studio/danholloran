import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";

const WORKFLOWS_DIRECTORY = ".github/workflows";
const REQUIRED_CHECK_WORKFLOWS = [
  "ci.yml",
  "dependency-audit.yml",
  "secret-scan.yml",
];

type WorkflowStep = {
  id?: string;
  name?: string;
  if?: string;
  env?: Record<string, string>;
  run?: string;
};
type Workflow = {
  on: Record<string, unknown>;
  jobs: Record<
    string,
    { permissions?: Record<string, string>; steps?: WorkflowStep[] }
  >;
};

function readWorkflow(file: string): Workflow {
  return parse(
    readFileSync(join(WORKFLOWS_DIRECTORY, file), "utf8"),
  ) as Workflow;
}

function findStep(file: string, job: string, name: string): WorkflowStep {
  const step = readWorkflow(file).jobs[job]?.steps?.find(
    (candidate) => candidate.name === name,
  );
  if (!step) {
    throw new Error(`Step "${name}" not found in ${file}`);
  }
  return step;
}

// Runs a step's script the way Actions does (`bash -e`), with stand-ins for the
// named commands that record their arguments. `gitDiffStatus` is what the
// stand-in `git diff` exits with: 0 means nothing is staged.
function runScript(
  script: string,
  environment: Record<string, string>,
  { gitDiffStatus = 0, failingCommand = "" } = {},
) {
  const directory = mkdtempSync(join(tmpdir(), "workflow-step-"));
  const callLog = join(directory, "calls");
  const outputFile = join(directory, "output");
  writeFileSync(callLog, "");
  writeFileSync(outputFile, "");
  ["git", "gh", "node", "npx"].forEach((command) => {
    const stub = join(directory, command);
    writeFileSync(
      stub,
      `#!/bin/sh
echo "${command} $*" >> "${callLog}"
[ "${command}" = "${failingCommand}" ] && exit 1
[ "${command} $1" = "git diff" ] && exit ${gitDiffStatus}
[ "${command} $1" = "git merge-base" ] && echo merge-base-sha
exit 0
`,
    );
    chmodSync(stub, 0o755);
  });
  const { status } = spawnSync("bash", ["-e", "-c", script], {
    env: {
      PATH: `${directory}:/usr/bin:/bin`,
      GITHUB_OUTPUT: outputFile,
      ...environment,
    },
  });
  const calls = readFileSync(callLog, "utf8").split("\n").filter(Boolean);
  const output = readFileSync(outputFile, "utf8").trim();
  rmSync(directory, { recursive: true, force: true });
  return { status, calls, output };
}

describe("image-variants commit step", () => {
  const step = findStep(
    "image-variants.yml",
    "image-variants",
    "Commit variants",
  );

  it("reports a commit only after pushing it", () => {
    const result = runScript(step.run ?? "", {}, { gitDiffStatus: 1 });
    expect(result.calls).toContain("git push");
    expect(result.output).toBe("committed=true");
  });

  it("reports no commit when the variants are up to date", () => {
    const result = runScript(step.run ?? "", {}, { gitDiffStatus: 0 });
    expect(result.status).toBe(0);
    expect(result.calls).not.toContain("git push");
    expect(result.output).toBe("");
  });
});

describe("image-variants required checks step", () => {
  const step = findStep(
    "image-variants.yml",
    "image-variants",
    "Start required checks",
  );

  it("runs only when the commit step made a commit", () => {
    const commitStep = findStep(
      "image-variants.yml",
      "image-variants",
      "Commit variants",
    );
    expect(commitStep.id).toBe("commit");
    expect(step.if).toBe("steps.commit.outputs.committed == 'true'");
  });

  it("uses the workflow's own token and passes the branch by environment", () => {
    expect(step.env).toEqual({
      GH_TOKEN: "${{ github.token }}",
      BRANCH: "${{ github.head_ref || github.ref_name }}",
    });
    expect(step.run).not.toContain("${{");
    const job = readWorkflow("image-variants.yml").jobs["image-variants"];
    expect(job.permissions?.actions).toBe("write");
  });

  it("dispatches every required check on the branch, without expanding it", () => {
    const branch = "feature/$(exit 1);name";
    const result = runScript(step.run ?? "", { BRANCH: branch });
    expect(result.calls).toEqual(
      REQUIRED_CHECK_WORKFLOWS.map(
        (workflow) => `gh workflow run ${workflow} --ref ${branch}`,
      ),
    );
  });

  it("fails the job when a dispatch is rejected", () => {
    const result = runScript(
      step.run ?? "",
      { BRANCH: "topic" },
      { failingCommand: "gh" },
    );
    expect(result.status).not.toBe(0);
  });

  it.each(REQUIRED_CHECK_WORKFLOWS)("%s accepts workflow_dispatch", (file) => {
    expect(readWorkflow(file).on).toHaveProperty("workflow_dispatch");
  });
});

describe("ci.yml audit base commit", () => {
  const step = findStep("ci.yml", "ci", "Lint");
  const events = {
    PULL_REQUEST_BASE: "pull-request-sha",
    PUSH_BASE: "push-sha",
    DEFAULT_BRANCH: "main",
  };

  function auditCall(eventName: string): string | undefined {
    const result = runScript(step.run ?? "", {
      ...events,
      EVENT_NAME: eventName,
    });
    return result.calls.find((call) => call.startsWith("npx fallow audit"));
  }

  it.each([
    ["pull_request", "pull-request-sha"],
    ["push", "push-sha"],
    ["workflow_dispatch", "merge-base-sha"],
  ])("audits a %s run against %s", (eventName, base) => {
    expect(auditCall(eventName)).toBe(`npx fallow audit --base ${base}`);
  });

  it("measures a dispatched run from where the branch left the default branch", () => {
    const result = runScript(step.run ?? "", {
      ...events,
      EVENT_NAME: "workflow_dispatch",
    });
    expect(result.calls).toContain("git merge-base origin/main HEAD");
  });
});
