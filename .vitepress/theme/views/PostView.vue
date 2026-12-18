<script setup lang="ts">
import { computed, ref } from "vue";
import { Post, PostSeries } from "@typedefs";
import resume from "@data/resume.ts";
import NewsletterTerminal from "@components/NewsletterTerminal.vue";
import PostAlertMessage from "@components/PostAlertMessage.vue";
import PostLightbox from "@components/PostLightbox.vue";
import PostSeriesNav from "@components/PostSeriesNav.vue";
import PostTableOfContents from "@components/PostTableOfContents.vue";
import PostUpdatedDate from "@components/PostUpdatedDate.vue";
import ResponsiveImage from "@components/ResponsiveImage.vue";
import StaticImage from "@components/StaticImage.vue";
import {
  archiveHref,
  hasFilterRoute,
  toFilterSlug,
  topicLabel,
} from "@utils/archive";
import type { PostHeader } from "@utils/postHeaders";
import { formatPostDateFor } from "@utils/formatDate";
import { zoomLabelFor } from "@utils/markdownZoomImages";

// The post body is the default slot: posts/[slug].md compiles it into that
// page's own chunk, so no page ships any other post's html.
// prevPost/nextPost (older/newer) come from findPostNeighbors at build time,
// so the page doesn't need the full post list to link them.
const {
  post,
  prevPost = null,
  nextPost = null,
  series = null,
  headers = [],
  updated = null,
} = defineProps<{
  post: Post;
  prevPost?: Post | null;
  nextPost?: Post | null;
  // From findPostSeries at build time; null when the post isn't in a series.
  series?: PostSeries | null;
  // The page's h2 headers VitePress extracted (page.headers); see markdown.headers in config.ts.
  headers?: PostHeader[];
  // ISO modified date from updatedDateFor at build time; null unless the post
  // was revised on a later day than it was published.
  updated?: string | null;
}>();

const lightbox = ref<{ src: string; alt: string } | null>(null);

// Production builds drop scheduled posts, so this only shows on previews and in
// dev, where PR preview links need them to render. PostAlertMessage renders
// nothing for an empty message.
const scheduledNotice = computed(() =>
  post.isScheduled ? `Scheduled for ${formatPostDateFor(post, "long")}` : "",
);

function openLightbox(src: string, alt: string) {
  lightbox.value = { src, alt };
}

function closeLightbox() {
  lightbox.value = null;
}

function openHeroLightbox() {
  openLightbox(post.frontmatter.image, post.frontmatter.title);
}

// An in-body image is zoomable unless it is a link (its click is a navigation).
function isZoomableImage(target: HTMLElement): target is HTMLImageElement {
  return target.tagName === "IMG" && !target.closest("a");
}

function openLightboxFromImage(image: HTMLImageElement) {
  const source = image.currentSrc || image.src;
  if (!source) {
    return;
  }
  openLightbox(source, image.alt);
}

function onArticleClick(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (!isZoomableImage(target)) {
    return;
  }
  openLightboxFromImage(target);
}

function onArticleKeydown(event: KeyboardEvent) {
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }
  const target = event.target as HTMLElement;
  if (!isZoomableImage(target)) {
    return;
  }
  // Stop Space from scrolling the page while activating the control.
  event.preventDefault();
  openLightboxFromImage(target);
}
</script>

