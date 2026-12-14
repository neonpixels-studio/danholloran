import { appendFileSync } from "node:fs";
import { PLATFORM, RESULT } from "./config.mjs";
import { blueskyPlatform } from "./platforms/bluesky.mjs";
import { linkedinPlatform } from "./platforms/linkedin.mjs";
import { xPlatform } from "./platforms/x.mjs";
import { loadPosts } from "./posts.mjs";
import { createReport } from "./report.mjs";
import { runCrossPost } from "./runner.mjs";
import { openStateBranch } from "./stateBranch.mjs";

const DEFAULT_STATE_DIRECTORY = "social-state";

const environment = process.env;
// Anything other than an explicit "false" is a dry run, so running this by hand
// never posts by accident.
const dryRun = environment.DRY_RUN !== "false";
const report = createReport();

try {
  await runCrossPost({
    posts: loadPosts(),
    state: openStateBranch(
      environment.SOCIAL_STATE_DIR ?? DEFAULT_STATE_DIRECTORY,
    ),
    clients: {
      [PLATFORM.BLUESKY]: blueskyPlatform,
      [PLATFORM.X]: xPlatform,
      [PLATFORM.LINKEDIN]: linkedinPlatform,
    },
    report,
    environment,
    dryRun,
  });
} catch (error) {
  report.add({ platform: "run", result: RESULT.FAILED, detail: error.message });
}

if (environment.GITHUB_STEP_SUMMARY) {
  appendFileSync(environment.GITHUB_STEP_SUMMARY, report.toMarkdown());
}
process.exitCode = report.hasFailures() ? 1 : 0;
