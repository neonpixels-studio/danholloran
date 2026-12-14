import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  createMemoryStorage,
  stubPrivacySignal,
} from "@neon-pixels/consent/testing";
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

function disableFlag(): unknown {
  return (window as unknown as Record<string, unknown>)[GA_DISABLE_FLAG];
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
    delete (window as unknown as Record<string, unknown>)[GA_DISABLE_FLAG];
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
    expect(disableFlag()).toBe(true);
    expect(sendTrackedEvent()).toHaveLength(1);
  });

  it("sends events to the dataLayer only after a grant", () => {
    initAnalyticsConsent();
    expect(sendTrackedEvent()).toHaveLength(0);

    useAnalyticsConsent().accept();

    expect(sendTrackedEvent()).toEqual([["event", "probe", {}]]);
  });

  it("loads again after decline then accept without a reload", () => {
    initAnalyticsConsent();
    useAnalyticsConsent().decline();

    useAnalyticsConsent().reopen();
    useAnalyticsConsent().accept();

    expect(gaScripts()).toHaveLength(1);
    expect(disableFlag()).toBe(false);
    expect(sendTrackedEvent()).toHaveLength(1);
  });

  it("re-enables events after accept, decline, accept", () => {
    initAnalyticsConsent();
    useAnalyticsConsent().accept();
    useAnalyticsConsent().decline();
    expect(disableFlag()).toBe(true);

    useAnalyticsConsent().accept();

    expect(gaScripts()).toHaveLength(1);
    expect(disableFlag()).toBe(false);
    expect(sendTrackedEvent()).toHaveLength(1);
  });

  it("asks again and loads nothing when a stored grant has expired", () => {
    localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice: "granted", expiresAt: Date.now() - 1 }),
    );
    initAnalyticsConsent();

    expect(gaScripts()).toHaveLength(0);
    expect(useAnalyticsConsent().bannerVisible.value).toBe(true);
  });

  it("survives blocked localStorage and still applies Accept for the page view", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });

    expect(() => initAnalyticsConsent()).not.toThrow();
    expect(useAnalyticsConsent().bannerVisible.value).toBe(true);

    useAnalyticsConsent().accept();

    expect(gaScripts()).toHaveLength(1);

    useAnalyticsConsent().decline();

    expect(useAnalyticsConsent().bannerVisible.value).toBe(false);
    expect(useAnalyticsConsent().state.value).toBe("denied");
    expect(disableFlag()).toBe(true);
    expect(sendTrackedEvent()).toHaveLength(0);
  });

  it("does not bring a legacy grant back after Decline when storage refuses writes", () => {
    const fullStorage = createMemoryStorage();
    fullStorage.setItem(LEGACY_CONSENT_STORAGE_KEY, "granted");
    fullStorage.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    vi.stubGlobal("localStorage", fullStorage);
    initAnalyticsConsent();
    // @neon-pixels/consent 0.12 no longer honors a legacy grant it cannot migrate.
    expect(gaScripts()).toHaveLength(0);
    expect(fullStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();

    useAnalyticsConsent().decline();

    expect(fullStorage.getItem(LEGACY_CONSENT_STORAGE_KEY)).toBeNull();
    expect(useAnalyticsConsent().state.value).toBe("denied");
    expect(disableFlag()).toBe(true);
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

  it("hides the reopen control when a privacy signal appears after init", () => {
    const browserNavigator = stubPrivacySignal({});
    vi.stubGlobal("navigator", browserNavigator);
    initAnalyticsConsent();
    expect(useAnalyticsConsent().canChoose.value).toBe(true);

    browserNavigator.globalPrivacyControl = true;
    useAnalyticsConsent().accept();

    expect(gaScripts()).toHaveLength(0);
    expect(useAnalyticsConsent().canChoose.value).toBe(false);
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
