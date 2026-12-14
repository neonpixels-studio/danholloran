import { RESULT } from "./config.mjs";

const ANNOTATIONS = {
  [RESULT.WARNING]: "warning",
  [RESULT.FAILED]: "error",
};
const NO_SLUG = "-";

function escapeTableCell(text) {
  return text.replaceAll("|", "\\|").replace(/\s*\n\s*/g, " ");
}

function escapeAnnotation(text) {
  return text
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

function buildTableRow({ platform, slug, result, detail }) {
  const cells = [platform, slug, result, detail].map(escapeTableCell);
  return `| ${cells.join(" | ")} |`;
}

function buildPreview({ platform, slug, text }) {
  return `### ${platform}: ${slug}\n\n\`\`\`text\n${text}\n\`\`\``;
}

// One row per announcement or platform-level problem. `detail` is the created
// post's link, or the reason there isn't one.
export function createReport(log = console.log) {
  const rows = [];

  return {
    rows,

    add({ platform, slug = NO_SLUG, result, detail = "", text = "" }) {
      rows.push({ platform, slug, result, detail, text });
      log(`[${platform}] ${slug}: ${result} ${detail}`.trim());
      const annotation = ANNOTATIONS[result];
      if (annotation) {
        log(
          `::${annotation}::${escapeAnnotation(`${platform} ${slug}: ${detail}`)}`,
        );
      }
      if (text) {
        log(`${text}\n`);
      }
    },

    hasFailures: () => rows.some(({ result }) => result === RESULT.FAILED),

    toMarkdown() {
      if (rows.length === 0) {
        return "## Social cross-post\n\nNothing new to announce.\n";
      }
      const table = [
        "| Platform | Slug | Result | Link or reason |",
        "| --- | --- | --- | --- |",
        ...rows.map(buildTableRow),
      ].join("\n");
      const previews = rows.filter(({ text }) => text).map(buildPreview);
      return `${["## Social cross-post", table, ...previews].join("\n\n")}\n`;
    },
  };
}
