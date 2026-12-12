import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { blueskyPlatform } from "../../../scripts/social/platforms/bluesky.mjs";
import { linkedinPlatform } from "../../../scripts/social/platforms/linkedin.mjs";
import { xPlatform } from "../../../scripts/social/platforms/x.mjs";

const workflow = parse(
  readFileSync(".github/workflows/social-cross-post.yml", "utf8"),
);
const job = workflow.jobs["cross-post"];

type Step = {
  name?: string;
  uses?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
};
const stepIndex = (name: string) =>
  job.steps.findIndex((step: Step) => step.name === name);

describe("social-cross-post workflow", () => {
  it("runs daily in Pacific daytime and defaults manual runs to dry", () => {
    expect(workflow.on.schedule).toEqual([
      { cron: "17 9 * * *", timezone: "America/Los_Angeles" },
    ]);
    expect(workflow.on.workflow_dispatch.inputs.dry_run).toMatchObject({
      type: "boolean",
      default: true,
    });
  });

  it("never overlaps or cancels a run", () => {
    expect(workflow.concurrency).toEqual({
      group: "social-cross-post",
      "cancel-in-progress": false,
    });
  });

  it("only lets main post for real", () => {
    expect(job.if).toBe("github.ref == 'refs/heads/main' || inputs.dry_run");
  });

  it("installs packages before the write token is on disk", () => {
    const checkout = stepIndex("Check out the posted ledger");
    expect(stepIndex("Install dependencies")).toBeLessThan(checkout);
    expect(job.steps[0].with["persist-credentials"]).toBe(false);
    expect(job.steps[checkout].with).toMatchObject({
      ref: "social-state",
      path: "social-state",
    });
  });

  it("passes every credential the platforms read", () => {
    const { env } = job.steps[stepIndex("Announce new posts")];
    const names = [blueskyPlatform, xPlatform, linkedinPlatform].flatMap(
      ({ credentials }) => credentials,
    );
    expect(env).toEqual(
      Object.fromEntries(
        names.map((name) => [name, `\${{ secrets.${name} }}`]),
      ),
    );
  });
});
