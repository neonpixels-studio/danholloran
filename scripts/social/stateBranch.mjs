import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { LEDGER_FILE, STATE_BRANCH } from "./config.mjs";
import {
  mergeLedgers,
  parseLedger,
  readLedger,
  serializeLedger,
  writeLedger,
} from "./ledger.mjs";

const MAX_PUSH_ATTEMPTS = 3;
const REMOTE_REF = `refs/remotes/origin/${STATE_BRANCH}`;
const COMMIT_IDENTITY = [
  "-c",
  "user.name=github-actions[bot]",
  "-c",
  "user.email=41898282+github-actions[bot]@users.noreply.github.com",
];

export class StateSaveError extends Error {}

// The checkout of the social-state branch that holds posted.json.
export function openStateBranch(directory) {
  const ledgerPath = join(directory, LEDGER_FILE);
  const git = (...parameters) =>
    execFileSync("git", ["-C", directory, ...parameters], {
      encoding: "utf8",
      stdio: "pipe",
    });

  function commitAndPush(ledger, message) {
    git(
      "fetch",
      "--quiet",
      "origin",
      `+refs/heads/${STATE_BRANCH}:${REMOTE_REF}`,
    );
    const saved = parseLedger(git("show", `${REMOTE_REF}:${LEDGER_FILE}`));
    const merged = mergeLedgers(saved, ledger);
    git("reset", "--quiet", "--soft", REMOTE_REF);
    writeLedger(ledgerPath, merged);
    // An earlier attempt can land on the remote and still report an error.
    if (serializeLedger(merged) === serializeLedger(saved)) {
      return;
    }
    git("add", LEDGER_FILE);
    git(...COMMIT_IDENTITY, "commit", "--quiet", "-m", message);
    git("push", "--quiet", "origin", `HEAD:refs/heads/${STATE_BRANCH}`);
  }

  return {
    read: () => readLedger(ledgerPath),

    // Run before announcing anything, so a permissions problem stops the run
    // while there is still nothing to lose track of.
    assertWritable() {
      try {
        git(
          "push",
          "--dry-run",
          "--quiet",
          "origin",
          `HEAD:refs/heads/${STATE_BRANCH}`,
        );
      } catch (error) {
        throw new StateSaveError(
          `Cannot push to ${STATE_BRANCH}, so nothing was announced: ${error.message}`,
          { cause: error },
        );
      }
    },

    save(ledger, message) {
      let lastError;
      for (let attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt++) {
        try {
          commitAndPush(ledger, message);
          return;
        } catch (error) {
          lastError = error;
        }
      }
      throw new StateSaveError(
        `Could not save the ledger to ${STATE_BRANCH}: ${lastError.message}`,
        { cause: lastError },
      );
    },
  };
}
