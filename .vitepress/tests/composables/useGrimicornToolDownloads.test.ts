import { describe, it, expect, vi, afterEach } from "vitest";
import { effectScope } from "vue";
import { useGrimicornToolDownloads } from "../../theme/composables/useGrimicornToolDownloads";
import { grantAnalytics, clearDataLayer } from "../helpers/dataLayer";
import type { GrimicornTool } from "../../types/grimicornTheme";

const THEME_SLUG = "grimicorn-test";
const FLASH_MS = 1100;

function tool(overrides: Partial<GrimicornTool> = {}): GrimicornTool {
  return {
    name: "Editor",
    kind: "editor",
    desc: "desc",
    files: [{ label: "dark", href: "/editor-dark", download: "editor-dark" }],
    install: "install",
    docs: "https://example.com",
    ...overrides,
  };
}

describe("useGrimicornToolDownloads", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearDataLayer();
  });

  describe("sortedTools", () => {
    it("puts featured tools first, then sorts alphabetically within each group", () => {
      const tools = [
        tool({ name: "Zed" }),
        tool({ name: "Alpha", featured: true }),
        tool({ name: "Beta" }),
        tool({ name: "Charlie", featured: true }),
      ];
      const { sortedTools } = useGrimicornToolDownloads(THEME_SLUG, tools);

      expect(sortedTools.value.map((entry) => entry.name)).toEqual([
        "Alpha",
        "Charlie",
        "Beta",
        "Zed",
      ]);
    });

    it("does not mutate the source array", () => {
      const tools = [tool({ name: "Zed" }), tool({ name: "Alpha" })];
      const { sortedTools } = useGrimicornToolDownloads(THEME_SLUG, tools);

      expect(sortedTools.value.map((entry) => entry.name)).toEqual([
        "Alpha",
        "Zed",
      ]);
      expect(tools.map((entry) => entry.name)).toEqual(["Zed", "Alpha"]);
    });
  });

  describe("copyHex", () => {
    it("flashes the copied index and clears it after the flash duration", async () => {
      vi.useFakeTimers();
      const { copyHex, copiedIndex } = useGrimicornToolDownloads(
        THEME_SLUG,
        [],
      );

      await copyHex("#123456", 2);

      expect(copiedIndex.value).toBe(2);

      vi.advanceTimersByTime(FLASH_MS);

      expect(copiedIndex.value).toBeNull();
    });

    it("restarts the flash timer when copying again before it clears", async () => {
      vi.useFakeTimers();
      const { copyHex, copiedIndex } = useGrimicornToolDownloads(
        THEME_SLUG,
        [],
      );

      await copyHex("#123456", 0);
      vi.advanceTimersByTime(FLASH_MS - 1);
      await copyHex("#abcdef", 1);
      vi.advanceTimersByTime(FLASH_MS - 1);

      expect(copiedIndex.value).toBe(1);

      vi.advanceTimersByTime(1);

      expect(copiedIndex.value).toBeNull();
    });

    it("writes the hex to the clipboard", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex } = useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 0);

      expect(writeText).toHaveBeenCalledWith("#123456");
    });

    it("flashes a failure state instead of 'copied!' when the clipboard write is rejected", async () => {
      const writeText = vi.fn().mockRejectedValue(new Error("denied"));
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copiedIndex, copyFailedIndex } =
        useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 3);

      expect(copyFailedIndex.value).toBe(3);
      expect(copiedIndex.value).toBeNull();
    });

    it("clears the failure flash after the flash duration", async () => {
      vi.useFakeTimers();
      const writeText = vi.fn().mockRejectedValue(new Error("denied"));
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copyFailedIndex } = useGrimicornToolDownloads(
        THEME_SLUG,
        [],
      );

      await copyHex("#123456", 3);
      expect(copyFailedIndex.value).toBe(3);

      vi.advanceTimersByTime(FLASH_MS);

      expect(copyFailedIndex.value).toBeNull();
    });

    it("flashes a failure state instead of 'copied!' when the clipboard API is unavailable", async () => {
      vi.stubGlobal("navigator", {});
      const { copyHex, copiedIndex, copyFailedIndex } =
        useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 1);

      expect(copyFailedIndex.value).toBe(1);
      expect(copiedIndex.value).toBeNull();
    });

    it("clears a stale failure flash when a later copy on the same index succeeds", async () => {
      const writeText = vi
        .fn()
        .mockRejectedValueOnce(new Error("denied"))
        .mockResolvedValueOnce(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copiedIndex, copyFailedIndex } =
        useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 0);
      expect(copyFailedIndex.value).toBe(0);

      await copyHex("#123456", 0);

      expect(copyFailedIndex.value).toBeNull();
      expect(copiedIndex.value).toBe(0);
    });

    it("ignores a stale write that resolves after a later click", async () => {
      let resolveFirstWrite!: () => void;
      const writeText = vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise<void>((resolve) => {
              resolveFirstWrite = resolve;
            }),
        )
        .mockResolvedValueOnce(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copiedIndex, copyFailedIndex } =
        useGrimicornToolDownloads(THEME_SLUG, []);

      const firstCopy = copyHex("#123456", 0);
      await copyHex("#abcdef", 1);

      expect(copiedIndex.value).toBe(1);

      resolveFirstWrite();
      await firstCopy;

      expect(copiedIndex.value).toBe(1);
      expect(copyFailedIndex.value).toBeNull();
    });

    it("ignores a stale write that rejects after a later click already succeeded", async () => {
      let rejectFirstWrite!: (_reason: Error) => void;
      const writeText = vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise<void>((_resolve, reject) => {
              rejectFirstWrite = reject;
            }),
        )
        .mockResolvedValueOnce(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copiedIndex, copyFailedIndex } =
        useGrimicornToolDownloads(THEME_SLUG, []);

      const firstCopy = copyHex("#123456", 0);
      await copyHex("#abcdef", 1);

      expect(copiedIndex.value).toBe(1);

      rejectFirstWrite(new Error("denied"));
      await firstCopy;

      // The stale rejection must not plant a failure on the swatch the user
      // already moved on from.
      expect(copiedIndex.value).toBe(1);
      expect(copyFailedIndex.value).toBeNull();
    });

    it("clears the pending flash timer when its effect scope is disposed", async () => {
      vi.useFakeTimers();
      const scope = effectScope();
      const { copyHex, copiedIndex } = scope.run(() =>
        useGrimicornToolDownloads(THEME_SLUG, []),
      )!;

      await copyHex("#123456", 0);
      scope.stop();
      vi.advanceTimersByTime(FLASH_MS);

      // The timer's clearTimeout ran on dispose, so the flash is never reset.
      expect(copiedIndex.value).toBe(0);
    });

    it("does not flash or leak a timer for a write that resolves after the scope is disposed", async () => {
      vi.useFakeTimers();
      let resolvePendingWrite!: () => void;
      const writeText = vi.fn().mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolvePendingWrite = resolve;
          }),
      );
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const scope = effectScope();
      const { copyHex, copiedIndex, copyFailedIndex } = scope.run(() =>
        useGrimicornToolDownloads(THEME_SLUG, []),
      )!;

      const pendingCopy = copyHex("#123456", 0);
      scope.stop();
      resolvePendingWrite();
      await pendingCopy;

      expect(copiedIndex.value).toBeNull();
      expect(copyFailedIndex.value).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("copyLabel", () => {
    it("returns the hex until a copy is in flight", () => {
      const { copyLabel } = useGrimicornToolDownloads(THEME_SLUG, []);

      expect(copyLabel(0, "#123456")).toBe("#123456");
    });

    it("returns the copied label for the successful index and the hex for others", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copyLabel } = useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 0);

      expect(copyLabel(0, "#123456")).toBe("copied!");
      expect(copyLabel(1, "#abcdef")).toBe("#abcdef");
    });

    it("returns the failure label for the failed index", async () => {
      const writeText = vi.fn().mockRejectedValue(new Error("denied"));
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copyLabel } = useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 0);

      expect(copyLabel(0, "#123456")).toBe("couldn't copy");
    });

    it("falls back to the hex once the flash clears", async () => {
      vi.useFakeTimers();
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const { copyHex, copyLabel } = useGrimicornToolDownloads(THEME_SLUG, []);

      await copyHex("#123456", 0);
      vi.advanceTimersByTime(FLASH_MS);

      expect(copyLabel(0, "#123456")).toBe("#123456");
    });
  });

  describe("trackDownload / trackToolDownload", () => {
    it("tracks a theme_download event scoped to the theme slug", () => {
      const analytics = grantAnalytics();
      const { trackDownload } = useGrimicornToolDownloads(THEME_SLUG, []);

      trackDownload("bundle", { asset: "theme.zip" });

      expect(analytics.events()).toContainEqual([
        "event",
        "theme_download",
        {
          theme: THEME_SLUG,
          format: "bundle",
          asset: "theme.zip",
        },
      ]);
    });

    it("tracks a tool download with its variant and asset", () => {
      const analytics = grantAnalytics();
      const { trackToolDownload } = useGrimicornToolDownloads(THEME_SLUG, []);

      trackToolDownload("Editor", {
        label: "dark",
        href: "/editor-dark",
        download: "editor-dark",
      });

      expect(analytics.events()).toContainEqual([
        "event",
        "theme_download",
        {
          theme: THEME_SLUG,
          format: "tool",
          tool: "Editor",
          variant: "dark",
          asset: "editor-dark",
        },
      ]);
    });

    it("keeps the scoped theme and format even if params tries to override them", () => {
      const analytics = grantAnalytics();
      const { trackDownload } = useGrimicornToolDownloads(THEME_SLUG, []);

      trackDownload("bundle", { theme: "other-theme", format: "palette" });

      expect(analytics.events()).toContainEqual([
        "event",
        "theme_download",
        {
          theme: THEME_SLUG,
          format: "bundle",
        },
      ]);
    });
  });
});
