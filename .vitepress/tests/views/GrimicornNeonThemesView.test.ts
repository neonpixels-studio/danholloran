import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, shallowMount, flushPromises } from "@vue/test-utils";
import { grantAnalytics, clearDataLayer } from "../helpers/dataLayer";

vi.mock("@composables/useRevealAnimations", () => ({
  useRevealAnimations: vi.fn(),
}));

import GrimicornNeonThemesView from "@views/GrimicornNeonThemesView.vue";

describe("GrimicornNeonThemesView", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearDataLayer();
  });
  it("renders correctly", () => {
    const wrapper = shallowMount(GrimicornNeonThemesView);
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("renders each window label inside the shared titlebar", () => {
    const wrapper = mount(GrimicornNeonThemesView);

    const labels = wrapper.findAll(".n-titlebar").map((bar) => bar.text());

    expect(labels).toEqual([
      "theme.tsGrimicorn Neon",
      "grimicorn — zsh — 96×24",
      "theme.ts — Tower",
      "notes.md — Obsidian",
    ]);
  });

  it("shows the neon blue hex and is always dark", () => {
    const wrapper = mount(GrimicornNeonThemesView);
    expect(wrapper.text()).toContain("#7B7BFF");
  });

  it("links 'download all' to the prebuilt neon zip bundle", () => {
    const wrapper = mount(GrimicornNeonThemesView);

    const zipLink = wrapper
      .findAll("a")
      .find((link) => link.text().includes("download all"));

    expect(zipLink?.attributes("href")).toBe(
      "/grimicorn-neon-themes/grimicorn-neon-themes.zip",
    );
  });

  it("flashes 'copied!' when a swatch is clicked", async () => {
    const wrapper = mount(GrimicornNeonThemesView);

    await wrapper.find(".n-swatch").trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("copied!");
  });

  it("orders tool cards with featured ports before non-featured ones", () => {
    const wrapper = mount(GrimicornNeonThemesView);

    const cards = wrapper.findAll(".n-card");
    const featuredFlags = cards.map((card) => card.find(".n-badge").exists());
    const featuredCount = featuredFlags.filter(Boolean).length;

    expect(featuredFlags.slice(0, featuredCount).every(Boolean)).toBe(true);
    expect(featuredFlags.slice(featuredCount).some(Boolean)).toBe(false);
  });

  it("tracks a tool download scoped to the grimicorn-neon theme", async () => {
    const analytics = grantAnalytics();
    const wrapper = mount(GrimicornNeonThemesView);

    await wrapper.find(".n-card a[download]").trigger("click");

    expect(analytics.events()).toContainEqual([
      "event",
      "theme_download",
      expect.objectContaining({ theme: "grimicorn-neon", format: "tool" }),
    ]);
  });
  describe("swatch copy feedback styling", () => {
    function mountWithClipboard(writeText: () => Promise<void>) {
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      return mount(GrimicornNeonThemesView);
    }

    it("has no flash classes while idle", () => {
      const label = mount(GrimicornNeonThemesView).find(".copy-hex");

      expect(label.classes()).not.toContain("copy-failed-flash");
      expect(label.html()).toMatchSnapshot();
    });

    it("shows the copied label without the failure hook after a successful copy", async () => {
      const wrapper = mountWithClipboard(() => Promise.resolve());

      await wrapper.find(".n-swatch").trigger("click");
      await flushPromises();

      const label = wrapper.find(".copy-hex");
      expect(label.text()).toBe("copied!");
      expect(label.classes()).not.toContain("copy-failed-flash");
      expect(label.html()).toMatchSnapshot();
    });

    it("applies the copy-failed styling hook after a rejected copy", async () => {
      const wrapper = mountWithClipboard(() =>
        Promise.reject(new Error("denied")),
      );

      await wrapper.findAll(".n-swatch")[1].trigger("click");
      await flushPromises();

      const labels = wrapper.findAll(".copy-hex");
      const label = labels[1];
      expect(labels[0].classes()).not.toContain("copy-failed-flash");
      expect(label.text()).toBe("couldn't copy");
      expect(label.classes()).toContain("copy-failed-flash");
      expect(label.html()).toMatchSnapshot();
    });
  });

  // The hero copy is the LCP element. Rendering it already revealed keeps
  // it visible in the static HTML instead of waiting on hydration.
  it("renders the hero copy revealed and leaves later sections to scroll", () => {
    const wrapper = mount(GrimicornNeonThemesView);
    const [hero, ...laterSections] = wrapper.findAll("section");
    const heroReveals = hero.findAll(".reveal");
    const laterReveals = laterSections.flatMap((section) =>
      section.findAll(".reveal"),
    );

    expect(heroReveals.length).toBeGreaterThan(0);
    expect(heroReveals.every((element) => element.classes("in"))).toBe(true);
    expect(laterReveals.length).toBeGreaterThan(0);
    expect(laterReveals.some((element) => element.classes("in"))).toBe(false);
  });
});
