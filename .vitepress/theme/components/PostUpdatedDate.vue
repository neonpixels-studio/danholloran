<script setup lang="ts">
import { computed } from "vue";
import { formatPostDate } from "@utils/formatDate";

const { updated = null, dateIsValid = true } = defineProps<{
  // ISO modified date from updatedDateFor; null renders nothing.
  updated?: string | null;
  // Post.dateIsValid, so a post flagged invalid never shows a date.
  dateIsValid?: boolean;
}>();

const label = computed(() => formatPostDate(updated, "long", dateIsValid));
</script>

<template>
  <span v-if="updated" class="text-fg-subtle font-mono text-[0.72rem]">
    · Updated <time :datetime="updated">{{ label }}</time>
  </span>
</template>
