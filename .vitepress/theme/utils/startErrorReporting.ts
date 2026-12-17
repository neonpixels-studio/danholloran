import type { App } from "vue";
import { SITE_URL } from "./constants";

const DEFAULT_ENVIRONMENT = "development";
const IDLE_TIMEOUT_MS = 5000;
const SITE_ORIGIN = new URL(SITE_URL).origin;

type IdleCallback = (_callback: () => void, _options: object) => void;

function runWhenIdle(callback: () => void) {
  const requestIdle = (window as { requestIdleCallback?: IdleCallback })
    .requestIdleCallback;
  if (!requestIdle) {
    setTimeout(callback, 0);
    return;
  }
  requestIdle.call(window, callback, { timeout: IDLE_TIMEOUT_MS });
}

// Resolves once the page has finished loading and the browser is idle, so the
// SDK never competes with first paint or hydration.
function whenPageInteractive(): Promise<void> {
  return new Promise((resolve) => {
    if (document.readyState === "complete") {
      runWhenIdle(resolve);
      return;
    }
    window.addEventListener("load", () => runWhenIdle(resolve), { once: true });
  });
}

// Baked in at build time by .vitepress/config.ts from Netlify's CONTEXT.
function bakedInEnvironment(): string {
  const environment: string | undefined = import.meta.env
    .VITE_SENTRY_ENVIRONMENT;
  return environment ?? DEFAULT_ENVIRONMENT;
}

async function loadAndInit(app: App) {
  // Error reporting must never take the page down with it: a blocked chunk or
  // a failed init leaves the page working, unreported.
  try {
    const { initErrorReporting } = await import("./errorReporting");
    initErrorReporting(app, {
      environment: bakedInEnvironment(),
    });
  } catch (error) {
    console.error("Error reporting failed to start", error);
  }
}

// allowUrls cannot drop a stackless error (a string promise rejection has no
// script URL to match), so deploy previews, `vitepress preview`, and the
// Lighthouse CI static server never start the SDK at all. Exact match on
// purpose: allowUrls already limits stacked errors to SITE_URL, so another
// origin would be dropped there too.
function isProductionOrigin(): boolean {
  return window.location.origin === SITE_ORIGIN;
}

// Production browser builds served from the production origin only. The
// returned promise settles after the SDK has started or failed; callers must
// not await it before mounting the app.
export async function startErrorReporting(app: App): Promise<void> {
  if (import.meta.env.SSR || !import.meta.env.PROD) {
    return;
  }
  if (!isProductionOrigin()) {
    return;
  }
  await whenPageInteractive();
  await loadAndInit(app);
}
