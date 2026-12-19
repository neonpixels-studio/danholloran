// One-time setup: builds posted.json from the Obsidian logs and, with --push,
// creates the social-state branch. See README.md.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { LEDGER_FILE, PLATFORMS, STATE_BRANCH } from "./config.mjs";
import { writeLedger } from "./ledger.mjs";
import { loadPosts, selectUnposted } from "./posts.mjs";
import { LOG_FILES, buildSeedLedger, parseLog } from "./seed.mjs";

const { values: options } = parseArgs({
  options: {
    "logs-dir": { type: "string" },
    push: { type: "boolean", default: false },
  },
});

if (!options["logs-dir"]) {
  throw new Error(
    "Pass --logs-dir with the folder holding the three log files.",
  );
}

function git(directory, ...parameters) {
  return execFileSync("git", ["-C", directory, ...parameters], {
    encoding: "utf8",
  }).trim();
}

function assertBranchIsNew(remoteUrl) {
  if (git(".", "ls-remote", "--heads", remoteUrl, STATE_BRANCH)) {
    throw new Error(
      `${STATE_BRANCH} already exists on the remote. Refusing to replace live state.`,
    );
  }
}

// Commits from an empty repository, so the branch shares no history with main
// and this checkout is never touched.
function pushStateBranch(directory) {
  const remoteUrl = git(".", "remote", "get-url", "origin");
  assertBranchIsNew(remoteUrl);
  git(directory, "init", "--quiet", "--initial-branch", STATE_BRANCH);
  git(directory, "add", LEDGER_FILE);
  git(directory, "commit", "--quiet", "-m", "Seed the posted ledger");
  git(
    directory,
    "push",
    "--quiet",
    remoteUrl,
    `HEAD:refs/heads/${STATE_BRANCH}`,
  );
}

function readLogs(directory) {
  const entries = PLATFORMS.map((platform) => [
    platform,
    parseLog(readFileSync(join(directory, LOG_FILES[platform]), "utf8")),
  ]);
  return Object.fromEntries(entries);
}

const posts = loadPosts();
const logs = readLogs(options["logs-dir"]);
const ledger = buildSeedLedger({ posts, logs });
const directory = mkdtempSync(join(tmpdir(), "social-state-"));
writeLedger(join(directory, LEDGER_FILE), ledger);

PLATFORMS.forEach((platform) => {
  const unposted = selectUnposted({
    posts,
    ledger,
    platforms: [platform],
    now: Date.now(),
  });
  console.log(
    `${platform}: ${Object.keys(logs[platform]).length} from the log, ${Object.keys(ledger[platform]).length} recorded in total`,
  );
  console.log(
    `  left to announce: ${unposted.map(({ slug }) => slug).join(", ") || "none"}`,
  );
});
console.log(`Wrote ${join(directory, LEDGER_FILE)}`);

if (options.push) {
  pushStateBranch(directory);
  console.log(`Pushed ${STATE_BRANCH}.`);
}
