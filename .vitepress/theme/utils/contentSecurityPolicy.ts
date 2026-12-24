import { sentryReportEndpointFromDsn } from "@neon-pixels/security";
import { writeHeadersFile } from "@neon-pixels/security/netlify";
import { resolveSentryEnvironment } from "@neon-pixels/sentry";
import { SENTRY_DSN } from "./errorReporting";

// Derived from the DSN (a public value) so a rotated key or moved project
// cannot leave reports going to a dead endpoint.
const SENTRY_DSN_URL = new URL(SENTRY_DSN);

// Sources on top of the writer's built-in first-party policy, which already
// covers default-src, object-src, base-uri, form-action, and frame-ancestors.
// The Google Analytics hosts come from the writer's `analytics` option.
const NEWSLETTER_ORIGIN = "https://app.kit.com";
const SENTRY_ORIGIN = SENTRY_DSN_URL.origin;

export const CSP_DIRECTIVES = {
  "img-src": ["'self'", "data:", "https:"],
  "connect-src": ["'self'", NEWSLETTER_ORIGIN, SENTRY_ORIGIN],
};

export function cspReportEndpoint(netlifyContext: string | undefined): string {
  const environment = resolveSentryEnvironment({ netlifyContext });
  const endpoint = sentryReportEndpointFromDsn(SENTRY_DSN, { environment });
  if (!endpoint) {
    throw new Error("SENTRY_DSN must be set to build the CSP report URL");
  }
  return endpoint;
}

// Features public/_headers denied before the writer took over Permissions-Policy;
// the writer's own base already denies camera, microphone, and geolocation.
export const EXTRA_DENIED_FEATURES = [
  "accelerometer",
  "gyroscope",
  "magnetometer",
  "payment",
  "usb",
];

// Appends to the _headers file Vite copied from public/. The build fails (the
// writer throws a HeadersFileError naming each file and attribute) when a page
// has inline markup no hash can cover, such as a style attribute, an event
// handler, or a javascript: URL. The writer also sets
// the other security headers (HSTS, X-Frame-Options, X-Content-Type-Options,
// Referrer-Policy, Permissions-Policy), and refuses to append when the file
// already sets one, so none of them live in public/_headers.
export async function writeSecurityHeaders(
  outDir: string,
  netlifyContext: string | undefined,
) {
  const result = await writeHeadersFile(outDir, {
    directives: CSP_DIRECTIVES,
    analytics: true,
    reportEndpoint: cspReportEndpoint(netlifyContext),
    hstsPreload: true,
    extraDeniedFeatures: EXTRA_DENIED_FEATURES,
    append: true,
  });
  console.log(
    `Content-Security-Policy enforced: ${result.scriptHashes.length} script and ${result.styleHashes.length} style hashes.`,
  );
  return result;
}