<template>
  <div v-if="post" class="mx-auto max-w-180 px-8 pt-35 pb-24">
    <a
      href="/posts/"
      class="group text-fg-muted hover:text-accent mb-12 inline-flex items-center gap-1.5 font-mono text-[0.75rem] tracking-[0.02em] no-underline transition-colors"
    >
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        class="transition-transform group-hover:-translate-x-1"
      >
        <path
          d="M9 2L4 7L9 12"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      back to blog
    </a>

    <div class="mb-6 flex flex-wrap items-center gap-4">
      <span
        class="text-on-accent-dim bg-accent-dim rounded-xs px-2.5 py-1 font-mono text-[0.65rem] font-semibold tracking-[0.08em] uppercase"
      >
        {{ topicLabel(post.frontmatter.topic) }}
      </span>
      <span class="text-fg-subtle font-mono text-[0.72rem]">{{
        formatPostDateFor(post, "long")
      }}</span>
      <PostUpdatedDate :updated="updated" :date-is-valid="post.dateIsValid" />
      <span class="text-fg-subtle font-mono text-[0.72rem]">
        · {{ post.frontmatter.readTime }} min read
      </span>
    </div>

    <h1
      class="text-fluid-post-title tracking-tighter-2 mb-6 font-mono leading-[1.2] font-bold"
    >
      {{ post.frontmatter.title }}
    </h1>

    <p
      class="text-fg-muted border-accent mb-8 border-l-2 pl-5 text-[1.1rem] leading-[1.7]"
    >
      {{ post.frontmatter.description }}
    </p>

    <PostAlertMessage :message="post.frontmatter.alert_message" />

    <PostAlertMessage :message="scheduledNotice" />

    <div
      class="border-line mb-12 flex items-center gap-4 border-t border-b py-5"
    >
      <div
        class="bg-accent-dim border-accent h-10 w-10 shrink-0 overflow-hidden rounded-full border-2"
      >
        <StaticImage
          :src="resume.photo"
          alt="Dan Holloran"
          class="h-full w-full object-cover"
          width="40"
          height="40"
        />
      </div>
      <div class="flex-1">
        <div class="font-mono text-[0.8rem] font-semibold">Dan Holloran</div>
        <div class="text-fg-subtle font-mono text-[0.7rem]">
          {{ resume.headline }}
        </div>
      </div>
    </div>

    <div class="mb-12 aspect-video w-full overflow-hidden rounded bg-[#e8e6e1]">
      <ResponsiveImage
        :src="post.frontmatter.image"
        :version="post.imageVersion"
        variant="hero"
        sizes="(max-width: 767px) 100vw, 720px"
        class="focus-visible:outline-accent h-full w-full cursor-zoom-in object-cover focus-visible:outline-2 focus-visible:-outline-offset-3"
        :alt="post.frontmatter.title"
        fetchpriority="high"
        role="button"
        tabindex="0"
        aria-haspopup="dialog"
        :aria-label="zoomLabelFor(post.frontmatter.title)"
        @click="openHeroLightbox"
        @keydown.enter.prevent="openHeroLightbox"
        @keydown.space.prevent="openHeroLightbox"
      />
    </div>

    <PostTableOfContents :headers="headers" />

    <!-- Delegated handlers for zoomable images inside rendered markdown; the
      images themselves are the focusable, interactive elements. -->
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
    <article
      class="post-body text-fg text-base leading-[1.85]"
      @click="onArticleClick"
      @keydown="onArticleKeydown"
    >
      <slot />
    </article>

    <!-- DISCLAIMER -->
    <aside
      v-if="post.frontmatter.topic === 'finance'"
      class="border-line mt-14 flex gap-3.5 rounded border p-5"
      role="note"
      aria-label="Disclaimer"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        class="text-fg-subtle mt-0.5 shrink-0"
        aria-hidden="true"
      >
        <circle cx="9" cy="9" r="7.25"></circle>
        <path d="M9 5.5v4.5" stroke-linecap="round"></path>
        <circle
          cx="9"
          cy="12.6"
          r="0.55"
          fill="currentColor"
          stroke="none"
        ></circle>
      </svg>
      <p class="text-fg-muted m-0 font-mono text-[0.72rem] leading-[1.7]">
        <strong class="font-semibold">Disclaimer:</strong>
        This post is for educational and informational purposes only and is not
        financial, investment, or tax advice. Do your own research and consider
        consulting a licensed professional before making financial decisions.
      </p>
    </aside>

    <div class="border-line mt-12 border-t pt-8">
      <PostSeriesNav :series="series" />

      <div class="flex flex-wrap gap-2">
        <template v-for="tag in post.frontmatter.tags" :key="tag">
          <a
            v-if="hasFilterRoute(tag)"
            :href="archiveHref(1, { tagSlug: toFilterSlug(tag) })"
            class="text-fg-muted border-line tag-hover rounded-xs border px-2.5 py-1 font-mono text-[0.7rem] no-underline transition-colors"
          >
            #{{ tag }}
          </a>
          <span
            v-else
            class="text-fg-muted border-line rounded-xs border px-2.5 py-1 font-mono text-[0.7rem]"
          >
            #{{ tag }}
          </span>
        </template>
      </div>
    </div>

    <!-- NEWSLETTER · terminal block -->
    <NewsletterTerminal />

    <nav
      aria-label="Post navigation"
      class="border-line mt-16 grid grid-cols-2 gap-4 border-t pt-8 max-md:grid-cols-1"
    >
      <a
        v-if="prevPost"
        :href="prevPost.url"
        class="border-line hover:border-accent rounded border p-5 no-underline transition-colors"
      >
        <div
          class="text-fg-subtle mb-1.5 font-mono text-[0.65rem] tracking-[0.08em] uppercase"
        >
          ← Previous
        </div>
        <div
          class="text-fg font-mono text-[0.85rem] leading-[1.3] font-semibold"
        >
          {{ prevPost.frontmatter.title }}
        </div>
      </a>
      <div v-else></div>
      <a
        v-if="nextPost"
        :href="nextPost.url"
        class="border-line hover:border-accent rounded border p-5 text-right no-underline transition-colors"
      >
        <div
          class="text-fg-subtle mb-1.5 font-mono text-[0.65rem] tracking-[0.08em] uppercase"
        >
          Next →
        </div>
        <div
          class="text-fg font-mono text-[0.85rem] leading-[1.3] font-semibold"
        >
          {{ nextPost.frontmatter.title }}
        </div>
      </a>
    </nav>
  </div>

  <PostLightbox
    :src="lightbox?.src ?? null"
    :alt="lightbox?.alt"
    @close="closeLightbox"
  />

  <Teleport to="body">
    <div class="progress-bar"></div>
  </Teleport>
