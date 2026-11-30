import { loadGoogleAnalytics } from "@neon-pixels/consent";
import { GA_MEASUREMENT_ID } from "../../theme/utils/googleAnalytics";

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  [flag: string]: unknown;
};

const DISABLE_FLAG = `ga-disable-${GA_MEASUREMENT_ID}`;

// Stands in for document so the real loader runs without adding a script tag.
const scriptlessDocument = {
  createElement: () => ({}),
  head: { appendChild: () => undefined },
} as unknown as Document;

function analyticsWindow(): AnalyticsWindow {
  return window as unknown as AnalyticsWindow;
}

/**
 * Puts the window in the state a granted visitor is in: the package loader has
 * run, so trackEvent queues events on an empty `window.dataLayer`. Returns a
 * reader for the `event` commands, each as `[ "event", name, params? ]`.
 */
export function grantAnalytics() {
  loadGoogleAnalytics(GA_MEASUREMENT_ID, {
    document: scriptlessDocument,
    window,
  });
  analyticsWindow().dataLayer = [];
  return {
    events: (): unknown[][] =>
      (analyticsWindow().dataLayer ?? [])
        .map((entry) => Array.from(entry as ArrayLike<unknown>))
        .filter((command) => command[0] === "event"),
  };
}

// Call from `afterEach` so a grant in one test never leaks into the next.
export function clearDataLayer() {
  analyticsWindow()[DISABLE_FLAG] = true;
  delete analyticsWindow().dataLayer;
}
