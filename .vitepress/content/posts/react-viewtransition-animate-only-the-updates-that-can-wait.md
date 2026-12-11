---
date: "2026-12-10T02:15:16.000-08:00"
tags: ["react", "animation", "css", "react.js"]
draft: false
title: "React ViewTransition: Animate Only the Updates That Can Wait"
image: "/images/posts/react-viewtransition-animate-only-the-updates-that-can-wait.jpg"
topic: "development"
description: "React 19.3 made ViewTransition stable. Here's how it decides what animates, why urgent updates never do, and the Suspense pattern worth copying."
---

The first time most people wire up the browser's View Transition API in a React app, it goes badly. You call `document.startViewTransition()`, React re-renders on its own schedule, the snapshot gets taken at the wrong moment, and you end up sprinkling `flushSync` around until something cross-fades. It works, sort of, until two transitions overlap.

React 19.3 shipped `<ViewTransition>` as a stable component in September 2026, and it fixes this by moving the call to `startViewTransition` inside React itself. The interesting part is not that React can animate things now. It is the rule React uses to decide _which_ updates get animated, because that rule is what keeps your UI from feeling sluggish.

## Only Transitions animate

Wrap a piece of UI in `<ViewTransition>` and React will animate it when it enters, exits, changes, or moves:

```jsx
import { ViewTransition, useState, startTransition } from "react";

export function DetailsToggle({ children }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button onClick={() => startTransition(() => setOpen((o) => !o))}>
        {open ? "Hide details" : "Show details"}
      </button>

      {open && (
        <ViewTransition>
          <section className="details">{children}</section>
        </ViewTransition>
      )}
    </>
  );
}
```

Notice the `startTransition`. If you call `setOpen` directly, nothing animates. That is deliberate: React treats a plain state update as urgent, something the user expects to see _now_, and an animation would only delay it. Updates inside `startTransition`, a `<Suspense>` boundary revealing its content, and `useDeferredValue` updates are the ones React considers safe to animate.

React picks one of four animation types based on how the tree changed:

- **enter**: the `<ViewTransition>` mounted
- **exit**: it unmounted
- **update**: its children changed style or content
- **share**: a _named_ `<ViewTransition>` unmounted in one place and mounted in another during the same Transition

The default for all of them is the browser's cross-fade. One pitfall from the docs: enter and exit only fire when the `<ViewTransition>` sits above any DOM node in that component. Put a `<div>` around it and the enter/exit animations silently stop.

## Styling with View Transition Classes

Older View Transition tutorials have you assign a `view-transition-name` and target `::view-transition-old(my-name)`. React recommends against that. Instead, pass a class name to the activation prop you care about, and React applies it only when that kind of animation runs:

```jsx
<ViewTransition enter="slide-in" exit="slide-out" default="none">
  <Toast message={message} />
</ViewTransition>
```

```css
::view-transition-new(.slide-in) {
  animation: 200ms ease-out both slide-from-bottom;
}
::view-transition-old(.slide-out) {
  animation: 150ms ease-in both slide-to-bottom;
}

@keyframes slide-from-bottom {
  from {
    transform: translateY(1rem);
    opacity: 0;
  }
}
@keyframes slide-to-bottom {
  to {
    transform: translateY(1rem);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}
```

That last block matters. React does not turn animations off for users who ask for reduced motion, so it is on you.

When the same state change should animate differently depending on _why_ it happened, use `addTransitionType`. A carousel moving to slide 3 looks the same in state whether the user clicked next or previous, but the motion should not:

```jsx
function goNext() {
  startTransition(() => {
    addTransitionType("next");
    setIndex((i) => i + 1);
  });
}

<ViewTransition
  key={slide.id}
  enter={{ next: "from-right", previous: "from-left" }}
  exit={{ next: "to-left", previous: "to-right" }}
>
  <Slide slide={slide} />
</ViewTransition>;
```

The `key` is doing real work here: changing it makes React treat each slide as a fresh mount, so you get an exit and an enter instead of an update.

## The Suspense pattern worth copying

The best use of `<ViewTransition>` is smoothing the jump from a loading skeleton to real content. Wrap a `<Suspense>` boundary and React animates the fallback-to-content swap as an update. The catch is that the naive version also animates the fallback appearing, and animates cached content that would otherwise show instantly. Both make the app feel slower.

The React team's guidance is short: fallbacks appear immediately, the swap to final content animates, and anything that didn't suspend appears immediately. That maps to one line of props:

```jsx
<ViewTransition update="auto" default="none">
  <Suspense fallback={<ProfileSkeleton />}>
    <Profile userId={userId} />
  </Suspense>
</ViewTransition>
```

`default="none"` disables every animation type, then `update="auto"` turns the one you want back on. There is a bonus, too: images and fonts inside a `<ViewTransition>`-wrapped Suspense boundary can now suspend while they load, so the avatar and the custom font land together instead of popping in one at a time.

## Where it still bites

A few edges to know before you ship it. `<ViewTransition>` is DOM-only for now, with React Native support still in progress. Only one view transition runs at a time, and if updates pile up mid-animation React batches them, so A to B to C to D becomes A to B, then B to D. A `flushSync` that lands mid-sequence skips the animation. And back-button navigations driven by the legacy `popstate` event don't animate, since they must finish synchronously; routers built on the Navigation API avoid that. Since React now owns `startViewTransition`, any other code on the page that calls it directly will get interrupted, so migrate those calls rather than mixing the two.

If you're on React 19.3, start with the Suspense pattern above: it's the smallest change with the most visible payoff. The [`<ViewTransition>` reference](https://react.dev/reference/react/ViewTransition) covers shared-element transitions, list reordering, and the `onEnter`/`onExit` event props for driving animations with the Web Animations API.
