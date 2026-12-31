// AppSearch and AppMobileMenu share one panel store and one body style, so this
// uses the real useNavPanels to exercise switching straight between them.
import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick, type Component } from "vue";
import { mockNavItems } from "../__fixtures__/mockData";

vi.mock("vitepress", () => ({
  useRouter: () => ({ go: vi.fn() }),
}));

vi.mock("@composables/useMainNav.ts", async () => {
  const { computed } = await import("vue");
  return { useMainNav: () => ({ navItems: computed(() => mockNavItems) }) };
});

vi.mock("@content/posts/search.data.ts", () => ({ data: [] }));
vi.mock("@data/staticSearch.data.ts", () => ({ data: [] }));

import AppSearch from "@components/AppSearch.vue";
import AppMobileMenu from "@components/AppMobileMenu.vue";
import { useNavPanels } from "@composables/useNavPanels.ts";

const { openSearch, openMobileMenu, closeAll } = useNavPanels();

let wrappers: VueWrapper[] = [];

function mountAll(components: Component[]) {
  wrappers = components.map((component) =>
    mount(component, { global: { stubs: { Teleport: true } } }),
  );
}

function unmountAll() {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers = [];
}

async function run(action: () => void) {
  action();
  await nextTick();
}

afterEach(() => {
  unmountAll();
  closeAll();
  document.body.style.overflow = "";
});

describe("search panel scroll lock", () => {
  it("locks the page while open and releases it on close", async () => {
    mountAll([AppSearch]);
    expect(document.body.style.overflow).toBe("");

    await run(openSearch);
    expect(document.body.style.overflow).toBe("hidden");

    await run(closeAll);
    expect(document.body.style.overflow).toBe("");
  });

  it("releases the page when unmounted while open", async () => {
    mountAll([AppSearch]);
    await run(openSearch);

    unmountAll();
    expect(document.body.style.overflow).toBe("");
  });
});

// Watchers run in mount order, so both orders are covered.
describe.each([
  ["search mounted first", [AppSearch, AppMobileMenu]],
  ["mobile menu mounted first", [AppMobileMenu, AppSearch]],
])("switching panels with %s", (_label, components) => {
  it.each([
    ["search to mobile menu", openSearch, openMobileMenu],
    ["mobile menu to search", openMobileMenu, openSearch],
  ])("stays locked from %s", async (_direction, openFirst, openSecond) => {
    mountAll(components);
    await run(openFirst);

    await run(openSecond);
    expect(document.body.style.overflow).toBe("hidden");

    await run(closeAll);
    expect(document.body.style.overflow).toBe("");
  });
});
