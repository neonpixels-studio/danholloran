import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { getExperienceLength } from "../../data/resume";
import {
  assertResumePdfUpToDate,
  checkResumeSyncConsistency,
  currentExperienceYears,
  fingerprintFile,
  fingerprintResumeSources,
  isForceRequested,
  isResumePdfUpToDate,
  markResumePdfSynced,
  renderedExperienceYears,
  writeResumePdfManifest,
  DEFAULT_RESUME_PDF_MANIFEST_PATHS,
  type ResumePdfManifestPaths,
} from "../../theme/utils/resumePdfManifest";

function requireHash(path: string): string {
  const hash = fingerprintFile(path);
  if (hash === null) {
    throw new Error(`expected ${path} to exist in this test fixture`);
  }
  return hash;
}

// Mid-year, so local time and UTC agree on the year in every timezone.
const FIXED_NOW = new Date("2026-06-15T12:00:00Z");

describe("resumePdfManifest", () => {
  let paths: ResumePdfManifestPaths;
  let tempDir = "";

  beforeEach(() => {
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    if (!tempDir) {
      return;
    }
    rmSync(tempDir, { recursive: true, force: true });
    tempDir = "";
  });

  // A minimal three-file "resume source set" fixture, standing in for the
  // real resume.ts + skills.ts + ... list so tests don't depend on the real
  // data files' contents.
  function setUp(
    sourceContents: string[] = ["resume-v1", "skills-v1", "location-v1"],
    pdfContents = "fake-pdf-bytes",
  ): void {
    tempDir = mkdtempSync(join(tmpdir(), "resume-pdf-manifest-"));
    const resumeSourcePaths = sourceContents.map((contents, index) => {
      const path = join(tempDir, `source-${index}.txt`);
      writeFileSync(path, contents);
      return path;
    });
    const pdfPath = join(tempDir, "resume.pdf");
    writeFileSync(pdfPath, pdfContents);
    paths = {
      resumeSourcePaths,
      pdfPath,
      manifestPath: join(tempDir, "resumePdfManifest.json"),
    };
  }

  // Simulates `npm run resume:pdf:sync` recording the current state, as if
  // a human had just re-exported the PDF for the data on disk right now.
  function recordCurrentStateAsSynced(
    exportedExperienceYears = currentExperienceYears(),
  ): void {
    const resumeHash = fingerprintResumeSources(paths.resumeSourcePaths);
    if (resumeHash === null) {
      throw new Error("expected every resume source fixture file to exist");
    }
    writeResumePdfManifest(paths.manifestPath, {
      resumeHash,
      pdfHash: requireHash(paths.pdfPath),
      exportedExperienceYears,
    });
  }

  describe("isResumePdfUpToDate / assertResumePdfUpToDate", () => {
    it("reports out of date and throws a fix-it message when no marker has ever been recorded", () => {
      setUp();

      expect(isResumePdfUpToDate(paths)).toBe(false);
      expect(() => assertResumePdfUpToDate(paths)).toThrow(
        /resume-pdf-export.*resume:pdf:sync/s,
      );
    });

    it("reports up to date right after the marker is recorded", () => {
      setUp();
      recordCurrentStateAsSynced();

      expect(isResumePdfUpToDate(paths)).toBe(true);
      expect(() => assertResumePdfUpToDate(paths)).not.toThrow();
    });

    it("fails loud when any resume source file changes without a matching marker update", () => {
      setUp();
      recordCurrentStateAsSynced();

      // Edit one of the resume source files (e.g. skills.ts) without
      // re-running the PDF export.
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");

      expect(isResumePdfUpToDate(paths)).toBe(false);
      expect(() => assertResumePdfUpToDate(paths)).toThrow(/out of sync/);
    });

    it("fails loud when the PDF changes (or is regenerated) without a marker update", () => {
      setUp();
      recordCurrentStateAsSynced();

      // The PDF was re-exported (or corrupted) but nobody ran the sync script.
      writeFileSync(paths.pdfPath, "different-pdf-bytes");

      expect(isResumePdfUpToDate(paths)).toBe(false);
    });

    it("fails loud when the PDF is missing entirely", () => {
      setUp();
      recordCurrentStateAsSynced();
      rmSync(paths.pdfPath);

      expect(isResumePdfUpToDate(paths)).toBe(false);
      expect(() => assertResumePdfUpToDate(paths)).toThrow(/out of sync/);
    });

    it("fails loud when a resume source file is missing", () => {
      setUp();
      recordCurrentStateAsSynced();
      rmSync(paths.resumeSourcePaths[0]);

      expect(isResumePdfUpToDate(paths)).toBe(false);
      expect(() => assertResumePdfUpToDate(paths)).toThrow(/out of sync/);
    });

    function spyOnWarn() {
      return vi.spyOn(console, "warn").mockImplementation(() => {});
    }

    it("does not warn when the recorded years of experience match", () => {
      setUp();
      recordCurrentStateAsSynced();
      const warn = spyOnWarn();

      assertResumePdfUpToDate(paths);

      expect(warn).not.toHaveBeenCalled();
    });

    it("passes with a warning when only the years of experience are stale", () => {
      setUp();
      // A marker recorded before a New Year's Day rollover: every file is
      // untouched, only the computed years-of-experience changed.
      recordCurrentStateAsSynced(currentExperienceYears() - 1);
      const warn = spyOnWarn();

      expect(isResumePdfUpToDate(paths)).toBe(true);
      expect(() => assertResumePdfUpToDate(paths)).not.toThrow();
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(
          /13 years of experience, but the current UTC year gives 14.*resume-pdf-export.*resume:pdf:sync/s,
        ),
      );
    });

    it("still fails on a resume source change after the rollover", () => {
      setUp();
      recordCurrentStateAsSynced();
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");
      vi.setSystemTime(new Date("2027-06-15T12:00:00Z"));

      expect(() => assertResumePdfUpToDate(paths)).toThrow(/out of sync/);
    });

    it("fails when a content hash and the years of experience are both stale", () => {
      setUp();
      recordCurrentStateAsSynced(currentExperienceYears() - 1);
      writeFileSync(paths.pdfPath, "different-pdf-bytes");

      expect(isResumePdfUpToDate(paths)).toBe(false);
      expect(() => assertResumePdfUpToDate(paths)).toThrow(/out of sync/);
    });

    it("stays up to date when resume sources and the PDF are rewritten with identical content", () => {
      setUp();
      recordCurrentStateAsSynced();

      // Same bytes, different write (e.g. a checkout that touches mtime but
      // not content) must not be flagged as drift.
      writeFileSync(paths.resumeSourcePaths[0], "resume-v1");
      writeFileSync(paths.pdfPath, "fake-pdf-bytes");

      expect(isResumePdfUpToDate(paths)).toBe(true);
    });

    it("treats malformed manifest JSON as out of date rather than crashing", () => {
      setUp();
      writeFileSync(paths.manifestPath, "<<<<<<< HEAD\nnot json\n=======\n");

      expect(isResumePdfUpToDate(paths)).toBe(false);
      expect(() => assertResumePdfUpToDate(paths)).toThrow(/out of sync/);
    });

    it("treats a manifest with the wrong shape as out of date rather than trusting it", () => {
      setUp();
      // Valid JSON, wrong shape (e.g. a hand-edit or a schema change).
      writeFileSync(paths.manifestPath, JSON.stringify({ resumeHash: 123 }));

      expect(isResumePdfUpToDate(paths)).toBe(false);
    });

    // The real gate: this is what actually protects main, since it runs
    // against the committed resume sources and PDF via `npm run test:ci` in
    // CI (GitHub Actions doesn't run `npm run build`, so the build-time
    // check in checkResumePdfSynced.ts alone would never enforce this on a
    // PR).
    it("keeps the committed resumePdfManifest.json in sync with the committed resume data and PDF", () => {
      expect(isResumePdfUpToDate(DEFAULT_RESUME_PDF_MANIFEST_PATHS)).toBe(true);
    });
  });

  describe("checkResumeSyncConsistency", () => {
    it("flags resume changed + PDF unchanged — the 'export skill never ran' case", () => {
      setUp();
      recordCurrentStateAsSynced();
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");

      expect(checkResumeSyncConsistency(paths)).toEqual({
        resumeChanged: true,
        pdfUnchanged: true,
      });
    });

    it("does not flag it once the PDF was actually re-exported (different bytes)", () => {
      setUp();
      recordCurrentStateAsSynced();
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");
      writeFileSync(paths.pdfPath, "freshly-exported-pdf-bytes");

      expect(checkResumeSyncConsistency(paths)).toEqual({
        resumeChanged: true,
        pdfUnchanged: false,
      });
    });

    it("does not flag an unchanged resume even if the PDF also stayed the same", () => {
      setUp();
      recordCurrentStateAsSynced();

      expect(checkResumeSyncConsistency(paths)).toEqual({
        resumeChanged: false,
        pdfUnchanged: true,
      });
    });

    it("flags a stale years-of-experience value even when no file changed", () => {
      setUp();
      recordCurrentStateAsSynced(currentExperienceYears() - 1);

      expect(checkResumeSyncConsistency(paths)).toEqual({
        resumeChanged: true,
        pdfUnchanged: true,
      });
    });
  });

  describe("markResumePdfSynced", () => {
    it("refuses (without writing) when resume changed but the PDF didn't, and force wasn't passed", () => {
      setUp();
      recordCurrentStateAsSynced();
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");
      const manifestBefore = requireHash(paths.manifestPath);

      expect(() => markResumePdfSynced(paths)).toThrow(
        /doesn't look like it actually re-exported/,
      );
      expect(requireHash(paths.manifestPath)).toBe(manifestBefore);
    });

    it("writes the new state when forced, even though the PDF didn't change", () => {
      setUp();
      recordCurrentStateAsSynced();
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");

      expect(() => markResumePdfSynced(paths, { force: true })).not.toThrow();
      expect(isResumePdfUpToDate(paths)).toBe(true);
    });

    it("writes the new state without needing force when the PDF actually changed too", () => {
      setUp();
      recordCurrentStateAsSynced();
      writeFileSync(paths.resumeSourcePaths[1], "skills-v2");
      writeFileSync(paths.pdfPath, "freshly-exported-pdf-bytes");

      expect(() => markResumePdfSynced(paths)).not.toThrow();
      expect(isResumePdfUpToDate(paths)).toBe(true);
    });

    it("records the year the exporting machine renders, so a New Year's Eve export still warns", () => {
      setUp();
      vi.stubEnv("TZ", "America/Los_Angeles");
      // 7pm on December 31st in Los Angeles, already 2027 in UTC.
      vi.setSystemTime(new Date("2027-01-01T03:00:00Z"));
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      markResumePdfSynced(paths);
      assertResumePdfUpToDate(paths);

      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(
          "14 years of experience, but the current UTC year gives 15",
        ),
      );
    });

    it("explains a PDF that is ahead, as synced east of UTC on New Year's Day", () => {
      setUp();
      vi.stubEnv("TZ", "Pacific/Kiritimati");
      // Already January 1st in Kiritimati, still 2026 in UTC.
      vi.setSystemTime(new Date("2026-12-31T12:00:00Z"));
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      markResumePdfSynced(paths);
      assertResumePdfUpToDate(paths);

      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(
          /15 years of experience, but the current UTC year gives 14.*ahead.*needs nothing/s,
        ),
      );
    });

    it("throws naming the missing file when a resume source doesn't exist", () => {
      setUp();
      rmSync(paths.resumeSourcePaths[0]);

      expect(() => markResumePdfSynced(paths)).toThrow(
        new RegExp(`${paths.resumeSourcePaths[0]}.*does not exist`),
      );
    });

    it("throws naming the missing PDF when it doesn't exist", () => {
      setUp();
      rmSync(paths.pdfPath);

      expect(() => markResumePdfSynced(paths)).toThrow(
        /does not exist.*resume-pdf-export/s,
      );
    });
  });
});

