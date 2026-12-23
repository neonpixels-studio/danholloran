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

const COMMIT_ENVIRONMENT = {
  COMMIT_MESSAGE: "Generate responsive image variants",
  RUN_ATTEMPT: "1",
};

type StubBehaviour = {
  gitDiffStatus?: number;
  failingCommand?: string;
  lastSubject?: string;
};

function writeCommandStubs(
  directory: string,
  callLog: string,
  { gitDiffStatus = 0, failingCommand = "", lastSubject = "" }: StubBehaviour,
) {
  ["git", "gh", "node", "npx"].forEach((command) => {
    const stub = join(directory, command);
    writeFileSync(
      stub,
      `#!/bin/sh
echo "${command} $*" >> "${callLog}"
case "${command} $* " in "${failingCommand || "no failing command"} "*) exit 1 ;; esac
[ "${command} $1" = "git log" ] && echo "${lastSubject}"
[ "${command} $1" = "git diff" ] && exit ${gitDiffStatus}
[ "${command} $1" = "git merge-base" ] && echo merge-base-sha
exit 0
`,
    );
    chmodSync(stub, 0o755);
  });
}

// Runs a step's script the way Actions does (`bash -e`), with stand-ins for the
// named commands that record their arguments. `gitDiffStatus` is what the
// stand-in `git diff` exits with: 0 means nothing is staged. `failingCommand`
// is the start of a command line that exits 1.
function runScript(
  script: string,
  environment: Record<string, string>,
  behaviour: StubBehaviour = {},
) {
  const directory = mkdtempSync(join(tmpdir(), "workflow-step-"));
  const callLog = join(directory, "calls");
  const outputFile = join(directory, "output");
  try {
    writeFileSync(callLog, "");
    writeFileSync(outputFile, "");
    writeCommandStubs(directory, callLog, behaviour);
    const { status } = spawnSync("bash", ["-e", "-c", script], {
      env: {
        PATH: `${directory}:/usr/bin:/bin`,
        GITHUB_OUTPUT: outputFile,
        ...environment,
      },
    });
    const calls = readFileSync(callLog, "utf8").split("\n").filter(Boolean);
    const output = readFileSync(outputFile, "utf8").trim();
    return { status, calls, output };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("image-variants commit step", () => {
  const step = findStep(
    "image-variants.yml",
    "image-variants",
    "Commit variants",
  );

  function runCommitStep(behaviour: StubBehaviour, runAttempt = "1") {
    return runScript(
      step.run ?? "",
      { ...COMMIT_ENVIRONMENT, RUN_ATTEMPT: runAttempt },
      behaviour,
    );
  }

  it("is given the commit message and run attempt", () => {
    expect(step.env).toEqual({
      COMMIT_MESSAGE: COMMIT_ENVIRONMENT.COMMIT_MESSAGE,
      RUN_ATTEMPT: "${{ github.run_attempt }}",
    });
  });

  it("reports the commit it pushed", () => {
    const result = runCommitStep({ gitDiffStatus: 1 });
    expect(result.calls).toContain("git push");
    expect(result.output).toBe("committed=true");
  });

  it("reports no commit when the push is rejected", () => {
    const result = runCommitStep({
      gitDiffStatus: 1,
      failingCommand: "git push",
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toBe("");
  });

  it("reports no commit when the variants are up to date", () => {
    const result = runCommitStep({
      lastSubject: COMMIT_ENVIRONMENT.COMMIT_MESSAGE,
    });
    expect(result.status).toBe(0);
    expect(result.calls).not.toContain("git push");
    expect(result.output).toBe("");
  });

  it("reports the commit an earlier attempt pushed when re-run", () => {
    const result = runCommitStep(
      { lastSubject: COMMIT_ENVIRONMENT.COMMIT_MESSAGE },
      "2",
    );
    expect(result.output).toBe("committed=true");
  });

  it("reports no commit on a re-run of a branch it did not commit to", () => {
    const result = runCommitStep({ lastSubject: "Add a post" }, "2");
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
      BASE_BRANCH:
        "${{ github.base_ref || github.event.repository.default_branch }}",
    });
    expect(step.run).not.toContain("${{");
    const job = readWorkflow("image-variants.yml").jobs["image-variants"];
    expect(job.permissions?.actions).toBe("write");
  });

  function dispatchCalls(branch: string, baseBranch: string): string[] {
    const [ciWorkflow, ...others] = REQUIRED_CHECK_WORKFLOWS;
    return [
      `gh workflow run ${ciWorkflow} --ref ${branch} -f base_branch=${baseBranch}`,
      ...others.map((file) => `gh workflow run ${file} --ref ${branch}`),
    ];
  }

  it("dispatches every required check on the branch, without expanding it", () => {
    const branch = "feature/$(exit 1);name";
    const result = runScript(step.run ?? "", {
      BRANCH: branch,
      BASE_BRANCH: "dev",
    });
    expect(result.status).toBe(0);
    expect(result.calls).toEqual(dispatchCalls(branch, "dev"));
  });

  it("tries every dispatch, then fails the job, when GitHub rejects them", () => {
    const result = runScript(
      step.run ?? "",
      { BRANCH: "topic", BASE_BRANCH: "main" },
      { failingCommand: "gh" },
    );
    expect(result.status).not.toBe(0);
    expect(result.calls).toEqual(dispatchCalls("topic", "main"));
  });

  it.each(REQUIRED_CHECK_WORKFLOWS)(
    "fails the job but tries the rest when only %s is rejected",
    (file) => {
      const result = runScript(
        step.run ?? "",
        { BRANCH: "topic", BASE_BRANCH: "main" },
        { failingCommand: `gh workflow run ${file}` },
      );
      expect(result.status).not.toBe(0);
      expect(result.calls).toEqual(dispatchCalls("topic", "main"));
    },
  );

  it.each(REQUIRED_CHECK_WORKFLOWS)("%s accepts workflow_dispatch", (file) => {
    expect(readWorkflow(file).on).toHaveProperty("workflow_dispatch");
  });
});

describe("ci.yml audit base commit", () => {
  const step = findStep("ci.yml", "ci", "Lint");
  const events = {
    PULL_REQUEST_BASE: "pull-request-sha",
    PUSH_BASE: "push-sha",
    BASE_BRANCH: "main",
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

  it("is given the dispatch input, falling back to the default branch", () => {
    expect(step.env?.BASE_BRANCH).toBe(
      "${{ inputs.base_branch || github.event.repository.default_branch }}",
    );
  });

  it("measures a dispatched run from where the branch left its base branch", () => {
    const result = runScript(step.run ?? "", {
      ...events,
      EVENT_NAME: "workflow_dispatch",
    });
    expect(result.calls).toContain("git merge-base origin/main HEAD");
  });
});
