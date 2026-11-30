import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import type AnalyticsConsentBannerType from "@components/AnalyticsConsentBanner.vue";
import { GA_MEASUREMENT_ID } from "../../theme/utils/googleAnalytics";
import { silenceScriptLoading } from "../helpers/gaScript";

const CONSENT_STORAGE_KEY = "danholloran:analytics-consent";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const GA_SCRIPT_SELECTOR = 'script[src*="googletagmanager.com/gtag/js"]';

function gaScript(): Element | null {
  return document.querySelector(GA_SCRIPT_SELECTOR);
}

// The package remembers which window it configured, so each test loads a fresh copy.
let AnalyticsConsentBanner: typeof AnalyticsConsentBannerType;

describe("AnalyticsConsentBanner", () => {
  beforeEach(async () => {
    vi.resetModules();
    ({ default: AnalyticsConsentBanner } =
      await import("@components/AnalyticsConsentBanner.vue"));
    silenceScriptLoading();
    localStorage.clear();
  });

  afterEach(() => {
    gaScript()?.remove();
    delete (window as unknown as { dataLayer?: unknown }).dataLayer;
  });

  it("asks for consent without loading analytics", async () => {
    const wrapper = mount(AnalyticsConsentBanner);
    await flushPromises();

    expect(wrapper.find("section").exists()).toBe(true);
    expect(wrapper.findAll("button")).toHaveLength(2);
    expect(gaScript()).toBeNull();
  });

  it("links to the privacy note", async () => {
    const wrapper = mount(AnalyticsConsentBanner);
    await flushPromises();

    expect(wrapper.find('a[href="/privacy"]').exists()).toBe(true);
  });

  it("loads analytics only after Allow is clicked", async () => {
    const wrapper = mount(AnalyticsConsentBanner);
    await flushPromises();
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Allow")!
      .trigger("click");

    expect(gaScript()).not.toBeNull();
    expect(wrapper.find("section").exists()).toBe(false);
  });

  it("stays off and hides after Decline is clicked", async () => {
    const wrapper = mount(AnalyticsConsentBanner);
    await flushPromises();
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Decline")!
      .trigger("click");

    expect(gaScript()).toBeNull();
    expect(JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY)!).choice).toBe(
      "denied",
    );
    expect(
      (window as unknown as Record<string, unknown>)[
        `ga-disable-${GA_MEASUREMENT_ID}`
      ],
    ).toBe(true);
    expect(wrapper.find("section").exists()).toBe(false);
  });

  it("renders nothing when a choice is already stored", async () => {
    localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice: "denied", expiresAt: Date.now() + ONE_DAY_MS }),
    );
    const wrapper = mount(AnalyticsConsentBanner);
    await flushPromises();

    expect(wrapper.find("section").exists()).toBe(false);
  });
});
