import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import PostUpdatedDate from "@components/PostUpdatedDate.vue";

describe("PostUpdatedDate", () => {
  it("renders nothing without an updated date", () => {
    const wrapper = mount(PostUpdatedDate);
    expect(wrapper.text()).toBe("");
    expect(wrapper.find("time").exists()).toBe(false);
  });

  it("renders a time element in the long date format", () => {
    const wrapper = mount(PostUpdatedDate, {
      props: { updated: "2025-03-05T10:00:00.000Z" },
    });
    const time = wrapper.find("time");
    expect(time.attributes("datetime")).toBe("2025-03-05T10:00:00.000Z");
    expect(time.text()).toBe("March 5, 2025");
    expect(wrapper.text()).toContain("Updated March 5, 2025");
  });

  it("renders nothing when the post's date is flagged invalid", () => {
    const wrapper = mount(PostUpdatedDate, {
      props: { updated: "2025-03-05T10:00:00.000Z", dateIsValid: false },
    });
    expect(wrapper.find("time").exists()).toBe(false);
    expect(wrapper.text()).toBe("");
  });
});
