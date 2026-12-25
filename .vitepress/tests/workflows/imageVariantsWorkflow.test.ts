import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { parse } from "yaml";

const COMMIT_MESSAGE = "Generate responsive image variants";
const MANIFEST = ".vitepress/data/imageVariantsManifest.json";
const OLD_VARIANT = "public/image-variants/old-hero-800.webp";
const NEW_VARIANT = "public/image-variants/new-hero-800.webp";
const SERVER_URL = "https://github.example.test";
const REPOSITORY = "owner/site";
const BRANCH = "feature/$(exit${IFS}1);name";
const TOKEN = "stand-in-value";

type WorkflowStep = {
  id?: string;
  name?: string;
  if?: string;
  uses?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
  run?: string;
};
type WorkflowJob = {
  if?: string;
  needs?: string;
  permissions?: Record<string, string>;
  outputs?: Record<string, string>;
  steps: WorkflowStep[];
};

const workflowSource = readFileSync(
  ".github/workflows/image-variants.yml",
  "utf8",
);
const { jobs } = parse(workflowSource) as {
  jobs: Record<"image-variants" | "commit-variants", WorkflowJob>;
};
const generateJob = jobs["image-variants"];
const commitJob = jobs["commit-variants"];

function findStep(job: WorkflowJob, name: string): WorkflowStep {
  const step = job.steps.find((candidate) => candidate.name === name);
  if (!step) {
    throw new Error(`Step "${name}" not found`);
  }
  return step;
}

const exportStep = findStep(generateJob, "Export variant changes");
const pushStep = findStep(commitJob, "Commit and push variants");

let sandbox: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "image-variants-"));
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

// A clean environment, so nothing from the developer's git config or from a
// surrounding git hook (GIT_DIR) reaches the repositories under test.
function environment(extra: Record<string, string> = {}) {
  return {
    PATH: process.env.PATH ?? "",
    HOME: sandbox,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.test",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.test",
    ...extra,
  };
}

