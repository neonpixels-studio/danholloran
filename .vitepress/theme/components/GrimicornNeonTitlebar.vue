<script setup lang="ts">
import { NEON_RAINBOW } from "@data/grimicornNeonTheme";
import { colorClass } from "@utils/themeColorClasses";

const TITLEBAR_DOT_COUNT = 3;

// Pink, yellow, green: the first rainbow stops, as the window dots.
const TITLEBAR_DOT_COLORS = NEON_RAINBOW.slice(0, TITLEBAR_DOT_COUNT);
</script>

<template>
  <div class="n-titlebar">
    <span
      v-for="dotColor in TITLEBAR_DOT_COLORS"
      :key="dotColor"
      class="n-dot"
      :class="colorClass('bg', dotColor)"
    ></span>
    <slot />
  </div>
</template>

<style scoped>
.n-titlebar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem 0.95rem;
  background: #050506;
  border-bottom: 1px solid #1c1c20;
}
.n-dot {
  display: inline-block;
  width: 11px;
  height: 11px;
  border-radius: 50%;
}
</style>
