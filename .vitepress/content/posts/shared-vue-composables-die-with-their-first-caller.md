---
date: "2026-12-28T02:15:46.000-08:00"
tags: ["vue", "javascript", "typescript", "vue.js"]
draft: false
title: "Shared Vue Composables Die With Their First Caller"
image: "/images/posts/shared-vue-composables-die-with-their-first-caller.jpg"
topic: "development"
description: "A watcher in a shared Vue composable stops when the first component to call it unmounts. Here's why it happens, and how a detached effectScope fixes it."
---

A user changes their theme and the whole app updates. They reload the page and the old theme is back. You open the composable that saves settings, and the code looks fine. You try it yourself, and it saves every time.

The missing detail is that the user had opened and closed a dialog first. That dialog happened to be the first component to call `useSettings()`, and when it unmounted, it took the watcher that saves to `localStorage` with it.

## Who owns the watcher?

Here's the composable. It creates the state once and hands every caller the same ref:

```ts
// useSettings.ts
import { ref, watch } from "vue";

type Settings = { theme: string; density: string };

const KEY = "settings";
let settings: ReturnType<typeof load> | undefined;

function load() {
  const saved = localStorage.getItem(KEY);
  return ref<Settings>(
    saved ? JSON.parse(saved) : { theme: "light", density: "cozy" },
  );
}

export function useSettings() {
  if (!settings) {
    settings = load();
    watch(settings, (v) => localStorage.setItem(KEY, JSON.stringify(v)), {
      deep: true,
    });
  }
  return settings;
}
```

Vue ties every `watch` and `watchEffect` created synchronously during a component's `setup()` to that component, and stops them when it unmounts. That's normally what you want. It's why you rarely have to stop a watcher by hand.

But the `if (!settings)` branch only runs for the first caller, so that component owns the only watcher. I mounted two components that share this composable on Vue 3.5.48, unmounted the first, then changed the theme to `sepia` from the second:

```
rendered:      {"theme":"sepia","density":"cozy"}
localStorage:  {"theme":"dark","density":"cozy"}
```

The ref belongs to the module, not the component, so it keeps working and the UI keeps updating. Only the side effect is gone, and Vue doesn't warn you.

It also depends on mount order. If your root layout calls `useSettings()` first, the watcher lives as long as the layout does and you may never see the bug. Then someone moves that call into a dialog, and saving breaks in a file nobody touched.

## Give it a scope of its own

Under the hood, that ownership is an _effect scope_. Each component has one, and [`effectScope()`](https://vuejs.org/api/reactivity-advanced.html#effectscope) lets you create your own. Pass `true` and it's _detached_, meaning the scope that happens to be active at the time won't stop it.

The `true` matters. A plain `effectScope()` created during `setup()` is collected by the component's scope, and you're back where you started.

A detached scope has the opposite problem: nothing stops it unless you do. So count the callers, and stop it when the last one leaves:

```ts
// shareComposable.ts
import { effectScope, onScopeDispose, type EffectScope } from "vue";

export function shareComposable<T>(factory: () => T): () => T {
  let scope: EffectScope | undefined;
  let state: T | undefined;
  let users = 0;

  return () => {
    if (!scope) {
      scope = effectScope(true); // detached: no component owns it
      state = scope.run(factory);
    }

    users++;
    onScopeDispose(() => {
      if (--users > 0) return;
      scope?.stop();
      scope = state = undefined;
    });

    return state as T;
  };
}
```

[`onScopeDispose`](https://vuejs.org/api/reactivity-advanced.html#onscopedispose) runs in the caller's own scope here, so each component checks itself out when it unmounts. The composable then goes back to describing what it does, and it can safely hold other resources, like a listener that syncs settings between tabs:

```ts
// useSettings.ts
import { onScopeDispose, ref, watch } from "vue";
import { shareComposable } from "./shareComposable";

type Settings = { theme: string; density: string };

const KEY = "settings";

export const useSettings = shareComposable(() => {
  const saved = localStorage.getItem(KEY);
  const settings = ref<Settings>(
    saved ? JSON.parse(saved) : { theme: "light", density: "cozy" },
  );

  watch(settings, (v) => localStorage.setItem(KEY, JSON.stringify(v)), {
    deep: true,
  });

  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY && e.newValue) settings.value = JSON.parse(e.newValue);
  };
  window.addEventListener("storage", onStorage);
  onScopeDispose(() => window.removeEventListener("storage", onStorage));

  return settings;
});
```

In the same two-component test, the save now goes through after the first component unmounts. The `storage` listener is removed once, when the second one does.

## Use onScopeDispose, not onUnmounted

Notice that the listener cleanup uses `onScopeDispose`. If you wrap an existing composable that cleans up with `onUnmounted`, you'll bring the bug back in a new form.

`onUnmounted` attaches to the current _component instance_, and a detached scope doesn't change which instance that is. I registered both hooks inside a shared composable and unmounted two callers in turn:

```
onUnmounted      <- first component unmounts
onScopeDispose   <- last component unmounts
```

With `onUnmounted`, your listener disappears while other components still depend on it. In a normal, unshared composable the two hooks fire at the same point, so `onScopeDispose` is a good default for any composable you might share later.

## Before you write your own

You may not need this helper. [VueUse](https://vueuse.org/shared/createSharedComposable/) ships `createSharedComposable`, which uses the same approach and also accepts arguments. Two things to know about it:

- **Only the first caller's arguments count.** Later callers get the existing state, whatever they pass. Don't share something like `useProduct(id)` this way.
- **It doesn't share during SSR.** Module-level state on a server can [leak between requests](https://vuejs.org/guide/scaling-up/ssr.html#cross-request-state-pollution), so on the server every call gets a fresh copy. The helper above has no such guard, so keep it to client-only apps.

Reference counting also means the state is thrown away when the last caller unmounts. That's fine for settings that reload from `localStorage`, and right for a socket you want closed. It's wrong for a half-finished form that should survive navigation. For state that lives as long as the app, use a [Pinia](https://pinia.vuejs.org/) store, or in a client-only app, create the ref and its watcher at the top level of the module, where no component is around to own them.

To find this bug in your own code, look for composables that keep state in a module-level variable, then check whether they call `watch`, `watchEffect`, or `onUnmounted` inside the function. If they do, unmount the first caller and see what stops working.
