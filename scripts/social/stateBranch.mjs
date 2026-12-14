import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LEDGER_FILE, STATE_BRANCH } from "./config.mjs";
import {
  mergeLedgers,
  parseLedger,
  readLedger,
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

  // Also resets the index, so a commit only ever changes the file being saved
  // and cannot put back an old copy of the other one.
  function syncWithRemote() {
    git(
      "fetch",
      "--quiet",
      "origin",
      `+refs/heads/${STATE_BRANCH}:${REMOTE_REF}`,
    );
    git("reset", "--quiet", "--mixed", REMOTE_REF);
  }

  function commitAndPush(file, message) {
    git("add", file);
    // An earlier attempt can land on the remote and still report an error.
    if (!git("diff", "--cached", "--name-only")) {
      return;
    }
    git(...COMMIT_IDENTITY, "commit", "--quiet", "-m", message);
    git("push", "--quiet", "origin", `HEAD:refs/heads/${STATE_BRANCH}`);
  }

  function saveWithRetries(file, message, write) {
    let lastError;
    for (let attempt = 1; attempt <= MAX_PUSH_ATTEMPTS; attempt++) {
      try {
        syncWithRemote();
        write();
        commitAndPush(file, message);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    throw new StateSaveError(
      `Could not save ${file} to ${STATE_BRANCH}: ${lastError.message}`,
      { cause: lastError },
    );
  }

  return {
    read: () => readLedger(ledgerPath),

    readFile: (file) => readFileSync(join(directory, file), "utf8"),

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
      saveWithRetries(LEDGER_FILE, message, () => {
        const saved = parseLedger(git("show", `${REMOTE_REF}:${LEDGER_FILE}`));
        writeLedger(ledgerPath, mergeLedgers(saved, ledger));
      });
    },

    // Replaces the whole file. Only the ledger has entries worth merging.
    saveFile(file, contents, message) {
      saveWithRetries(file, message, () => {
        writeFileSync(join(directory, file), contents);
      });
    },
  };
}
