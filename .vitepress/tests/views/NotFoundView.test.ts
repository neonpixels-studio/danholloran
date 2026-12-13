import { afterEach, describe, it, expect, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";

vi.mock("vitepress", () => ({
  useRoute: () => ({ path: "/missing-page" }),
}));

vi.mock("@composables/useRevealAnimations", () => ({
  useRevealAnimations: vi.fn(),
}));

vi.mock("@data/resume", () => ({
  getExperienceLength: () => 14,
}));

import NotFoundView from "@views/NotFoundView.vue";

describe("NotFoundView", () => {
  it("renders correctly", () => {
    const wrapper = shallowMount(NotFoundView);
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("opens search through a Vue handler, not an inline onclick attribute", async () => {
    const toggleClick = vi.fn();
    const toggle = document.createElement("button");
    toggle.id = "searchToggle";
    toggle.addEventListener("click", toggleClick);
    document.body.append(toggle);
    const wrapper = shallowMount(NotFoundView);
    const searchButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("search"));

    expect(searchButton).toBeDefined();
    expect(searchButton?.attributes("onclick")).toBeUndefined();
    await searchButton?.trigger("click");

    expect(toggleClick).toHaveBeenCalledTimes(1);
  });

  afterEach(() => {
    document.getElementById("searchToggle")?.remove();
  });
});