</template>

<style>
@reference "../style.css";

.post-body p {
  @apply mb-6;
}

.post-body :is(h2, h3, h4, h5, h6) {
  @apply scroll-mt-20;
}

.post-body h2 {
  @apply mt-12 mb-4 font-mono text-[1.4rem] font-bold;
  letter-spacing: -0.03em;
}

.post-body h3 {
  @apply text-fg-muted mt-8 mb-3 font-mono text-[1.1rem] font-semibold;
  letter-spacing: -0.02em;
}

.post-body a {
  @apply text-accent border-accent/30 hover:border-accent border-b no-underline transition-colors;
}

/* Heading permalinks: the anchor's only text is a zero-width space, so the
   visible "#" is generated. The anchor is out of flow right after the heading
   text, so showing it never shifts the heading and never wraps onto a line of
   its own. aria-label keeps the accessible name. Touch screens have no hover,
   so they always show it. */
.post-body .header-anchor {
  @apply absolute ml-2 border-b-0 font-mono;
  outline-offset: 3px;
}

.post-body .header-anchor::after {
  content: "#";
  content: "#" / "";
  opacity: 0;
  transition: opacity 0.2s;
}

.post-body :is(h2, h3, h4, h5, h6):hover > .header-anchor::after,
.post-body .header-anchor:focus-visible::after {
  opacity: 1;
}

.post-body .header-anchor:focus-visible {
  outline: 2px solid var(--color-accent);
}

@media (hover: none) {
  .post-body .header-anchor::after {
    opacity: 1;
  }
}

.post-body img {
  cursor: zoom-in;
}

.post-body img[role="button"]:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}

.post-body .lang {
  display: none;
}

.post-body [class*="language-"] {
  position: relative;
}

.post-body [class*="language-"] > button.copy {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 3;
  border: 1px solid var(--color-line);
  border-radius: 4px;
  width: 36px;
  height: 36px;
  background-color: var(--color-bg);
  opacity: 0;
  cursor: pointer;
  background-image: var(--icon-copy);
  background-position: 50%;
  background-size: 18px;
  background-repeat: no-repeat;
  transition:
    border-color 0.2s,
    background-color 0.2s,
    opacity 0.2s;
}

.post-body [class*="language-"]:hover > button.copy,
.post-body [class*="language-"] > button.copy:focus {
  opacity: 1;
}

.post-body [class*="language-"] > button.copy:hover,
.post-body [class*="language-"] > button.copy.copied {
  border-color: var(--color-accent);
  background-color: var(--color-accent-dim);
}

.post-body [class*="language-"] > button.copy.copied {
  border-radius: 0 4px 4px 0;
  background-image: var(--icon-copied);
}

.post-body [class*="language-"] > button.copy.copied::before,
.post-body [class*="language-"] > button.copy:hover.copied::before {
  content: "Copied";
  position: absolute;
  right: 100%;
  top: -1px;
  display: flex;
  align-items: center;
  border: 1px solid var(--color-accent);
  border-right: 0;
  border-radius: 4px 0 0 4px;
  padding: 0 10px;
  height: calc(100% + 2px);
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: var(--color-accent);
  background-color: var(--color-accent-dim);
  white-space: nowrap;
}

.post-body blockquote {
  @apply border-accent text-fg-muted my-8 border-l-2 pl-5 italic;
}

.post-body ul,
.post-body ol {
  @apply mb-6 pl-6;
}

/* Tailwind preflight strips list markers; posts need them back. */
.post-body ul {
  @apply list-disc;
}

.post-body ol {
  @apply list-decimal;
}

.post-body ul ul {
  @apply list-[circle];
}

.post-body li > ul,
.post-body li > ol {
  @apply mt-2 mb-0;
}

.post-body li {
  @apply mb-2 pl-1;
}

.post-body li::marker {
  @apply text-accent;
}

.post-body ol > li::marker {
  @apply font-mono text-[0.85em];
}

/* The wrapper scrolls wide tables on small screens so the table itself can stay
   display: table and fill the column when its content is narrow. */
.post-body .table-scroll {
  @apply border-line my-8 overflow-x-auto rounded border;
}

.post-body table {
  @apply w-full text-[0.9rem] leading-[1.6];
  border-collapse: collapse;
}

.post-body th,
.post-body td {
  @apply border-line border-b px-4 py-2.5 text-left align-top;
}

.post-body th {
  @apply bg-bg-soft text-fg-muted font-mono text-[0.7rem] font-semibold tracking-[0.08em] whitespace-nowrap uppercase;
}

.post-body tbody tr:last-child td {
  @apply border-b-0;
}

.post-body tbody tr:hover {
  @apply bg-bg-soft;
}

.post-body hr {
  @apply border-line my-12 border-t;
  border-style: solid;
}
</style>
