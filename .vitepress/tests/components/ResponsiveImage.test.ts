import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import ResponsiveImage from "@components/ResponsiveImage.vue";

// A post's build-time imageVersion (see imageVersionFor).
const VERSION = "0123456789";

describe("ResponsiveImage", () => {
  it("renders a picture with avif/webp sources and an original-image fallback", () => {
    const wrapper = mount(ResponsiveImage, {
      props: {
        src: "/images/posts/some-post.jpg",
        variant: "thumb",
        sizes: "(max-width: 767px) 100vw, 320px",
        version: VERSION,
      },
      attrs: { alt: "Some post thumbnail", class: "h-full w-full" },
    });

    expect(wrapper.html()).toMatchSnapshot();
  });

  it("forwards non-prop attrs (class, alt, listeners) to the <img>, not <picture>", () => {
    let clicked = false;
    const wrapper = mount(ResponsiveImage, {
      props: {
        src: "/images/posts/some-post.jpg",
        variant: "hero",
        sizes: "(max-width: 767px) 100vw, 720px",
        version: VERSION,
      },
      attrs: {
        alt: "Some post hero",
        class: "cursor-zoom-in",
        onClick: () => {
          clicked = true;
        },
      },
    });

    const picture = wrapper.find("picture");
    const img = wrapper.find("img");
    expect(picture.classes()).not.toContain("cursor-zoom-in");
    expect(img.classes()).toContain("cursor-zoom-in");
    expect(img.attributes("alt")).toBe("Some post hero");

    img.trigger("click");
    expect(clicked).toBe(true);
  });

  it("points the fallback <img> at the original, unprocessed src", () => {
    const wrapper = mount(ResponsiveImage, {
      props: {
        src: "/images/posts/some-post.jpg",
        variant: "hero",
        sizes: "100vw",
        version: VERSION,
      },
    });

    expect(wrapper.find("img").attributes("src")).toBe(
      "/images/posts/some-post.jpg",
    );
  });

  it("renders a plain <img> with no <picture> for a src no variants were generated for", () => {
    const wrapper = mount(ResponsiveImage, {
      props: {
        src: "/images/posts/legacy-screenshot.gif",
        variant: "thumb",
        sizes: "320px",
      },
      attrs: { alt: "Legacy screenshot" },
    });

    expect(wrapper.find("picture").exists()).toBe(false);
    const img = wrapper.find("img");
    expect(img.exists()).toBe(true);
    expect(img.attributes("src")).toBe("/images/posts/legacy-screenshot.gif");
    expect(img.attributes("alt")).toBe("Legacy screenshot");
  });

  it("renders a plain <img> for an image without a build-time version", () => {
    const wrapper = mount(ResponsiveImage, {
      props: {
        src: "/images/posts/some-post.jpg",
        variant: "thumb",
        sizes: "320px",
        version: null,
      },
    });

    expect(wrapper.find("picture").exists()).toBe(false);
    expect(wrapper.find("img").attributes("src")).toBe(
      "/images/posts/some-post.jpg",
    );
  });

  it("defaults alt to empty (decorative) when none is passed, in both branches", () => {
    const withSources = mount(ResponsiveImage, {
      props: {
        src: "/images/posts/some-post.jpg",
        variant: "thumb",
        sizes: "100vw",
        version: VERSION,
      },
    });
    const withoutSources = mount(ResponsiveImage, {
      props: { src: "/images/logo.svg", variant: "thumb", sizes: "100vw" },
    });

    expect(withSources.find("img").attributes("alt")).toBe("");
    expect(withoutSources.find("img").attributes("alt")).toBe("");
  });

  it("gives the <img> explicit width/height, which caller attrs override", () => {
    const props = {
      src: "/images/posts/some-post.jpg",
      variant: "thumb" as const,
      sizes: "100vw",
    };
    const withSources = mount(ResponsiveImage, {
      props: { ...props, version: VERSION },
    }).find("img");
    const withoutSources = mount(ResponsiveImage, { props }).find("img");
    const overridden = mount(ResponsiveImage, {
      props,
      attrs: { width: "50", height: "25" },
    }).find("img");

    expect(withSources.attributes("width")).toBe("1200");
    expect(withSources.attributes("height")).toBe("630");
    expect(withoutSources.attributes("width")).toBe("1200");
    expect(withoutSources.attributes("height")).toBe("630");
    expect(overridden.attributes("width")).toBe("50");
    expect(overridden.attributes("height")).toBe("25");
  });
});
