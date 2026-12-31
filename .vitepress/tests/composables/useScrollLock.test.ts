import { describe, it, expect, afterEach } from "vitest";
import { defineComponent, nextTick, ref, h } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { useScrollLock } from "../../theme/composables/useScrollLock";

let wrappers: VueWrapper[] = [];

function mountLock(initiallyLocked = false) {
  const isLocked = ref(initiallyLocked);
  const Harness = defineComponent({
    setup() {
      useScrollLock(isLocked);
      return () => h("div");
    },
  });
  const wrapper = mount(Harness);
  wrappers.push(wrapper);
  return { wrapper, isLocked };
}

describe("useScrollLock", () => {
  afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.style.overflow = "";
  });

  it("locks and releases the page as the flag changes", async () => {
    const { isLocked } = mountLock();
    expect(document.body.style.overflow).toBe("");

    isLocked.value = true;
    await nextTick();
    expect(document.body.style.overflow).toBe("hidden");

    isLocked.value = false;
    await nextTick();
    expect(document.body.style.overflow).toBe("");
  });

  it("locks when mounted already active and releases on unmount", () => {
    const { wrapper } = mountLock(true);
    expect(document.body.style.overflow).toBe("hidden");

    wrapper.unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("stays locked until the last holder releases", async () => {
    const first = mountLock(true);
    const second = mountLock(true);

    first.isLocked.value = false;
    await nextTick();
    expect(document.body.style.overflow).toBe("hidden");

    second.wrapper.unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("leaves the lock in place when an inactive holder unmounts", () => {
    mountLock(true);
    const inactive = mountLock();

    inactive.wrapper.unmount();
    expect(document.body.style.overflow).toBe("hidden");
  });
});