function git(directory: string, ...args: string[]): string {
  const result = spawnSync("git", args, {
    cwd: directory,
    env: environment(),
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout.trim();
}

function writeFile(directory: string, file: string, contents: string) {
  mkdirSync(dirname(join(directory, file)), { recursive: true });
  writeFileSync(join(directory, file), contents);
}

// Runs a step's script the way Actions does (`bash -e`).
function runStep(
  step: WorkflowStep,
  directory: string,
  extra: Record<string, string> = {},
) {
  const outputFile = join(sandbox, "output");
  writeFileSync(outputFile, "");
  const result = spawnSync("bash", ["-e", "-c", step.run ?? ""], {
    cwd: directory,
    env: environment({
      RUNNER_TEMP: sandbox,
      GITHUB_OUTPUT: outputFile,
      ...extra,
    }),
    encoding: "utf8",
  });
  return {
    status: result.status,
    log: `${result.stdout}${result.stderr}`,
    output: readFileSync(outputFile, "utf8").trim(),
  };
}

function createRemote(): string {
  const remote = join(sandbox, "remote.git");
  git(sandbox, "init", "--bare", "--initial-branch", "main", remote);
  const seed = clone(remote, "seed");
  writeFile(seed, OLD_VARIANT, "old");
  writeFile(seed, MANIFEST, "{}\n");
  git(seed, "add", ".");
  git(seed, "commit", "-m", "Seed");
  git(seed, "push", "origin", `HEAD:refs/heads/${BRANCH}`);
  return remote;
}

function clone(remote: string, name: string): string {
  const directory = join(sandbox, name);
  git(sandbox, "clone", remote, directory);
  return directory;
}

function branchCheckout(remote: string, name: string): string {
  const directory = clone(remote, name);
  git(directory, "checkout", BRANCH);
  return directory;
}

// Points the step's push URL at the local bare repository.
function pushEnvironment(remote: string, token = TOKEN) {
  return {
    IMAGE_VARIANTS_TOKEN: token,
    BRANCH,
    COMMIT_MESSAGE,
    GITHUB_SERVER_URL: SERVER_URL,
    GITHUB_REPOSITORY: REPOSITORY,
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `url.${remote}.insteadOf`,
    GIT_CONFIG_VALUE_0: `${SERVER_URL}/${REPOSITORY}.git`,
  };
}

function exportChanges(remote: string) {
  const directory = branchCheckout(remote, "generate");
  rmSync(join(directory, OLD_VARIANT));
  writeFile(directory, NEW_VARIANT, "new\u0000binary");
  writeFile(directory, MANIFEST, '{"new":true}\n');
  writeFile(directory, "package.json", "not a variant");
  return runStep(exportStep, directory);
}

function remoteHead(remote: string): string {
  return git(remote, "rev-parse", `refs/heads/${BRANCH}`);
}

describe("image-variants export and push steps", () => {
  it("pushes the variant changes from a fresh checkout", () => {
    const remote = createRemote();
    expect(exportChanges(remote).output).toBe("changed=true");

    const directory = branchCheckout(remote, "commit");
    const result = runStep(pushStep, directory, pushEnvironment(remote));

    expect(result.status).toBe(0);
    expect(remoteHead(remote)).toBe(git(directory, "rev-parse", "HEAD"));
    expect(git(remote, "log", "-1", "--format=%s", BRANCH)).toBe(
      COMMIT_MESSAGE,
    );
    expect(
      git(
        remote,
        "diff",
        "--name-status",
        "--no-renames",
        `${BRANCH}~1`,
        BRANCH,
      ).split("\n"),
    ).toEqual([`M\t${MANIFEST}`, `A\t${NEW_VARIANT}`, `D\t${OLD_VARIANT}`]);
  });

  it("reports no change and writes no patch when variants are up to date", () => {
    const remote = createRemote();
    const result = runStep(exportStep, branchCheckout(remote, "generate"));

    expect(result.status).toBe(0);
    expect(result.output).toBe("");
    expect(existsSync(join(sandbox, "variants.patch"))).toBe(false);
  });

  it("applies nothing outside the variant paths", () => {
    const remote = createRemote();
    const directory = branchCheckout(remote, "generate");
    writeFile(directory, NEW_VARIANT, "new");
    writeFile(directory, ".github/workflows/injected.yml", "on: push\n");
    git(directory, "add", ".");
    git(
      directory,
      "diff",
      "--cached",
      "--binary",
      `--output=${join(sandbox, "variants.patch")}`,
    );

    const result = runStep(
      pushStep,
      branchCheckout(remote, "commit"),
      pushEnvironment(remote),
    );

    expect(result.status).toBe(0);
    expect(git(remote, "diff", "--name-only", `${BRANCH}~1`, BRANCH)).toBe(
      NEW_VARIANT,
    );
  });

  it("fails naming the secret, and pushes nothing, when it is empty", () => {
    const remote = createRemote();
    exportChanges(remote);
    const head = remoteHead(remote);

    const result = runStep(
      pushStep,
      branchCheckout(remote, "commit"),
      pushEnvironment(remote, ""),
    );

    expect(result.status).not.toBe(0);
    expect(result.log).toContain("IMAGE_VARIANTS_TOKEN");
    expect(remoteHead(remote)).toBe(head);
  });

  it("fails naming the secret when the push is rejected", () => {
    const remote = createRemote();
    exportChanges(remote);
    const head = remoteHead(remote);
    const hook = join(remote, "hooks", "pre-receive");
    writeFileSync(hook, "#!/bin/sh\nexit 1\n");
    chmodSync(hook, 0o755);

    const result = runStep(
      pushStep,
      branchCheckout(remote, "commit"),
      pushEnvironment(remote),
    );

    expect(result.status).not.toBe(0);
    expect(result.log).toContain("IMAGE_VARIANTS_TOKEN may be expired");
    expect(remoteHead(remote)).toBe(head);
  });

  it("gives git the token through its credential helper", () => {
    const helper = pushStep.run?.match(/credential_helper='(.*)'$/m)?.[1];
    const result = spawnSync(
      "git",
      ["-c", `credential.helper=${helper}`, "credential", "fill"],
      {
        cwd: sandbox,
        env: environment({ IMAGE_VARIANTS_TOKEN: TOKEN }),
        input: "protocol=https\nhost=github.example.test\n\n",
        encoding: "utf8",
      },
    );

    expect(result.stdout).toContain("username=x-access-token");
    expect(result.stdout).toContain(`password=${TOKEN}`);
    // The local test remote never asks for credentials, so check that the push
    // is actually given the helper.
    expect(pushStep.run).toContain(
      '-c credential.helper= -c "credential.helper=$credential_helper" \\\n  push ',
    );
  });
});

describe("image-variants workflow", () => {
  it("gives the token to the push step and nothing else", () => {
    expect(workflowSource.match(/secrets\./g)).toHaveLength(1);
    expect(pushStep.env).toEqual({
      IMAGE_VARIANTS_TOKEN: "${{ secrets.IMAGE_VARIANTS_TOKEN }}",
      BRANCH: "${{ github.head_ref || github.ref_name }}",
      COMMIT_MESSAGE,
    });
  });

  it("never interpolates into a script", () => {
    const scripts = [...generateJob.steps, ...commitJob.steps].map(
      (step) => step.run ?? "",
    );
    scripts.forEach((script) => expect(script).not.toContain("${{"));
  });

  it("keeps code from the pull request out of the job holding the token", () => {
    const commands = commitJob.steps.map((step) => step.run ?? "").join("\n");
    expect(commands).not.toMatch(/\b(npm|npx|node)\b/);
  });

  it("grants both jobs read access and persists no git credentials", () => {
    [generateJob, commitJob].forEach((job) => {
      expect(job.permissions).toEqual({ contents: "read" });
      const checkout = job.steps.find((step) =>
        step.uses?.startsWith("actions/checkout@"),
      );
      expect(checkout?.with?.["persist-credentials"]).toBe(false);
    });
  });

  it("starts the commit job only when there is something to commit", () => {
    expect(exportStep.id).toBe("export");
    expect(generateJob.outputs?.changed).toBe(
      "${{ steps.export.outputs.changed }}",
    );
    expect(commitJob.needs).toBe("image-variants");
    expect(commitJob.if).toBe("needs.image-variants.outputs.changed == 'true'");
  });
});
