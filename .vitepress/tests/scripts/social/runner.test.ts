import { describe, expect, it, vi } from "vitest";
import { createReport } from "../../../../scripts/social/report.mjs";
import { runCrossPost } from "../../../../scripts/social/runner.mjs";
import { StateSaveError } from "../../../../scripts/social/stateBranch.mjs";
import { NOW, emptyLedger, makePost } from "./fixtures";

const LIVE = { status: "live", openGraph: {} };
const PLATFORMS = ["bluesky", "x", "linkedin"];
const ENVIRONMENT = { BLUESKY_KEY: "1", X_KEY: "1", LINKEDIN_KEY: "1" };

function makeClient(name: string) {
  const publish = vi.fn(
    async ({ post }: { post: { slug: string } }) =>
      `https://${name}.test/${post.slug}`,
  );
  return {
    credentials: [`${name.toUpperCase()}_KEY`],
    connect: vi.fn(async () => publish),
    publish,
  };
}

function setup(overrides: Record<string, unknown> = {}) {
  const clients = Object.fromEntries(
    PLATFORMS.map((name) => [name, makeClient(name)]),
  );
  const state = {
    read: vi.fn(emptyLedger),
    assertWritable: vi.fn(),
    save: vi.fn(),
  };
  const report = createReport(() => {});
  const options = {
    posts: [makePost("a")],
    state,
    clients,
    report,
    environment: ENVIRONMENT as Record<string, string>,
    dryRun: false,
    now: NOW,
    checkPage: vi.fn(async (): Promise<unknown> => LIVE),
    ...overrides,
  };
  const run = () =>
    runCrossPost(options as unknown as Parameters<typeof runCrossPost>[0]);
  const resultsFor = (platform: string) =>
    report.rows.filter((row) => row.platform === platform);
  return { run, clients, state, report, options, resultsFor };
}

// Keeps the saved ledger between runs, like the state branch does.
function setupRuns(overrides: Record<string, unknown>) {
  const context = setup(overrides);
  let ledger: ReturnType<typeof emptyLedger> = emptyLedger();
  context.state.read.mockImplementation(() => ledger);
  context.state.save.mockImplementation((saved) => {
    ledger = saved;
  });
  const announcedOn = () =>
    Object.fromEntries(
      Object.entries(ledger).map(([platform, entries]) => [
        platform,
        Object.keys(entries),
      ]),
    );
  return { ...context, announcedOn };
}

const numberedPosts = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    makePost(`item-${index}`, {
      date: `2026-12-10T0${index}:00:00.000-08:00`,
    }),
  );

