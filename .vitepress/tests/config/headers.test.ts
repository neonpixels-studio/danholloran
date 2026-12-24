import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { describe, it, expect } from "vitest";
import { SENTRY_DSN } from "@utils/errorReporting";
import { generateHeaders } from "../helpers/generatedHeaders";

// The _headers file a deploy serves: public/_headers plus the security headers
// the build writes (see contentSecurityPolicy.ts).
const BUILT_HEADERS = await generateHeaders();
const CSP_HEADER_NAME = "Content-Security-Policy:";
// Scoped to the theme, where live templates render — not .vitepress/content,
// whose posts include fenced ```html/```jsx code samples that legitimately
// contain literal action="..." strings as prose, not real forms.
const THEME_DIR = resolve(process.cwd(), ".vitepress/theme");
// Catches a literal off-origin target on <form action> or <button
// formaction> — any scheme or protocol-relative "//", not just http(s), and
// regardless of quoting/spacing around "=" — and flags a dynamic
// :action/v-bind:action binding for manual review since a template
// expression can't be resolved statically here.
const OFF_ORIGIN_ACTION_RE =
  /(?:^|[\s"'])(?:form)?action\s*=\s*["']?(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const DYNAMIC_ACTION_RE = /(?:^|[\s"'])(?::|v-bind:)(?:form)?action\s*=/i;
const PERMISSIONS_POLICY_HEADER_NAME = "Permissions-Policy:";
const DISABLED_FEATURES = [
  "accelerometer",
  "camera",
  "geolocation",
  "gyroscope",
  "magnetometer",
  "microphone",
  "payment",
  "usb",
];
const SELF_CONNECT_SRC = "'self'";
const NEWSLETTER_CONNECT_SRC = "https://app.kit.com";
// The preset covers GA4 regional hosts (region1.google-analytics.com) by wildcard.
const ANALYTICS_WILDCARD_SOURCES = [
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
];
const ANALYTICS_IMAGE_SOURCES = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  ...ANALYTICS_WILDCARD_SOURCES,
];
const ANALYTICS_CONNECT_SOURCES = [
  ...ANALYTICS_IMAGE_SOURCES,
  "https://www.google.com",
];
const SENTRY_CONNECT_SRC = new URL(SENTRY_DSN).origin;
const EXPECTED_DIRECTIVES = [
  "default-src",
  "script-src",
  "style-src",
  "img-src",
  "connect-src",
  "object-src",
  "base-uri",
  "form-action",
  "frame-ancestors",
];

function listVueFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true })
    .filter((entry): entry is string => typeof entry === "string")
    .filter((entry) => entry.endsWith(".vue"))
    .map((entry) => join(directory, entry));
}

function readCspLine(): string {
  const cspLine = BUILT_HEADERS.split("\n").find((line) =>
    line.includes(CSP_HEADER_NAME),
  );
  if (!cspLine) {
    throw new Error(
      "Content-Security-Policy header not found in the built _headers",
    );
  }
  return cspLine;
}

function readPolicy(): string {
  // Drop the "Content-Security-Policy:" header name so the first `;`-segment
  // is a bare directive like every other segment — otherwise a name-based
  // match against the first segment (e.g. default-src) never fires.
  const [, policy] = readCspLine().split(CSP_HEADER_NAME);
  if (!policy) {
    throw new Error(
      `CSP line did not contain the "${CSP_HEADER_NAME}" header name`,
    );
  }
  return policy;
}

function readDirective(name: string): string[] {
  const directive = readPolicy()
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.split(/\s+/)[0] === name);
  if (!directive) {
    throw new Error(`${name} directive not found in CSP`);
  }
  return directive.split(/\s+/).slice(1);
}

function readPermissionsPolicy(): string[] {
  const policyLine = BUILT_HEADERS.split("\n").find((line) =>
    line.trim().startsWith(PERMISSIONS_POLICY_HEADER_NAME),
  );
  if (!policyLine) {
    throw new Error(
      "Permissions-Policy header not found in the built _headers",
    );
  }
  return policyLine
    .trim()
    .slice(PERMISSIONS_POLICY_HEADER_NAME.length)
    .split(",")
    .map((part) => part.trim());
}

