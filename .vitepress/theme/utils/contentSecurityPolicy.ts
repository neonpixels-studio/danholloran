import { writeHeadersFile } from "@neon-pixels/security/netlify";
import { resolveSentryEnvironment } from "@neon-pixels/sentry";
import { SENTRY_DSN } from "./errorReporting";

// Derived from the DSN (a public value) so a rotated key or moved project
// cannot leave reports going to a dead endpoint. Assumes a sentry.io style
// DSN (no path prefix before the project id).
const SENTRY_DSN_URL = new URL(SENTRY_DSN);
export const CSP_REPORT_ENDPOINT = `${SENTRY_DSN_URL.origin}/api/${SENTRY_DSN_URL.pathname.slice(1)}/security/?sentry_key=${SENTRY_DSN_URL.username}`;

// Sources on top of the writer's built-in first-party policy, which already
// covers default-src, object-src, base-uri, form-action, and frame-ancestors.
const GOOGLE_ANALYTICS_ORIGIN = "https://www.google-analytics.com";
// GA4 sends collect beacons to a regional host for EU visitors.
const GOOGLE_ANALYTICS_REGION_ORIGIN = "https://region1.google-analytics.com";
// GA4 can also send measurements to /g/collect on this host.
const GOOGLE_ORIGIN = "https://www.google.com";
const GOOGLE_TAG_MANAGER_ORIGIN = "https://www.googletagmanager.com";
const NEWSLETTER_ORIGIN = "https://app.kit.com";
const SENTRY_ORIGIN = SENTRY_DSN_URL.origin;

export const CSP_DIRECTIVES = {
  "script-src": [GOOGLE_TAG_MANAGER_ORIGIN, GOOGLE_ANALYTICS_ORIGIN],
  "img-src": ["'self'", "data:", "https:"],
  "connect-src": [
    "'self'",
    NEWSLETTER_ORIGIN,
    GOOGLE_ANALYTICS_ORIGIN,
    GOOGLE_ANALYTICS_REGION_ORIGIN,
    GOOGLE_ORIGIN,
    GOOGLE_TAG_MANAGER_ORIGIN,
    SENTRY_ORIGIN,
  ],
};

export function cspReportEndpoint(netlifyContext: string | undefined): string {
  const environment = resolveSentryEnvironment({ netlifyContext });
  return `${CSP_REPORT_ENDPOINT}&sentry_environment=${environment}`;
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
