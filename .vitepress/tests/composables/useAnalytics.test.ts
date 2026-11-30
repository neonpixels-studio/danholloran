import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { trackGoogleAnalyticsEvent } from "@neon-pixels/consent";
import { useAnalytics } from "../../theme/composables/useAnalytics";
import { grantAnalytics, clearDataLayer } from "../helpers/dataLayer";

vi.mock("@neon-pixels/consent", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@neon-pixels/consent")>();
  return {
    ...original,
    trackGoogleAnalyticsEvent: vi.fn(original.trackGoogleAnalyticsEvent),
  };
});

const EVENT_NAME = "newsletter_subscribe";

describe("useAnalytics", () => {
  beforeEach(() => {
    vi.mocked(trackGoogleAnalyticsEvent).mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    clearDataLayer();
  });

  it("no-ops during SSR when window is undefined", () => {
    vi.stubGlobal("window", undefined);
    const { trackEvent } = useAnalytics();

    expect(() => trackEvent(EVENT_NAME)).not.toThrow();
    expect(trackGoogleAnalyticsEvent).not.toHaveBeenCalled();
  });

  it("queues nothing before analytics is granted", () => {
    const { trackEvent } = useAnalytics();

    trackEvent(EVENT_NAME);

    expect((window as unknown as { dataLayer?: unknown }).dataLayer).toBe(
      undefined,
    );
  });

  it("queues the event on the dataLayer in the shape gtag.js reads", () => {
    const analytics = grantAnalytics();
    const { trackEvent } = useAnalytics();

    trackEvent(EVENT_NAME);

    expect(analytics.events()).toEqual([["event", EVENT_NAME, {}]]);
    const queued = (window as unknown as { dataLayer: unknown[] }).dataLayer[0];
    expect(Array.isArray(queued)).toBe(false);
    expect(Object.prototype.toString.call(queued)).toBe("[object Arguments]");
  });

  it("forwards custom params", () => {
    const analytics = grantAnalytics();
    const { trackEvent } = useAnalytics();

    trackEvent(EVENT_NAME, { source: "banner" });

    expect(analytics.events()).toEqual([
      ["event", EVENT_NAME, { source: "banner" }],
    ]);
  });

  it("queues nothing after analytics is withdrawn", () => {
    const analytics = grantAnalytics();
    clearDataLayer();
    (window as unknown as { dataLayer: unknown[] }).dataLayer = [];
    const { trackEvent } = useAnalytics();

    trackEvent(EVENT_NAME);

    expect(analytics.events()).toEqual([]);
  });

  it("swallows a throwing helper and warns in dev", () => {
    vi.stubEnv("DEV", true);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(trackGoogleAnalyticsEvent).mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const { trackEvent } = useAnalytics();

    expect(() => trackEvent(EVENT_NAME)).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("swallows a throwing helper silently outside dev", () => {
    vi.stubEnv("DEV", false);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(trackGoogleAnalyticsEvent).mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const { trackEvent } = useAnalytics();

    expect(() => trackEvent(EVENT_NAME)).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });
});