describe("runCrossPost", () => {
  it("announces on every platform and saves after each success", async () => {
    const { run, state, report } = setup();
    await run();
    expect(
      report.rows.map(({ platform, result }) => [platform, result]),
    ).toEqual(PLATFORMS.map((platform) => [platform, "posted"]));
    expect(state.save).toHaveBeenCalledTimes(3);
    const lastLedger = state.save.mock.calls.at(-1)?.[0];
    PLATFORMS.forEach((platform) => {
      expect(lastLedger[platform].a.url).toBe(`https://${platform}.test/a`);
    });
    expect(report.hasFailures()).toBe(false);
  });

  it("posts and saves nothing in a dry run, even without secrets", async () => {
    const { run, clients, state, report } = setup({
      dryRun: true,
      environment: {},
    });
    await run();
    expect(report.rows.map(({ result }) => result)).toEqual(
      PLATFORMS.map(() => "dry run"),
    );
    expect(state.assertWritable).not.toHaveBeenCalled();
    expect(state.save).not.toHaveBeenCalled();
    PLATFORMS.forEach((platform) => {
      expect(clients[platform].connect).not.toHaveBeenCalled();
    });
  });

  it("gives each platform the state branch to store its sign-in", async () => {
    const { run, clients, state } = setup();
    await run();
    expect(clients.x.connect).toHaveBeenCalledWith({
      environment: ENVIRONMENT,
      state,
    });
  });

  it("keeps going when one platform cannot connect", async () => {
    const { run, clients, report, resultsFor } = setup();
    clients.bluesky.connect.mockRejectedValue(new Error("bad password"));
    await run();
    expect(resultsFor("bluesky")).toMatchObject([
      { result: "failed", detail: "bad password" },
    ]);
    expect(resultsFor("x")).toMatchObject([{ result: "posted" }]);
    expect(resultsFor("linkedin")).toMatchObject([{ result: "posted" }]);
    expect(report.hasFailures()).toBe(true);
  });

  it("does not record or skip past a post the platform rejected", async () => {
    const { run, clients, state } = setup({ posts: numberedPosts(2) });
    clients.bluesky.publish.mockRejectedValueOnce(new Error("HTTP 500"));
    await run();
    const lastLedger = state.save.mock.calls.at(-1)?.[0];
    expect(clients.bluesky.publish).toHaveBeenCalledTimes(1);
    expect(Object.keys(lastLedger.bluesky)).toEqual([]);
    expect(Object.keys(lastLedger.x)).toEqual(["item-0"]);
  });

  it("stops everything when state cannot be saved", async () => {
    const { run, clients, state, resultsFor } = setup({
      posts: numberedPosts(2),
    });
    state.save.mockImplementation(() => {
      throw new StateSaveError("push rejected");
    });
    await expect(run()).rejects.toThrow("push rejected");
    expect(clients.bluesky.publish).toHaveBeenCalledTimes(1);
    expect(clients.x.publish).not.toHaveBeenCalled();
    expect(resultsFor("bluesky")).toMatchObject([
      { slug: "item-0", result: "posted" },
    ]);
  });

  it("announces nothing when the state branch is not writable", async () => {
    const { run, clients, state } = setup();
    state.assertWritable.mockImplementation(() => {
      throw new StateSaveError("no access");
    });
    await expect(run()).rejects.toThrow("no access");
    expect(clients.bluesky.connect).not.toHaveBeenCalled();
  });

  it("announces one post everywhere each run, oldest first", async () => {
    const { run, announcedOn } = setupRuns({ posts: numberedPosts(3) });
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0"],
      x: ["item-0"],
      linkedin: ["item-0"],
    });
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0", "item-1"],
      x: ["item-0", "item-1"],
      linkedin: ["item-0", "item-1"],
    });
  });

  it("leaves a platform out of the run when the post's topic is not for it", async () => {
    const [first, second] = numberedPosts(2);
    const { run, announcedOn } = setupRuns({
      posts: [{ ...first, topic: "finance" }, second],
    });
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0"],
      x: ["item-0"],
      linkedin: [],
    });
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0", "item-1"],
      x: ["item-0", "item-1"],
      linkedin: ["item-1"],
    });
  });

  it("retries a post only where it failed before moving on", async () => {
    const { run, clients, announcedOn } = setupRuns({
      posts: numberedPosts(2),
    });
    clients.x.publish.mockRejectedValueOnce(new Error("HTTP 500"));
    await run();
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0"],
      x: ["item-0"],
      linkedin: ["item-0"],
    });
  });

  it("does not let a platform that keeps failing hold up the others", async () => {
    const { run, clients, announcedOn } = setupRuns({
      posts: numberedPosts(3),
    });
    clients.linkedin.connect.mockRejectedValue(new Error("token expired"));
    await run();
    await run();
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0", "item-1", "item-2"],
      x: ["item-0", "item-1", "item-2"],
      linkedin: [],
    });
    expect(clients.linkedin.connect).toHaveBeenCalledTimes(3);
  });

  it("does not wait for a platform that has no secrets", async () => {
    const { run, announcedOn } = setupRuns({
      posts: numberedPosts(2),
      environment: { BLUESKY_KEY: "1", X_KEY: "1" },
    });
    await run();
    await run();
    expect(announcedOn()).toEqual({
      bluesky: ["item-0", "item-1"],
      x: ["item-0", "item-1"],
      linkedin: [],
    });
  });

  it("previews only the next post in a dry run", async () => {
    const { run, report } = setup({ posts: numberedPosts(3), dryRun: true });
    await run();
    expect(report.rows.map(({ slug }) => slug)).toEqual(
      PLATFORMS.map(() => "item-0"),
    );
  });

  it("silently passes over a 404 to the next live post", async () => {
    const offline = new Set(["item-0", "item-1"]);
    const checkPage = vi.fn(async (url: string) =>
      offline.has(url.split("/").at(-1) ?? "") ? { status: "not live" } : LIVE,
    );
    const { run, clients, report } = setup({
      posts: numberedPosts(7),
      checkPage,
    });
    await run();
    expect(report.rows.map(({ slug, result }) => [slug, result])).toEqual(
      PLATFORMS.map(() => ["item-2", "posted"]),
    );
    expect(clients.x.publish).toHaveBeenCalledTimes(1);
    expect(checkPage).toHaveBeenCalledTimes(3);
  });

  it("warns without failing when the live check errors", async () => {
    const { run, clients, report } = setup({
      checkPage: vi.fn(async () => ({ status: "error", reason: "HTTP 503" })),
    });
    await run();
    expect(clients.x.publish).not.toHaveBeenCalled();
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toMatchObject({
      platform: "all",
      result: "warning",
    });
    expect(report.rows[0].detail).toContain("HTTP 503");
    expect(report.hasFailures()).toBe(false);
  });

  it("warns when a platform has no secrets and fails when some are missing", async () => {
    const { run, clients, resultsFor } = setup({
      environment: { X_KEY: "1", LINKEDIN_KEY: "1" },
    });
    clients.x.credentials.push("X_SECRET");
    await run();
    expect(resultsFor("bluesky")).toMatchObject([{ result: "warning" }]);
    expect(resultsFor("x")).toMatchObject([
      { result: "failed", detail: "Missing secrets: X_SECRET" },
    ]);
    expect(resultsFor("linkedin")).toMatchObject([{ result: "posted" }]);
  });
});

describe("createReport", () => {
  it("renders a table and escapes cell breakers", () => {
    const report = createReport(() => {});
    report.add({
      platform: "x",
      slug: "a",
      result: "failed",
      detail: "a|b\nc",
    });
    expect(report.toMarkdown()).toContain("| x | a | failed | a\\|b c |");
  });

  it("says so when there is nothing to announce", () => {
    expect(createReport(() => {}).toMarkdown()).toContain(
      "Nothing new to announce",
    );
  });
});
