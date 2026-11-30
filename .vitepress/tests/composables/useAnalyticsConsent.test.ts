import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { stubPrivacySignal } from "@neon-pixels/consent/testing";
import { GA_MEASUREMENT_ID } from "../../theme/utils/googleAnalytics";
import { silenceScriptLoading } from "../helpers/gaScript";

const LEGACY_CONSENT_STORAGE_KEY = "analytics-consent";
const CONSENT_STORAGE_KEY = "danholloran:analytics-consent";
const GA_SCRIPT_SELECTOR = 'script[src*="googletagmanager.com/gtag/js"]';
const GA_DISABLE_FLAG = `ga-disable-${GA_MEASUREMENT_ID}`;
const EPOCH = new Date(0).toUTCString();
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function gaScripts(): NodeListOf<Element> {
  return document.querySelectorAll(GA_SCRIPT_SELECTOR);
}

function storedChoice(): string | null {
  const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw).choice;
}

function storeConsent(choice: "granted" | "denied"): void {
  localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({ choice, expiresAt: Date.now() + ONE_DAY_MS }),
  );
}

function setGaCookie(): void {
  document.cookie = "_ga=GA1.1.1.1; path=/";
}

// happy-dom keeps an emptied cookie as "_ga=", so only a value counts as present.
function gaCookiePresent(): boolean {
  return document.cookie
    .split(";")
    .some((cookie) => /^_ga=.+/.test(cookie.trim()));
}

function sendTrackedEvent(): unknown[] {
  useAnalytics().trackEvent("probe");
  const dataLayer = (window as unknown as { dataLayer?: ArrayLike<unknown>[] })
    .dataLayer;
  return (dataLayer ?? [])
    .map((entry) => Array.from(entry))
    .filter((command) => command[0] === "event");
}

// The package remembers which window it configured, so each test loads a fresh copy.
let initAnalyticsConsent: () => void;
let useAnalyticsConsent: typeof import("../../theme/composables/useAnalyticsConsent").useAnalyticsConsent;
let useAnalytics: typeof import("../../theme/composables/useAnalytics").useAnalytics;

describe("useAnalyticsConsent", () => {
  beforeEach(async () => {
    vi.resetModules();
    ({ initAnalyticsConsent, useAnalyticsConsent } =
      await import("../../theme/composables/useAnalyticsConsent"));
    ({ useAnalytics } = await import("../../theme/composables/useAnalytics"));
    silenceScriptLoading();
    localStorage.clear();
  });

  afterEach(() => {
    gaScripts().forEach((script) => script.remove());
    delete (window as unknown as { dataLayer?: unknown }).dataLayer;
    document.cookie = `_ga=; expires=${EPOCH}; path=/`;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows the banner and loads nothing when no choice is stored", () => {
    initAnalyticsConsent();

    expect(gaScripts()).toHaveLength(0);
    expect(useAnalyticsConsent().bannerVisible.value).toBe(true);
    expect(useAnalyticsConsent().canChoose.value).toBe(true);
  });

  it("loads nothing and hides the banner when consent was denied", () => {
    storeConsent("denied");
    initAnalyticsConsent();

    expect(gaScripts()).toHaveLength(0);
    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
    expect(useAnalyticsConsent().state.value).toBe("denied");
  });

  it("loads Google Analytics once on init when consent was granted", () => {
    storeConsent("granted");
    initAnalyticsConsent();
    initAnalyticsConsent();

    expect(gaScripts()).toHaveLength(1);
    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
    expect(useAnalyticsConsent().state.value).toBe("granted");
  });

  it("loads Google Analytics only after accept() and persists the choice", () => {
    initAnalyticsConsent();
    expect(gaScripts()).toHaveLength(0);

    useAnalyticsConsent().accept();

    expect(gaScripts()).toHaveLength(1);
    expect(storedChoice()).toBe("granted");
    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
  });

  it("never loads after decline() and persists the choice", () => {
    initAnalyticsConsent();

    useAnalyticsConsent().decline();

    expect(gaScripts()).toHaveLength(0);
    expect(storedChoice()).toBe("denied");
    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
  });

  it("decline() clears the _ga cookies even when the grant was not recorded", () => {
    initAnalyticsConsent();
    setGaCookie();

    useAnalyticsConsent().decline();

    expect(gaCookiePresent()).toBe(false);
  });

  it("decline() after a grant stops events and clears cookies", () => {
    initAnalyticsConsent();
    useAnalyticsConsent().accept();
    setGaCookie();
    expect(sendTrackedEvent()).toHaveLength(1);

    useAnalyticsConsent().decline();

    expect(gaCookiePresent()).toBe(false);
    expect(
      (window as unknown as Record<string, unknown>)[GA_DISABLE_FLAG],
    ).toBe(true);
    expect(sendTrackedEvent()).toHaveLength(1);
  });

  it("sends events to the dataLayer only after a grant", () => {
    initAnalyticsConsent();
    expect(sendTrackedEvent()).toHaveLength(0);

    useAnalyticsConsent().accept();

    expect(sendTrackedEvent()).toEqual([["event", "probe", {}]]);
  });

  it("reopen() shows the banner again after a choice", () => {
    storeConsent("denied");
    initAnalyticsConsent();

    useAnalyticsConsent().reopen();

    expect(useAnalyticsConsent().bannerVisible.value).toBe(true);
  });

  it("honours a choice stored under the legacy key", () => {
    localStorage.setItem(LEGACY_CONSENT_STORAGE_KEY, "granted");
    initAnalyticsConsent();

    expect(gaScripts()).toHaveLength(1);
    expect(storedChoice()).toBe("granted");
    expect(localStorage.getItem(LEGACY_CONSENT_STORAGE_KEY)).toBeNull();
  });

  it("treats a legacy denial as a choice without prompting", () => {
    localStorage.setItem(LEGACY_CONSENT_STORAGE_KEY, "denied");
    initAnalyticsConsent();

    expect(gaScripts()).toHaveLength(0);
    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
  });

  describe("with a browser privacy signal", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "navigator",
        stubPrivacySignal({ globalPrivacyControl: true }),
      );
    });

    it("never prompts, loads nothing, and hides the reopen control", () => {
      initAnalyticsConsent();

      expect(gaScripts()).toHaveLength(0);
      expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
      expect(useAnalyticsConsent().canChoose.value).toBe(false);
    });

    it("loads nothing even with a stored grant", () => {
      storeConsent("granted");
      initAnalyticsConsent();

      expect(gaScripts()).toHaveLength(0);
      expect(sendTrackedEvent()).toHaveLength(0);
    });

    it("clears earlier _ga cookies without recording a choice", () => {
      setGaCookie();
      initAnalyticsConsent();

      expect(gaCookiePresent()).toBe(false);
      expect(localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
    });

    it("does not reopen the banner", () => {
      initAnalyticsConsent();

      useAnalyticsConsent().reopen();

      expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
    });
  });

  it("treats Do Not Track as an opt-out", () => {
    vi.stubGlobal("navigator", stubPrivacySignal({ doNotTrack: "1" }));
    initAnalyticsConsent();

    expect(useAnalyticsConsent().canChoose.value).toBe(false);
    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
  });
});
