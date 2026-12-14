import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  mergeLedgers,
  parseLedger,
  readLedger,
  recordPosted,
  writeLedger,
} from "../../../../scripts/social/ledger.mjs";
import {
  StateSaveError,
  openStateBranch,
} from "../../../../scripts/social/stateBranch.mjs";
import { emptyLedger } from "./fixtures";

const entry = (url: string) => ({ url, postedAt: "2026-12-12T17:00:00.000Z" });

describe("parseLedger", () => {
  it.each([
    ["an empty object", "{}"],
    ["a missing platform", '{"bluesky":{},"x":{}}'],
    ["a platform that is a list", '{"bluesky":{},"x":[],"linkedin":{}}'],
    ["null", "null"],
    ["invalid JSON", "{"],
  ])("throws on %s instead of treating it as never posted", (_label, json) => {
    expect(() => parseLedger(json)).toThrow();
  });
});

describe("mergeLedgers", () => {
  it("keeps entries from both sides", () => {
    const saved = { ...emptyLedger(), x: { a: entry("saved") } };
    const local = { ...emptyLedger(), x: { b: entry("local") } };
    expect(mergeLedgers(saved, local).x).toEqual({
      a: entry("saved"),
      b: entry("local"),
    });
  });

  it("prefers the saved entry on a conflict", () => {
    const saved = { ...emptyLedger(), x: { a: entry("saved") } };
    const local = { ...emptyLedger(), x: { a: entry("local") } };
    expect(mergeLedgers(saved, local).x.a).toEqual(entry("saved"));
  });
});

describe("recordPosted", () => {
  it("adds the entry without touching the original or other platforms", () => {
    const ledger = emptyLedger();
    const updated = recordPosted(ledger, "x", "a", entry("new"));
    expect(updated).toEqual({ ...emptyLedger(), x: { a: entry("new") } });
    expect(ledger).toEqual(emptyLedger());
  });
});

describe("openStateBranch", () => {
  let root: string;
  let remote: string;

  const git = (directory: string, ...parameters: string[]) =>
    execFileSync("git", ["-C", directory, ...parameters], {
      encoding: "utf8",
      stdio: "pipe",
    });

  function clone(name: string) {
    const directory = join(root, name);
    git(root, "clone", "--quiet", "--branch", "social-state", remote, name);
    return directory;
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "social-state-test-"));
    remote = join(root, "remote.git");
    const seed = join(root, "seed");
    git(root, "init", "--quiet", "--bare", "-b", "social-state", remote);
    git(root, "init", "--quiet", "-b", "social-state", seed);
    writeLedger(join(seed, "posted.json"), emptyLedger());
    git(seed, "add", "posted.json");
    git(
      seed,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "--quiet",
      "-m",
      "Seed",
    );
    git(seed, "push", "--quiet", remote, "HEAD:social-state");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const readRemote = (name: string) =>
    readLedger(join(clone(name), "posted.json"));

  it("pushes each save to the remote branch", () => {
    const state = openStateBranch(clone("run"));
    state.assertWritable();
    const first = recordPosted(state.read(), "x", "a", entry("1"));
    state.save(first, "Record a");
    expect(readRemote("after-first").x).toEqual({ a: entry("1") });

    state.save(recordPosted(first, "bluesky", "a", entry("2")), "Record a");
    expect(readRemote("after-second")).toEqual({
      ...emptyLedger(),
      x: { a: entry("1") },
      bluesky: { a: entry("2") },
    });
  });

  it("keeps an entry someone else pushed during the run", () => {
    const state = openStateBranch(clone("run"));
    const other = openStateBranch(clone("other"));
    const ledger = state.read();
    other.save(recordPosted(ledger, "linkedin", "b", entry("b")), "Other");
    state.save(recordPosted(ledger, "x", "a", entry("a")), "Record a");
    expect(readRemote("after")).toEqual({
      ...emptyLedger(),
      x: { a: entry("a") },
      linkedin: { b: entry("b") },
    });
  });

  it("saves another file and keeps its newest copy when the ledger is saved", () => {
    const state = openStateBranch(clone("run"));
    const helper = openStateBranch(clone("helper"));
    state.saveFile("x-token.json", "first", "Renew");
    expect(state.readFile("x-token.json")).toBe("first");
    helper.saveFile("x-token.json", "newest", "Sign in again");
    state.save(recordPosted(state.read(), "x", "a", entry("a")), "Record a");

    const after = openStateBranch(clone("after"));
    expect(after.readFile("x-token.json")).toBe("newest");
    expect(after.read().x).toEqual({ a: entry("a") });
  });

  it("accepts a save that already reached the remote", () => {
    const state = openStateBranch(clone("run"));
    const ledger = recordPosted(state.read(), "x", "a", entry("a"));
    state.save(ledger, "Record a");
    expect(() => state.save(ledger, "Record a")).not.toThrow();
  });

  it("throws StateSaveError when the remote cannot be reached", () => {
    const state = openStateBranch(clone("run"));
    const ledger = state.read();
    rmSync(remote, { recursive: true });
    expect(() => state.assertWritable()).toThrow(StateSaveError);
    expect(() => state.save(ledger, "Record a")).toThrow(StateSaveError);
  });
});