describe("currentExperienceYears", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const TIMEZONES = ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"];

  it.each(TIMEZONES)(
    "rolls over at midnight UTC when the machine is on %s",
    (timezone) => {
      vi.stubEnv("TZ", timezone);

      vi.setSystemTime(new Date("2026-12-31T23:59:59Z"));
      expect(currentExperienceYears()).toBe(14);

      vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
      expect(currentExperienceYears()).toBe(15);
    },
  );

  // resume.ts's own getExperienceLength() is the source of truth; this module
  // can't import it directly (see the comment on EXPERIENCE_BASE_YEAR in
  // resumePdfManifest.ts), so this test is the only thing standing between the
  // two copies silently drifting apart.
  it.each(TIMEZONES)(
    "records the same value as resume.ts's getExperienceLength() on %s",
    (timezone) => {
      vi.stubEnv("TZ", timezone);

      for (const now of ["2026-12-31T23:59:59Z", "2027-01-01T00:00:00Z"]) {
        vi.setSystemTime(new Date(now));
        expect(renderedExperienceYears()).toBe(getExperienceLength());
      }
    },
  );
});

describe("isForceRequested", () => {
  const NODE_ARGV = ["node", "markResumePdfSynced.ts"];

  it("honors --force passed through to argv (npm run x -- --force, yarn x --force)", () => {
    expect(isForceRequested([...NODE_ARGV, "--force"], {})).toBe(true);
  });

  it("honors a bare npm --force, which npm exposes as npm_config_force", () => {
    expect(isForceRequested(NODE_ARGV, { npm_config_force: "true" })).toBe(
      true,
    );
  });

  it("is off when neither argv nor npm config asks for it", () => {
    expect(isForceRequested(NODE_ARGV, {})).toBe(false);
    expect(isForceRequested(NODE_ARGV, { npm_config_force: "" })).toBe(false);
  });
});
