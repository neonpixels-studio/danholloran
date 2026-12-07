---
date: "2026-12-07T02:15:18.000-08:00"
tags: ["vue", "javascript", "typescript", "accessibility", "vue.js"]
draft: false
title: "Four Vue 3.5 APIs That Quietly Delete Boilerplate"
image: "/images/posts/four-vue-3-5-apis-that-quietly-delete-boilerplate.jpg"
topic: "development"
description: "Reactive props destructure, useTemplateRef, useId, and onWatcherCleanup each replace a Vue pattern you've copy-pasted for years. Here's how to switch."
---

Most Vue upgrades get judged by their headline feature. Vue 3.5's headline was a reactivity refactor that cut memory use by 56%, which is great, but you don't write any code to get it. The part that actually changes your components shipped further down the release notes: a handful of small APIs that each delete a pattern you've probably been copy-pasting for years.

If your codebase still has `withDefaults` wrappers, refs named to match template attributes, module-level ID counters, and `let cancelled = false` flags in watchers, this is your cleanup list. All four of these are stable in 3.5 and need no config.

## Reactive props destructure replaces withDefaults

Destructuring props in `<script setup>` used to silently break reactivity, so the official answer for defaults was `withDefaults()`. As of 3.5, destructured props stay reactive, and you can use plain JavaScript default values:

```ts
// Before
const props = withDefaults(
  defineProps<{ size?: "sm" | "md" | "lg"; label?: string }>(),
  { size: "md", label: "Submit" },
);

// After (Vue 3.5+)
const { size = "md", label = "Submit" } = defineProps<{
  size?: "sm" | "md" | "lg";
  label?: string;
}>();
```

The compiler rewrites every access to `size` into `props.size`, so templates and computeds track it as before. The one trap is passing a destructured prop somewhere that expects a reactive source. `size` is just a value at that moment, so you need a getter:

```ts
watch(size, onResize); // compile-time error
watch(() => size, onResize); // works

// composables should accept MaybeRefOrGetter and normalize with toValue()
useBreakpointClass(() => size);
```

If you find destructured props hard to spot in a long component, `@vue/language-tools` has an opt-in inlay hint that marks them.

## useTemplateRef stops the name-matching trick

Before 3.5, getting a DOM element meant declaring `const input = ref(null)` and hoping the variable name matched `ref="input"` in the template. It worked, but it was magic: rename one side and you got `null` with no warning, and dynamic ref names weren't supported because the compiler had to see the binding statically.

`useTemplateRef()` makes the link explicit with a string key:

```vue
<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";

const search = useTemplateRef<HTMLInputElement>("search-input");

onMounted(() => search.value?.focus());
</script>

<template>
  <input ref="search-input" type="search" />
</template>
```

Because matching happens at runtime, the key can be dynamic, and the variable name no longer matters. Vue's language tools autocomplete the key and warn when it doesn't exist in the template. `eslint-plugin-vue` also ships a `prefer-use-template-ref` rule if you want to enforce the switch across a team.

## useId kills the hydration-mismatch ID counter

Accessible forms need IDs: `for`/`id` pairs, `aria-describedby`, `aria-labelledby`. The classic shortcut is a module-level counter, which falls apart under SSR because the server and client can increment in a different order and produce mismatched IDs.

`useId()` generates an ID that is unique per app and stable across server and client renders:

```vue
<script setup lang="ts">
import { useId } from "vue";

const { label, hint } = defineProps<{ label: string; hint?: string }>();
const model = defineModel<string>({ required: true });

const id = useId();
const hintId = `${id}-hint`;
</script>

<template>
  <label :for="id">{{ label }}</label>
  <input
    :id="id"
    v-model="model"
    :aria-describedby="hint ? hintId : undefined"
  />
  <p v-if="hint" :id="hintId">{{ hint }}</p>
</template>
```

Call it once per component instance in `setup`, not inside a loop or a computed. If you render a list of fields, derive per-item IDs from one base ID (`${id}-${index}`) rather than calling it repeatedly.

## onWatcherCleanup ends stale-response races

The classic watcher bug: the user types fast, three requests go out, and the slowest one lands last and overwrites fresh data. Vue always had the `onCleanup` callback argument for this, but it was easy to forget and awkward to thread through helpers. 3.5 adds a globally importable `onWatcherCleanup()`:

```ts
import { ref, watch, onWatcherCleanup } from "vue";

type Product = { id: string; name: string };

const query = ref("");
const results = ref<Product[]>([]);

watch(query, (q) => {
  const controller = new AbortController();

  fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
    .then((r) => r.json())
    .then((data) => (results.value = data))
    .catch((err) => {
      if (err.name !== "AbortError") throw err;
    });

  onWatcherCleanup(() => controller.abort());
});
```

The catch is timing: `onWatcherCleanup` must be called during the synchronous part of the callback. Register it before any `await`, or it won't attach to the watcher. If your callback is async from the first line, either register cleanup at the top or fall back to the `onCleanup` third argument, which is bound to the watcher and doesn't have that restriction.

## Do the cleanup in one pass

None of these are urgent, and none of the old patterns are deprecated. That's exactly why they linger. Pick one component folder, swap `withDefaults` for destructured defaults, convert template refs, replace any hand-rolled ID helpers, and add cleanup to every watcher that fetches. Turn on `vue/prefer-use-template-ref` afterward so the old style doesn't creep back. The [Vue 3.5 announcement](https://blog.vuejs.org/posts/vue-3-5) and the [watchers guide](https://vuejs.org/guide/essentials/watchers.html#side-effect-cleanup) cover the remaining edge cases.
