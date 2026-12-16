import { describe, it, expect } from "vitest";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { parse } from "yaml";

const NETLIFY_CONFIG_PATH = resolve(process.cwd(), "netlify.toml");
const DEPLOY_WORKFLOW_PATH = resolve(
  process.cwd(),
  ".github/workflows/daily-production-deploy.yml",
);

const PRODUCTION_CONTEXT_PATTERN =
  /^\[context\.production\]\s*$([\s\S]*?)(?=^\[|(?![\s\S]))/m;
const IGNORE_LINE_PATTERN = /^\s*ignore\s*=\s*"((?:[^"\\]|\\.)*)"\s*$/m;

function readProductionContext() {
  const config = readFileSync(NETLIFY_CONFIG_PATH, "utf8");
  const match = config.match(PRODUCTION_CONTEXT_PATTERN);
  if (!match) {
    throw new Error("netlify.toml has no [context.production] table");
  }
  return match[1];
}

describe("netlify.toml production gate", () => {
  it("declares its own ignore so production skips netlify-ignore.sh", () => {
    expect(readProductionContext()).toMatch(IGNORE_LINE_PATTERN);
  });

  function runIgnoreCommand(hookTitle: string | undefined) {
    const rawCommand = readProductionContext().match(IGNORE_LINE_PATTERN)?.[1];
    expect(rawCommand).toBeDefined();
    const command = rawCommand!.replace(/\\"/g, '"');
    const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
    if (hookTitle !== undefined) {
      env.INCOMING_HOOK_TITLE = hookTitle;
    }
    return spawnSync("sh", ["-c", command], { env }).status;
  }

  it("builds (exit 1) when triggered by a build hook", () => {
    expect(runIgnoreCommand("Daily production deploy")).toBe(1);
  });

  it("cancels the build (exit 0) when no hook triggered it", () => {
    expect(runIgnoreCommand(undefined)).toBe(0);
    expect(runIgnoreCommand("")).toBe(0);
  });
});

type WorkflowStep = {
  name?: string;
  with?: Record<string, string>;
  id?: string;
  env?: Record<string, string>;
  run?: string;
};
type WorkflowJob = {
  if?: string;
  needs?: string | string[];
  uses?: string;
  permissions?: Record<string, string>;
  with?: Record<string, string>;
  secrets?: unknown;
  outputs?: Record<string, string>;
  steps?: WorkflowStep[];
};
type Workflow = {
  on: {
    schedule: { cron: string; timezone: string }[];
    workflow_dispatch: { inputs: Record<string, unknown> };
  };
  permissions: Record<string, string>;
  jobs: Record<string, WorkflowJob>;
};

const TRIGGER_WORKFLOW_PATTERN =
  /^neonpixels-studio\/packages\/\.github\/workflows\/production-deploy-trigger\.yml@[0-9a-f]{40}$/;
const NETLIFY_SECRETS = [
  "NETLIFY_BUILD_HOOK_URL",
  "NETLIFY_AUTH_TOKEN",
  "NETLIFY_SITE_ID",
];

function readWorkflow(): Workflow {
  return parse(readFileSync(DEPLOY_WORKFLOW_PATH, "utf8")) as Workflow;
}

describe("daily-production-deploy workflow", () => {
  const workflow = readWorkflow();

  it("runs daily at 22:00 Pacific and on manual dispatch", () => {
    expect(workflow.on.schedule).toEqual([
      { cron: "0 22 * * *", timezone: "America/Los_Angeles" },
    ]);
    expect(workflow.on.workflow_dispatch.inputs.skip_when_deployed).toEqual({
      description: expect.any(String),
      type: "boolean",
      default: false,
    });
  });

  it("only grants contents: read at the workflow level", () => {
    expect(workflow.permissions).toEqual({ contents: "read" });
  });
});

describe("daily-production-deploy decide job", () => {
  const decide = readWorkflow().jobs.decide;

  it("only runs on main", () => {
    expect(decide.if).toBe("github.ref == 'refs/heads/main'");
  });

  it("compares main to the last deployed commit, not a time window", () => {
    const skipStep = decide.steps?.find((step) => step.id === "recent");
    expect(skipStep?.run).not.toContain("--since");
    expect(skipStep?.run).toContain(
      'CURRENT_SHA="$(git rev-parse HEAD)" node scripts/check-undeployed-commits.mjs',
    );
    expect(skipStep?.env?.NETLIFY_AUTH_TOKEN).toBe(
      "${{ secrets.NETLIFY_AUTH_TOKEN }}",
    );
    expect(skipStep?.env?.NETLIFY_SITE_ID).toBe(
      "${{ secrets.NETLIFY_SITE_ID }}",
    );
  });

  // Runs the step's script with stand-in git and node, and reports whether it
  // ran the skip check and what it wrote to GITHUB_OUTPUT.
  function runSkipStep(environment: Record<string, string>) {
    const skipStep = decide.steps?.find((step) => step.id === "recent");
    const directory = mkdtempSync(join(tmpdir(), "deploy-skip-"));
    const checkMarker = join(directory, "checked");
    const outputFile = join(directory, "output");
    writeFileSync(outputFile, "");
    writeFileSync(join(directory, "git"), "#!/bin/sh\necho abc123\n");
    writeFileSync(
      join(directory, "node"),
      `#!/bin/sh\ntouch "${checkMarker}"\necho "skip=true" >> "$GITHUB_OUTPUT"\n`,
    );
    chmodSync(join(directory, "git"), 0o755);
    chmodSync(join(directory, "node"), 0o755);
    spawnSync("sh", ["-e", "-c", skipStep?.run ?? ""], {
      env: {
        PATH: `${directory}:/usr/bin:/bin`,
        GITHUB_OUTPUT: outputFile,
        ...environment,
      },
    });
    const ranCheck = spawnSync("test", ["-e", checkMarker]).status === 0;
    const output = readFileSync(outputFile, "utf8").trim();
    rmSync(directory, { recursive: true, force: true });
    return { ranCheck, output };
  }

  it("always deploys on a plain manual dispatch", () => {
    expect(
      runSkipStep({
        EVENT_NAME: "workflow_dispatch",
        SKIP_WHEN_DEPLOYED: "false",
      }),
    ).toEqual({ ranCheck: false, output: "skip=false" });
  });

  it("runs the skip check when a dispatch asks for it", () => {
    expect(
      runSkipStep({
        EVENT_NAME: "workflow_dispatch",
        SKIP_WHEN_DEPLOYED: "true",
      }),
    ).toEqual({ ranCheck: true, output: "skip=true" });
  });

  it("runs the skip check on the schedule", () => {
    expect(
      runSkipStep({ EVENT_NAME: "schedule", SKIP_WHEN_DEPLOYED: "" }),
    ).toEqual({ ranCheck: true, output: "skip=true" });
  });

  it("passes the dispatch input to the skip check", () => {
    const skipStep = decide.steps?.find((step) => step.id === "recent");
    expect(skipStep?.env?.SKIP_WHEN_DEPLOYED).toBe(
      "${{ inputs.skip_when_deployed }}",
    );
  });

  it("sets up the repo's Node version before the skip check imports TypeScript", () => {
    const steps = decide.steps ?? [];
    const setupIndex = steps.findIndex((step) => step.name === "Setup Node.js");
    const skipIndex = steps.findIndex((step) => step.id === "recent");
    expect(setupIndex).toBeGreaterThan(-1);
    expect(setupIndex).toBeLessThan(skipIndex);
    expect(steps[setupIndex].with?.["node-version-file"]).toBe(".nvmrc");
  });

  it("never interpolates a secret into a script", () => {
    (decide.steps ?? []).forEach((step) => {
      expect(step.run ?? "").not.toMatch(/\$\{\{\s*secrets\./);
    });
  });

  it("outputs skip and the checked-out commit sha", () => {
    expect(decide.outputs).toEqual({
      skip: "${{ steps.recent.outputs.skip }}",
      sha: "${{ steps.commit.outputs.sha }}",
    });
    const commitStep = decide.steps?.find((step) => step.id === "commit");
    expect(commitStep?.run).toContain(
      'echo "sha=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"',
    );
  });
});

describe("daily-production-deploy deploy job", () => {
  const deploy = readWorkflow().jobs.deploy;

  it("calls the pinned production-deploy-trigger workflow after decide", () => {
    expect(deploy.uses).toMatch(TRIGGER_WORKFLOW_PATTERN);
    expect(deploy.needs).toBe("decide");
  });

  it("still runs after a failed decision so the failure issue is filed", () => {
    expect(deploy.if).toBe(
      "${{ !cancelled() && (needs.decide.result == 'failure' || needs.decide.outputs.skip == 'false') }}",
    );
  });

  it("deploys the decided commit and reports the decision result", () => {
    expect(deploy.with).toMatchObject({
      "expected-sha": "${{ needs.decide.outputs.sha }}",
      "pre-deploy-result": "${{ needs.decide.result }}",
    });
  });

  it("grants only contents: read and issues: write", () => {
    expect(deploy.permissions).toEqual({ contents: "read", issues: "write" });
  });

  it("passes the three Netlify secrets by name, never inherit", () => {
    expect(deploy.secrets).toEqual(
      Object.fromEntries(
        NETLIFY_SECRETS.map((name) => [name, `\${{ secrets.${name} }}`]),
      ),
    );
    expect(deploy.secrets).not.toBe("inherit");
  });
});
