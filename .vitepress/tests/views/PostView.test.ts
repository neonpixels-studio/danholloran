import { describe, it, expect, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import { mockResume, mockPosts } from "../__fixtures__/mockData";

vi.mock("@data/resume.ts", () => ({
  default: mockResume,
}));

import PostView from "@views/PostView.vue";
import PostAlertMessage from "@components/PostAlertMessage.vue";
import PostLightbox from "@components/PostLightbox.vue";
import PostSeriesNav from "@components/PostSeriesNav.vue";
import PostUpdatedDate from "@components/PostUpdatedDate.vue";
import PostTableOfContents from "@components/PostTableOfContents.vue";
import { toFilterSlug } from "@utils/archive";
import { findPostNeighbors } from "@utils/postViews";
import type { Post } from "@typedefs";

// The props posts/[slug].md passes: the post plus the neighbors postPageData.ts
// finds for it at build time.
function postProps(post: Post, posts: Post[]) {
  const neighbors = findPostNeighbors(posts, post.frontmatter.slug);
  if (!neighbors) {
    throw new Error(`${post.frontmatter.slug} is not in the post list`);
  }
  return neighbors;
}

// posts/[slug].md passes the compiled post body as PostView's default slot.
function mountWithBody(body: string) {
  return shallowMount(PostView, {
    props: postProps(mockPosts[0], mockPosts),
    slots: { default: body },
  });
}

describe("PostView", () => {
  it("renders correctly", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("passes the page headers to the table of contents", () => {
    const headers = [{ level: 2, title: "Intro", link: "#intro" }];
    const wrapper = shallowMount(PostView, {
      props: { ...postProps(mockPosts[0], mockPosts), headers },
    });
    expect(wrapper.findComponent(PostTableOfContents).props("headers")).toEqual(
      headers,
    );
  });

  it("renders with prev and next navigation when post is mid-list", () => {
    const [first, second] = mockPosts;
    const threePosts = [
      first,
      second,
      {
        ...second,
        url: "/posts/third",
        frontmatter: {
          ...second.frontmatter,
          slug: "third",
          title: "Third Post",
        },
      },
    ];
    const wrapper = shallowMount(PostView, {
      props: postProps(threePosts[1], threePosts),
    });
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("renders the frontmatter alert_message as a notice banner", () => {
    const alertPost = {
      ...mockPosts[0],
      frontmatter: {
        ...mockPosts[0].frontmatter,
        alert_message: "This project is no longer maintained.",
      },
    };
    const wrapper = shallowMount(PostView, {
      props: postProps(alertPost, [alertPost]),
    });
    const banner = wrapper.findComponent(PostAlertMessage);
    expect(banner.props("message")).toBe(
      "This project is no longer maintained.",
    );
  });

  it("passes no message to the banner when alert_message is absent", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.findComponent(PostAlertMessage).props("message")).toBe(
      undefined,
    );
  });

  it("shows a scheduled notice with the publish date on a scheduled post", () => {
    const scheduledPost = { ...mockPosts[0], isScheduled: true };
    const wrapper = shallowMount(PostView, {
      props: postProps(scheduledPost, [scheduledPost]),
    });
    const banners = wrapper.findAllComponents(PostAlertMessage);
    expect(banners.map((banner) => banner.props("message"))).toContain(
      "Scheduled for January 1, 2025",
    );
  });

  it("shows no scheduled notice on a published post", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    const messages = wrapper
      .findAllComponents(PostAlertMessage)
      .map((banner) => banner.props("message"));
    expect(messages.some((message) => message?.startsWith("Scheduled"))).toBe(
      false,
    );
  });

  it("passes the build-time series to the series nav", () => {
    const series = {
      name: "A series",
      part: 1,
      total: 1,
      parts: [{ title: "First", url: "/posts/first-post" }],
    };
    const wrapper = shallowMount(PostView, {
      props: { ...postProps(mockPosts[0], mockPosts), series },
    });
    expect(wrapper.findComponent(PostSeriesNav).props("series")).toEqual(
      series,
    );
  });

  it("shows the finance disclaimer for finance posts", () => {
    const financePost = {
      ...mockPosts[0],
      frontmatter: { ...mockPosts[0].frontmatter, topic: "finance" },
    };
    const wrapper = shallowMount(PostView, {
      props: postProps(financePost, [financePost]),
    });
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("hides the finance disclaimer for non-finance posts", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.find("aside[aria-label='Disclaimer']").exists()).toBe(false);
    expect(wrapper.html()).toMatchSnapshot();
  });

  it("opens the lightbox with the hero image when it is clicked", async () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(null);

    await wrapper
      .find(`responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`)
      .trigger("click");

    const lightbox = wrapper.findComponent(PostLightbox);
    expect(lightbox.props("src")).toBe(mockPosts[0].frontmatter.image);
    expect(lightbox.props("alt")).toBe(mockPosts[0].frontmatter.title);
  });

  it("closes the lightbox when PostLightbox emits close", async () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    await wrapper
      .find(`responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`)
      .trigger("click");
    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(
      mockPosts[0].frontmatter.image,
    );

    wrapper.findComponent(PostLightbox).vm.$emit("close");
    await wrapper.vm.$nextTick();

    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(null);
  });

  it("prioritizes the hero image and reserves its space without lazy loading", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    const hero = wrapper.find(
      `responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`,
    );

    // Hero is the LCP: prioritize its fetch and never defer it.
    expect(hero.attributes("fetchpriority")).toBe("high");
    expect(hero.attributes("loading")).toBeUndefined();
    // The aspect-video wrapper reserves the hero's box before it loads, so the
    // hero needs no intrinsic width/height to avoid CLS.
    expect(hero.element.parentElement?.className).toContain("aspect-video");
  });

  it("crops the hero to its 16:9 box instead of stretching it", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    const hero = wrapper.find(
      `responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`,
    );

    expect(hero.classes()).toContain("object-cover");
  });

  it("exposes the hero image as a keyboard-operable control", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    const hero = wrapper.find(
      `responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`,
    );

    expect(hero.attributes("role")).toBe("button");
    expect(hero.attributes("tabindex")).toBe("0");
    expect(hero.attributes("aria-label")).toBe(
      `Zoom image: ${mockPosts[0].frontmatter.title}`,
    );
  });

  it("opens the lightbox when Enter is pressed on the hero image", async () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(null);

    await wrapper
      .find(`responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`)
      .trigger("keydown", { key: "Enter" });

    const lightbox = wrapper.findComponent(PostLightbox);
    expect(lightbox.props("src")).toBe(mockPosts[0].frontmatter.image);
    expect(lightbox.props("alt")).toBe(mockPosts[0].frontmatter.title);
  });

  it("opens the lightbox when Space is pressed on the hero image", async () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });

    await wrapper
      .find(`responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`)
      .trigger("keydown", { key: " " });

    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(
      mockPosts[0].frontmatter.image,
    );
  });

  // Zoom-control attributes (role/tabindex/aria-haspopup/aria-label) are
  // baked into the body at markdown build time (markdownZoomImages.ts), so
  // this fixture pre-declares them as the real pipeline would; PostView's
  // job is only wiring the click/keydown interaction on top.
  it("opens the lightbox when Enter is pressed on an operable in-body image", async () => {
    const wrapper = mountWithBody(
      "<p>Body</p>" +
        '<img src="/images/posts/inline.jpg" alt="Inline diagram" ' +
        'role="button" tabindex="0" aria-haspopup="dialog" ' +
        'aria-label="Zoom image: Inline diagram" />',
    );

    const inlineImage = wrapper.find("article img");
    expect(inlineImage.attributes("role")).toBe("button");
    expect(inlineImage.attributes("tabindex")).toBe("0");
    expect(inlineImage.attributes("aria-label")).toBe(
      "Zoom image: Inline diagram",
    );

    await inlineImage.trigger("keydown", { key: "Enter" });

    const lightbox = wrapper.findComponent(PostLightbox);
    // happy-dom resolves img.src to an absolute URL, so match the path suffix.
    expect(lightbox.props("src")).toContain("/images/posts/inline.jpg");
    expect(lightbox.props("alt")).toBe("Inline diagram");
  });

  it("does not make linked in-body images zoom controls", async () => {
    const wrapper = mountWithBody(
      '<a href="/x"><img src="/images/posts/linked.jpg" alt="Linked" /></a>',
    );

    const linkedImage = wrapper.find("article img");
    expect(linkedImage.attributes("role")).toBeUndefined();
    expect(linkedImage.attributes("tabindex")).toBeUndefined();

    await linkedImage.trigger("keydown", { key: "Enter" });
    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(null);
  });

  it("prevents the default Space action on the hero image", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });

    const hero = wrapper.find(
      `responsive-image-stub[src='${mockPosts[0].frontmatter.image}']`,
    ).element;
    const event = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    hero.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it("prevents the default Space action so the page does not scroll", async () => {
    const wrapper = mountWithBody(
      '<img src="/images/posts/inline.jpg" alt="Inline diagram" />',
    );

    const image = wrapper.find("article img").element;
    const event = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    image.dispatchEvent(event);
    await wrapper.vm.$nextTick();

    expect(event.defaultPrevented).toBe(true);
    // preventDefault alone is not enough — the control must also open.
    expect(wrapper.findComponent(PostLightbox).props("src")).toContain(
      "/images/posts/inline.jpg",
    );
  });

  it("ignores keys other than Enter and Space on in-body images", async () => {
    const wrapper = mountWithBody(
      '<img src="/images/posts/inline.jpg" alt="Inline diagram" />',
    );

    await wrapper.find("article img").trigger("keydown", { key: "a" });
    expect(wrapper.findComponent(PostLightbox).props("src")).toBe(null);
  });

  // The click/keydown delegation is bound once on the <article>, so it must
  // keep routing interaction to the slotted body after the post prop changes
  // (client-side navigation between posts reuses the component).
  it("keeps routing in-body image interaction after the post changes", async () => {
    const wrapper = mountWithBody(
      '<img src="/images/posts/next.jpg" alt="Next diagram" ' +
        'role="button" tabindex="0" aria-haspopup="dialog" ' +
        'aria-label="Zoom image: Next diagram" />',
    );

    await wrapper.setProps({ post: mockPosts[1] });

    const inlineImage = wrapper.find("article img");
    await inlineImage.trigger("keydown", { key: "Enter" });

    const lightbox = wrapper.findComponent(PostLightbox);
    expect(lightbox.props("src")).toContain("/images/posts/next.jpg");
    expect(lightbox.props("alt")).toBe("Next diagram");
  });

  it("renders the slotted post body inside the article", () => {
    const wrapper = mountWithBody("<p>Slotted body</p>");

    expect(wrapper.find("article.post-body p").text()).toBe("Slotted body");
  });

  it("links each tag to its crawlable tag archive route", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    const tagLinks = wrapper.findAll("a[href^='/posts/tag/']");
    expect(tagLinks).toHaveLength(mockPosts[0].frontmatter.tags.length);
    tagLinks.forEach((link, i) => {
      expect(link.attributes("href")).toBe(
        `/posts/tag/${toFilterSlug(mockPosts[0].frontmatter.tags[i])}`,
      );
    });
  });

  it("renders a route-less tag as plain text, not a dead link", () => {
    const post = {
      ...mockPosts[0],
      frontmatter: { ...mockPosts[0].frontmatter, tags: ["→", "react"] },
    };
    const wrapper = shallowMount(PostView, {
      props: { post },
    });
    // The unroutable tag has no /posts/tag/ link, the routable one does.
    expect(wrapper.findAll("a[href^='/posts/tag/']")).toHaveLength(1);
    expect(wrapper.html()).toContain("#→");
    expect(wrapper.html()).not.toContain('href="/posts/tag/"');
  });

  it("renders the date fallback when the post's date is flagged invalid", () => {
    const flaggedPost = { ...mockPosts[0], dateIsValid: false };
    const wrapper = shallowMount(PostView, {
      props: postProps(flaggedPost, [flaggedPost]),
    });
    expect(wrapper.text()).toContain("Unknown date");
    expect(wrapper.text()).not.toContain("January 1, 2025");
  });

  it("renders the long date for a valid post", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.text()).toContain("January 1, 2025");
  });

  it("passes the updated date and validity flag to PostUpdatedDate", () => {
    const wrapper = shallowMount(PostView, {
      props: {
        ...postProps(mockPosts[0], mockPosts),
        updated: "2025-03-05T10:00:00.000Z",
      },
    });
    const updatedDate = wrapper.findComponent(PostUpdatedDate);
    expect(updatedDate.props("updated")).toBe("2025-03-05T10:00:00.000Z");
    expect(updatedDate.props("dateIsValid")).toBe(true);
  });

  it("passes a flagged-invalid post's validity to PostUpdatedDate", () => {
    const flaggedPost = { ...mockPosts[0], dateIsValid: false };
    const wrapper = shallowMount(PostView, {
      props: {
        ...postProps(flaggedPost, [flaggedPost]),
        updated: "2025-03-05T10:00:00.000Z",
      },
    });
    expect(wrapper.findComponent(PostUpdatedDate).props("dateIsValid")).toBe(
      false,
    );
  });

  it("passes no updated date by default", () => {
    const wrapper = shallowMount(PostView, {
      props: postProps(mockPosts[0], mockPosts),
    });
    expect(wrapper.findComponent(PostUpdatedDate).props("updated")).toBeNull();
  });
});
