<script setup lang="ts">
// Shared by HomeBlog's featured card, PostsView's list thumbnails, and
// PostView's hero — the one place that turns a post's original full-
// resolution frontmatter image into a <picture> serving avif/webp variants
// sized for the calling context. See responsiveImage.ts for the
// srcset/naming scheme and eligibility check, and generateImageVariants.ts
// for how the variant files are produced (and why a failed generation run
// fails the whole build rather than shipping a gap).
import { computed, useAttrs } from "vue";
import {
  POST_IMAGE_SIZE,
  resolveResponsiveImageSources,
  type ImageVariant,
} from "@utils/responsiveImage";

// Non-prop attrs (class, alt, event listeners, aria-*, fetchpriority, role,
// tabindex, …) are meant for the rendered <img>, not the <picture> wrapper,
// so fallthrough is disabled here and applied manually below.
defineOptions({ inheritAttrs: false });

const {
  src,
  variant,
  sizes,
  version = null,
} = defineProps<{
  // Root-absolute path to the original post image, e.g.
  // "/images/posts/some-post.jpg".
  src: string;
  variant: ImageVariant;
  // Passed straight through to each <source>/<img>'s `sizes` attribute; the
  // caller knows its own layout (card width vs. full-bleed hero).
  sizes: string;
  // The post's imageVersion, resolved at build time by imageVersionFor. Null
  // (or absent) means no variants exist, so only the original renders.
  version?: string | null;
}>();

const sources = computed(() =>
  version === null
    ? null
    : resolveResponsiveImageSources(src, variant, version),
);

// Caller-supplied width/height win over the post image defaults.
const attrs = useAttrs();
const imageAttributes = computed(() => ({ ...POST_IMAGE_SIZE, ...attrs }));
</script>

<template>
  <picture v-if="sources">
    <source :srcset="sources.avifSrcset" type="image/avif" :sizes="sizes" />
    <source :srcset="sources.webpSrcset" type="image/webp" :sizes="sizes" />
    <img :src="sources.fallbackSrc" alt="" v-bind="imageAttributes" />
  </picture>
  <!-- No generated variants for this src (see isVariantEligible) — render
       the original image directly rather than a <picture> pointing at urls
       nobody produced. -->
  <img v-else :src="src" alt="" v-bind="imageAttributes" />
</template>
