import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import GrimicornNeonTitlebar from "@components/GrimicornNeonTitlebar.vue";

const DOT_COUNT = 3;

describe("GrimicornNeonTitlebar", () => {
  it("renders correctly", () => {
    const wrapper = mount(GrimicornNeonTitlebar, {
      slots: { default: '<span class="label">theme.ts</span>' },
    });
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("renders three dots before the slot content", () => {
    const wrapper = mount(GrimicornNeonTitlebar, {
      slots: { default: "<em>label</em>" },
    });
    const children = Array.from((wrapper.element as HTMLElement).children);

    const dots = children.slice(0, DOT_COUNT);

    expect(wrapper.findAll(".n-dot")).toHaveLength(DOT_COUNT);
    expect(dots.every((child) => child.classList.contains("n-dot"))).toBe(true);
    expect(children[DOT_COUNT]?.tagName).toBe("EM");
  });

  it("colors the dots pink, yellow, green with classes, not style", () => {
    const wrapper = mount(GrimicornNeonTitlebar);
    const dots = wrapper.findAll(".n-dot");

    expect(
      dots.map((dot) =>
        dot.classes().find((name) => name.startsWith("hex-bg-")),
      ),
    ).toEqual(["hex-bg-ff2d9b", "hex-bg-facc15", "hex-bg-a3e635"]);
    expect(dots.every((dot) => dot.attributes("style") === undefined)).toBe(
      true,
    );
  });
});
