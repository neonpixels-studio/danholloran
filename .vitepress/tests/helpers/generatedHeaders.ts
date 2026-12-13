import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { writeSecurityHeaders } from "@utils/contentSecurityPolicy";

export const SOURCE_HEADERS = readFileSync(
  resolve(process.cwd(), "public/_headers"),
  "utf8",
);

const FIXTURE_PAGE =
  '<html><head><style>a{}</style></head><body><script>1</script><p class="x">x</p></body></html>';

// Runs the real writer over a one-page site, starting from the real
// public/_headers, and returns the _headers file a deploy would serve.
export async function generateHeaders(
  netlifyContext = "production",
): Promise<string> {
  const outDir = mkdtempSync(join(tmpdir(), "built-headers-"));
  const logSpy = console.log;
  console.log = () => {};
  try {
    writeFileSync(join(outDir, "_headers"), SOURCE_HEADERS);
    writeFileSync(join(outDir, "index.html"), FIXTURE_PAGE);
    await writeSecurityHeaders(outDir, netlifyContext);
    return readFileSync(join(outDir, "_headers"), "utf8");
  } finally {
    console.log = logSpy;
    rmSync(outDir, { recursive: true, force: true });
  }
}
