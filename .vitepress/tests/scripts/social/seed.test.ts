import { describe, expect, it } from "vitest";
import {
  buildSeedLedger,
  parseLog,
  parseLogDate,
} from "../../../../scripts/social/seed.mjs";
import { makePost } from "./fixtures";

const LOG = `---
collection: danholloran.me
---
## Posted

| title | slug | tweet_url | date_posted |
| ----- | ---- | --------- | ----------- |
| [A \\| B](https://x.com/1) | with-link | https://x.com/1 | May 27th, 2026 |
| [C](https://x.com/2) | without-link | manually posted | December 1st, 2026 |
^postedTable
`;

describe("parseLog", () => {
  it("reads slugs, links and dates, including escaped pipes", () => {
    expect(parseLog(LOG)).toEqual({
      "with-link": {
        url: "https://x.com/1",
        postedAt: "2026-05-27T07:00:00.000Z",
      },
      "without-link": { url: null, postedAt: "2026-12-01T08:00:00.000Z" },
    });
  });

  it("throws on a malformed row instead of dropping it", () => {
    expect(() => parseLog(`${LOG}| only | two |`)).toThrow(
      "Unreadable log row",
    );
  });

  it.each(["2026-05-27", "Smarch 3rd, 2026", "February 31st, 2026"])(
    "throws on the date %j",
    (text) => {
      expect(() => parseLogDate(text)).toThrow("Unreadable date_posted");
    },
  );
});

describe("buildSeedLedger", () => {
  const skipped = { url: null, postedAt: null };
  const posts = [
    makePost("logged", { date: "2026-12-01" }),
    makePost("gap", { date: "2026-12-09T23:59:59.999-08:00" }),
    makePost("new", { date: "2026-12-10T00:00:00.000-08:00" }),
  ];
  const logged = { url: "https://x.com/1", postedAt: "2026-12-01T08:00:00Z" };
  const logs = { bluesky: {}, x: { logged }, linkedin: {} };
  const ledger = buildSeedLedger({ posts, logs });

  it("keeps logged links and fills older gaps on every platform", () => {
    expect(ledger.x).toEqual({ logged, gap: skipped });
    expect(ledger.bluesky).toEqual({ logged: skipped, gap: skipped });
    expect(ledger.linkedin).toEqual({ logged: skipped, gap: skipped });
  });
});