function readHeaderValue(name: string): string {
  const prefix = `${name}:`;
  const matches = BUILT_HEADERS.split("\n")
    .map((candidate) => candidate.trim())
    .filter((candidate) => candidate.startsWith(prefix));
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly one ${name} header in _headers, found ${matches.length}`,
    );
  }
  return matches[0].slice(prefix.length).trim();
}

function withoutHashes(sources: string[]): string[] {
  return sources.filter((source) => !source.startsWith("'sha256-"));
}

function readConnectSrc(): string[] {
  return readDirective("connect-src");
}

describe("built _headers connect-src", () => {
  it("allows the Kit newsletter form endpoint so subscribe() is not CSP-blocked", () => {
    expect(readConnectSrc()).toContain(NEWSLETTER_CONNECT_SRC);
  });

  it("still allows same-origin requests", () => {
    expect(readConnectSrc()).toContain(SELF_CONNECT_SRC);
  });

  it("still allows the analytics endpoints", () => {
    const sources = readConnectSrc();
    ANALYTICS_CONNECT_SOURCES.forEach((source) => {
      expect(sources).toContain(source);
    });
  });

  it("uses no wildcard or bare scheme beyond the analytics preset's", () => {
    readConnectSrc()
      .filter((source) => !ANALYTICS_WILDCARD_SOURCES.includes(source))
      .forEach((source) => {
        expect(source).not.toMatch(/\*|^[a-z]+:$/);
      });
  });

  it("allows the Sentry ingest origin so error reports are not CSP-blocked", () => {
    expect(readConnectSrc()).toContain(SENTRY_CONNECT_SRC);
  });

  it("declares all expected CSP directives", () => {
    const cspLine = readCspLine();
    EXPECTED_DIRECTIVES.forEach((directive) => {
      expect(cspLine).toMatch(new RegExp(`[\\s;]${directive}\\s`));
    });
  });

  it("locks the default-src fallback to 'self'", () => {
    // Regression test: readDirective() used to match against the raw CSP
    // line (header name included), so a name-based lookup against the first
    // `;`-segment — default-src — silently never matched.
    expect(readDirective("default-src")).toEqual(["'self'"]);
  });
});

describe("built _headers font and style sources", () => {
  it("serves fonts from default-src 'self' (fonts are self-hosted)", () => {
    expect(readPolicy()).not.toMatch(/(^|[\s;])font-src\s/);
    expect(readDirective("default-src")).toEqual(["'self'"]);
  });

  it("allows only same-origin and hashed styles", () => {
    const sources = readDirective("style-src");
    expect(sources[0]).toBe("'self'");
    expect(sources).not.toContain("'unsafe-inline'");
    sources.slice(1).forEach((source) => {
      expect(source).toMatch(/^'sha256-/);
    });
  });

  it("allows scripts only from self, hashes, and the analytics hosts", () => {
    expect(withoutHashes(readDirective("script-src")).sort()).toEqual(
      ["'self'", "https://www.googletagmanager.com"].sort(),
    );
  });

  it("allows images from self, data URLs, https, and the analytics hosts", () => {
    expect(readDirective("img-src").sort()).toEqual(
      ["'self'", "data:", "https:", ...ANALYTICS_IMAGE_SOURCES].sort(),
    );
  });

  it("allows connect-src only to the hosts the site talks to", () => {
    expect(readConnectSrc().sort()).toEqual(
      [
        SELF_CONNECT_SRC,
        NEWSLETTER_CONNECT_SRC,
        SENTRY_CONNECT_SRC,
        ...ANALYTICS_CONNECT_SOURCES,
      ].sort(),
    );
  });
});

describe("built _headers legacy-plugin and injection restrictions", () => {
  it("blocks legacy plugin content with object-src 'none'", () => {
    expect(readDirective("object-src")).toEqual(["'none'"]);
  });

  it("restricts <base> tag injection with base-uri 'self'", () => {
    expect(readDirective("base-uri")).toEqual(["'self'"]);
  });

  it("restricts form submission targets with form-action 'self'", () => {
    // Every <form> in the app (newsletter signup, contact form) submits via
    // fetch() from a JS handler with the native submit prevented, so no form
    // ever navigates to an external action — 'self' matches actual usage.
    expect(readDirective("form-action")).toEqual(["'self'"]);
  });

  describe("form-action 'self' invariant: no off-origin action in the theme", () => {
    // Enforces the assumption form-action 'self' relies on: every <form>/
    // <button> in the app targets same-origin (or is submitted via fetch(),
    // covered by connect-src). If a template ever gains a literal off-origin
    // action/formaction, or a dynamic :action binding this regex can't
    // resolve, that submission would be silently blocked in production.
    const themeFiles = listVueFiles(THEME_DIR);

    it("scans at least one theme file (guards against a vacuous pass)", () => {
      expect(themeFiles.length).toBeGreaterThan(0);
    });

    it.each(themeFiles)("%s has no off-origin action/formaction", (path) => {
      const markup = readFileSync(path, "utf8");
      expect(markup).not.toMatch(OFF_ORIGIN_ACTION_RE);
    });

    it.each(themeFiles)(
      "%s has no dynamic :action binding needing manual review",
      (path) => {
        const markup = readFileSync(path, "utf8");
        expect(markup).not.toMatch(DYNAMIC_ACTION_RE);
      },
    );
  });
});

describe("built _headers framing and transport security", () => {
  it("sends a two-year HSTS max-age and keeps preload", () => {
    expect(readHeaderValue("Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
  });

  it("denies framing with X-Frame-Options", () => {
    expect(readHeaderValue("X-Frame-Options")).toBe("DENY");
  });

  it("denies framing with CSP frame-ancestors 'none'", () => {
    expect(readDirective("frame-ancestors")).toEqual(["'none'"]);
  });
});

describe("built _headers Permissions-Policy", () => {
  it.each(DISABLED_FEATURES)(
    "disables %s for every origin with an empty allowlist",
    (feature) => {
      expect(readPermissionsPolicy()).toContain(`${feature}=()`);
    },
  );
});
