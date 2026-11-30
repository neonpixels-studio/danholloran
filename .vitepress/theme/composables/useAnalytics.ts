import { trackGoogleAnalyticsEvent } from "@neon-pixels/consent";

// Analytics is best-effort: never let a tracking failure surface to callers.
function warnInDev(eventName: string, error: unknown) {
  if (!import.meta.env.DEV) {
    return;
  }
  console.warn(`analytics event "${eventName}" failed`, error);
}

/**
 * Thin wrapper over the package event helper. It queues nothing until the
 * consent flow has loaded Google Analytics, and no-ops during SSR, so callers
 * never guard.
 */
export function useAnalytics() {
  function trackEvent(eventName: string, params: Record<string, unknown> = {}) {
    if (typeof window === "undefined") {
      return;
    }
    try {
      trackGoogleAnalyticsEvent(window, eventName, params);
    } catch (error) {
      warnInDev(eventName, error);
    }
  }

  return { trackEvent };
}
