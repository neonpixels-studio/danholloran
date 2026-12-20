---
date: "2026-12-20T02:14:05.000-08:00"
tags: ["vue", "nuxt.js", "typescript"]
draft: false
title: "Nuxt Named Views: One Route, Two Outlets, No Sidebar Store"
image: "/images/posts/nuxt-named-views-one-route-two-outlets-no-sidebar-store.jpg"
topic: "development"
description: "Nuxt 4.5 maps file-based routes to named <NuxtPage> outlets, so each route can ship its own sidebar without a store, a teleport, or a giant v-if."
---

Every dashboard eventually grows a context panel. The inbox route wants a folder list beside it, the settings route wants a table of contents, and the report route wants a filter drawer. In a Nuxt app the usual fix is one of three hacks: a shared layout with a `v-if` ladder keyed on `route.name`, a Pinia store that each page writes its "sidebar config" into, or a `<Teleport>` that lets each page push markup into a slot it doesn't own. All three work, and all three put the sidebar's logic far away from the route that decides what it should show.

Vue Router has had a cleaner answer for years: named views, where one route renders different components into several outlets at once. Nuxt's file-based routing just never exposed it. As of [Nuxt 4.5](https://nuxt.com/blog/v4-5), it does, through a filename convention.

## The `name@view.vue` convention

A named view is a sibling file next to the normal route file, with the outlet name after an `@`:

```bash
app/pages/
  dashboard.vue
  dashboard/
    inbox.vue
    inbox@sidebar.vue
    reports.vue
    reports@sidebar.vue
    settings.vue
```

The parent page renders one `<NuxtPage>` per outlet and gives the extra ones a `name`:

```vue
<!-- app/pages/dashboard.vue -->
<template>
  <div class="dashboard">
    <main>
      <NuxtPage />
    </main>
    <aside class="context-panel">
      <NuxtPage name="sidebar" />
    </aside>
  </div>
</template>
```

Visit `/dashboard/inbox` and `inbox.vue` lands in the default outlet while `inbox@sidebar.vue` lands in the `sidebar` one. Visit `/dashboard/settings` and the sidebar outlet renders nothing, because there is no `settings@sidebar.vue`. Each route owns its panel, and the panel lives one filename away from the page it belongs to.

Under the hood this is the Vue Router feature, unchanged. The generated route record gets a `components` map (`default` plus `sidebar`) instead of a single `component`, so anything you already know from the [Vue Router named views guide](https://router.vuejs.org/guide/essentials/named-views.html) still applies.

## Sharing data between the two halves

The obvious question is how the sidebar and the main view talk to each other, since they are now separate components. The answer is that they mostly shouldn't need to: both read the same route, so the URL is the shared state.

```vue
<!-- app/pages/dashboard/reports@sidebar.vue -->
<script setup lang="ts">
const route = useRoute();
const range = computed({
  get: () => (route.query.range as string) ?? "30d",
  set: (value) => navigateTo({ query: { ...route.query, range: value } }),
});
</script>

<template>
  <fieldset>
    <legend>Date range</legend>
    <label v-for="r in ['7d', '30d', '90d']" :key="r">
      <input v-model="range" type="radio" :value="r" />
      {{ r }}
    </label>
  </fieldset>
</template>
```

```vue
<!-- app/pages/dashboard/reports.vue -->
<script setup lang="ts">
const route = useRoute();
const range = computed(() => (route.query.range as string) ?? "30d");

const { data: report } = await useFetch("/api/reports", {
  key: "dashboard-report",
  query: { range },
});
</script>
```

The filter drawer writes to the query string, the report reads from it, and the back button, shareable links, and SSR all work without extra code. If the sidebar also needs the fetched data (say, to show row counts per filter), call `useFetch` with the same explicit `key` in both files so they share one cache entry instead of firing two requests. Being explicit about the key costs one line and removes any doubt about whether two call sites will dedupe.

## The rules that will trip you up

Named views are a thin layer over Vue Router, and the [pages docs](https://nuxt.com/docs/4.x/directory-structure/app/pages#named-views) are clear about where the seams are.

**Page meta comes from the default file only.** `definePageMeta` inside `inbox@sidebar.vue` is ignored. Middleware, layout, `validate`, keys, and transitions all belong in `inbox.vue`. That's the right call, because a route can only have one set of guards, but it means a sidebar can't quietly add its own middleware. If the panel needs auth, the route needs auth.

**No per-view rendering modes.** You can't make the main view server-rendered and the sidebar `.client.vue`. The parent page's mode applies to everything. If one panel depends on browser-only APIs, wrap that part in `<ClientOnly>` inside the view.

**Empty outlets stay empty.** A route without an `@sidebar` sibling renders nothing into `<NuxtPage name="sidebar" />`, but your `<aside>` wrapper is still there with its padding and border. To collapse it, check the matched record:

```vue
<script setup lang="ts">
const route = useRoute();
const hasSidebar = computed(() =>
  Boolean(route.matched.at(-1)?.components?.sidebar),
);
</script>

<template>
  <aside v-if="hasSidebar" class="context-panel">
    <NuxtPage name="sidebar" />
  </aside>
</template>
```

**Know when not to use them.** If every page in a section shows the same sidebar, that's a layout or a plain component in the parent page, not a named view. Named views earn their keep when the panel's _content_ changes per route. They also don't replace layout slots: a page injecting a button into the site header is a different problem.

## Try it on one section first

Named views are a small feature with a big tidy-up payoff. Pick the one section of your app where a `switch (route.name)` decides what the side panel shows, split each case into an `@sidebar` file, and delete the switch. You need Nuxt 4.5 or later (`npx nuxt upgrade --dedupe`), and the [release post](https://nuxt.com/blog/v4-5) is worth a skim while you're there, since the same release added the `useLayout` composable and the `enabled` option for `useFetch`, both of which pair nicely with route-driven panels.
