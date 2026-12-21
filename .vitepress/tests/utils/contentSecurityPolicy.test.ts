import { SENTRY_DSN } from "@utils/errorReporting";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { writeHeadersFile } from "@neon-pixels/security/netlify";
import {
  CSP_DIRECTIVES,
  EXTRA_DENIED_FEATURES,
  cspReportEndpoint,
  writeSecurityHeaders,
} from "@utils/contentSecurityPolicy";

vi.mock("@neon-pixels/security/netlify", () => ({
  writeHeadersFile: vi.fn(),
}));

const writeHeadersFileMock = vi.mocked(writeHeadersFile);

const DSN_URL = new URL(SENTRY_DSN);
const PRODUCTION_ENDPOINT_BASE = `${DSN_URL.origin}/api/${DSN_URL.pathname.slice(1)}/security/?sentry_key=${DSN_URL.username}`;

describe("cspReportEndpoint", () => {
  it.each([
    ["production", "production"],
    ["deploy-preview", "preview"],
    ["branch-deploy", "preview"],
    [undefined, "development"],
  ])("tags the %s context as %s", (context, environment) => {
    expect(cspReportEndpoint(context)).toBe(
      `${PRODUCTION_ENDPOINT_BASE}&sentry_environment=${environment}`,
    );
  });

  it("targets the security endpoint of this site's Sentry project", () => {
    expect(cspReportEndpoint("production")).toMatch(
      /^https:\/\/o4511543514497024\.ingest\.us\.sentry\.io\/api\/4512493571735552\/security\/\?sentry_key=[0-9a-f]+&sentry_environment=production$/,
    );
  });
});

describe("cspReportEndpoint without a usable DSN", () => {
  afterEach(() => {
    vi.doUnmock("@neon-pixels/security");
    vi.resetModules();
  });

  it("throws instead of building a policy with no report URL", async () => {
    vi.resetModules();
    vi.doMock("@neon-pixels/security", () => ({
      sentryReportEndpointFromDsn: () => undefined,
    }));
    const isolated = await import("@utils/contentSecurityPolicy");

    expect(() => isolated.cspReportEndpoint("production")).toThrow(
      /SENTRY_DSN must be set/,
    );
  });
});

describe("CSP_DIRECTIVES connect-src", () => {
  const connectSources = CSP_DIRECTIVES["connect-src"];

  it("allows the GA4 regional collect host", () => {
    expect(connectSources).toContain("https://region1.google-analytics.com");
  });

  it("allows the host GA4 sends /g/collect measurements to", () => {
    expect(connectSources).toContain("https://www.google.com");
  });

  it("introduces no wildcard or bare scheme source", () => {
    connectSources.forEach((source) => {
      expect(source).not.toMatch(/\*|^[a-z]+:$/);
    });
  });
});

describe("CSP_DIRECTIVES overall", () => {
  it("never allows unsafe-inline or unsafe-eval", () => {
    Object.values(CSP_DIRECTIVES)
      .flat()
      .forEach((source) => {
        expect(source).not.toMatch(/unsafe-(inline|eval)/);
      });
  });
});

describe("writeSecurityHeaders", () => {
  beforeEach(() => {
    writeHeadersFileMock.mockReset();
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("appends an enforced policy, not a report-only one", async () => {
    writeHeadersFileMock.mockResolvedValue({
      path: "dist/_headers",
      scriptHashes: [],
      styleHashes: [],
      unhashable: [],
    });

    await writeSecurityHeaders("dist", "deploy-preview");

    expect(writeHeadersFileMock).toHaveBeenCalledWith("dist", {
      directives: CSP_DIRECTIVES,
      reportEndpoint: cspReportEndpoint("deploy-preview"),
      hstsPreload: true,
      extraDeniedFeatures: EXTRA_DENIED_FEATURES,
      append: true,
    });
    expect(writeHeadersFileMock.mock.calls[0][1]).not.toHaveProperty(
      "reportOnly",
    );
  });

  it("lets the writer's error through so the build fails", async () => {
    writeHeadersFileMock.mockRejectedValue(new Error("unhashable-inline"));

    await expect(writeSecurityHeaders("dist", "production")).rejects.toThrow(
      "unhashable-inline",
    );
  });

  it("logs how many hashes the policy carries", async () => {
    writeHeadersFileMock.mockResolvedValue({
      path: "dist/_headers",
      scriptHashes: ["a", "b"],
      styleHashes: ["c"],
      unhashable: [],
    });

    await writeSecurityHeaders("dist", "production");

    expect(console.log).toHaveBeenCalledWith(
      "Content-Security-Policy enforced: 2 script and 1 style hashes.",
    );
  });
});
