import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../theme/utils/gitLastModified", () => ({
  gitLastModified: vi.fn(),
}));

import { join } from "path";
import { POSTS_DIR } from "../../theme/utils/loadPublishedPosts";
import { gitLastModified } from "../../theme/utils/gitLastModified";
import { resolvePostDates, updatedDateFor } from "../../theme/utils/postDates";

const mockGitLastModified = vi.mocked(gitLastModified);

beforeEach(() => {
  vi.clearAllMocks();
  mockGitLastModified.mockReturnValue(null);
});

describe("resolvePostDates", () => {
  it("returns null without a usable publish date", () => {
    expect(resolvePostDates({}, "a")).toBeNull();
    expect(resolvePostDates({ date: "not a date" }, "a")).toBeNull();
  });

  it("prefers frontmatter dateModified over git", () => {
    mockGitLastModified.mockReturnValue(new Date("2024-09-10T00:00:00.000Z"));

    expect(
      resolvePostDates({ date: "2024-03-01", dateModified: "2024-06-15" }, "a"),
    ).toEqual({ published: "2024-03-01", modified: "2024-06-15" });
  });

  it("uses the git date when frontmatter has no dateModified", () => {
    mockGitLastModified.mockReturnValue(new Date("2024-09-10T00:00:00.000Z"));

    expect(resolvePostDates({ date: "2024-03-01" }, "a")).toEqual({
      published: "2024-03-01",
      modified: "2024-09-10T00:00:00.000Z",
    });
    expect(mockGitLastModified).toHaveBeenCalledWith(join(POSTS_DIR, "a.md"));
  });

  it("rejects non-ISO date strings", () => {
    expect(resolvePostDates({ date: "March 1, 2024" }, "a")).toBeNull();
  });

  it("rejects impossible calendar dates", () => {
    expect(resolvePostDates({ date: "2024-02-30" }, "a")).toBeNull();
    expect(resolvePostDates({ date: "2024-02-30T10:00:00Z" }, "a")).toBeNull();
  });

  it("accepts datetimes with an offset and rejects ones without", () => {
    expect(
      resolvePostDates({ date: "2024-03-01T10:00:00+02:00" }, "a"),
    ).toEqual({
      published: "2024-03-01T10:00:00+02:00",
      modified: "2024-03-01T10:00:00+02:00",
    });
    expect(resolvePostDates({ date: "2024-03-01T10:00Z" }, "a")).not.toBeNull();
    expect(resolvePostDates({ date: "2024-03-01T10:00:00" }, "a")).toBeNull();
  });

  it("clamps a frontmatter dateModified earlier than the publish date", () => {
    expect(
      resolvePostDates({ date: "2024-03-01", dateModified: "2023-01-01" }, "a")
        ?.modified,
    ).toBe("2024-03-01");
  });

  it("ignores an unparseable frontmatter dateModified in favor of git", () => {
    mockGitLastModified.mockReturnValue(new Date("2024-09-10T00:00:00.000Z"));

    expect(
      resolvePostDates({ date: "2024-03-01", dateModified: "garbage" }, "a")
        ?.modified,
    ).toBe("2024-09-10T00:00:00.000Z");
  });

  it("falls back to the publish date when git is unavailable (shallow clone)", () => {
    expect(resolvePostDates({ date: "2024-03-01" }, "a")).toEqual({
      published: "2024-03-01",
      modified: "2024-03-01",
    });
  });

  it("never returns a modified date earlier than the publish date", () => {
    mockGitLastModified.mockReturnValue(new Date("2023-01-01T00:00:00.000Z"));

    expect(resolvePostDates({ date: "2024-03-01" }, "a")?.modified).toBe(
      "2024-03-01",
    );
  });

  it("normalizes YAML Date objects to ISO strings", () => {
    expect(
      resolvePostDates({ date: new Date("2024-03-01T00:00:00.000Z") }, "a"),
    ).toEqual({
      published: "2024-03-01T00:00:00.000Z",
      modified: "2024-03-01T00:00:00.000Z",
    });
  });
});

describe("updatedDateFor", () => {
  it("is null when there is no modified date", () => {
    expect(updatedDateFor({ date: "2024-03-01" }, "a")).toBeNull();
  });

  it("is null without a usable publish date", () => {
    expect(updatedDateFor({ dateModified: "2024-06-15" }, "a")).toBeNull();
  });

  it("is null when the post was modified on its publish day", () => {
    expect(
      updatedDateFor(
        {
          date: "2024-03-01T08:00:00.000Z",
          dateModified: "2024-03-01T20:00:00.000Z",
        },
        "a",
      ),
    ).toBeNull();
  });

  it("is null when the modified date is earlier than the publish date", () => {
    expect(
      updatedDateFor({ date: "2024-03-01", dateModified: "2024-01-01" }, "a"),
    ).toBeNull();
  });

  it("returns the same modified value resolvePostDates gives for a later day", () => {
    mockGitLastModified.mockReturnValue(new Date("2024-09-10T00:00:00.000Z"));
    const data = { date: "2024-03-01" };

    expect(updatedDateFor(data, "a")).toBe("2024-09-10T00:00:00.000Z");
    expect(updatedDateFor(data, "a")).toBe(
      resolvePostDates(data, "a")?.modified,
    );
  });

  it("compares days in UTC, matching the rendered date", () => {
    expect(
      updatedDateFor(
        {
          date: "2024-03-01T23:30:00-08:00",
          dateModified: "2024-03-02T10:00:00.000Z",
        },
        "a",
      ),
    ).toBeNull();
    expect(
      updatedDateFor(
        { date: "2024-03-01T23:30:00Z", dateModified: "2024-03-02T00:30:00Z" },
        "a",
      ),
    ).toBe("2024-03-02T00:30:00Z");
  });
});
