---
date: "2026-12-31T02:15:45.000-08:00"
tags: ["react.js", "react", "javascript", "tooling"]
draft: false
title: "React useEffectEvent Reads the Latest Props, Even When You Wanted the Old Ones"
image: "/images/posts/react-useeffectevent-reads-the-latest-props-even-when-you-wanted-the-old-ones.jpg"
topic: "development"
description: "useEffectEvent fixes Effects that re-run too often. It also hands your cleanup the next render's props. Here's how to use it without mislabeling your data."
---

Search your React codebase for `eslint-disable-next-line react-hooks/exhaustive-deps`. Most of what comes back is probably the same story: an Effect needed to _read_ a value without _reacting_ to it, the linter had no way to express that, and somebody turned the linter off.

`useEffectEvent`, stable since React 19.2, is the way to express it. It's a small API, and the basic case takes about a minute to learn. The part that deserves more attention is what "always sees the latest props" means when your Effect is cleaning up, or when your callback hits an `await`. I ran both cases on React 19.3.1, and both can quietly give you the wrong value.

## The basic case: read without reacting

Here's the classic example, a chat connection that shows a themed notification:

```jsx
import { useEffect, useEffectEvent } from "react";

function ChatRoom({ roomId, theme }) {
  const onConnected = useEffectEvent(() => {
    showNotification("Connected!", theme);
  });

  useEffect(() => {
    const connection = createConnection(roomId);
    connection.on("connected", () => onConnected());
    connection.connect();
    return () => connection.disconnect();
  }, [roomId]);

  return <h1>{roomId}</h1>;
}
```

If `theme` were read directly in the Effect, it would have to be a dependency, and toggling dark mode would drop the connection. Moved into an Effect Event, it's read at call time instead. Changing `roomId` still reconnects. Changing `theme` doesn't.

Notice that `onConnected` isn't in the dependency array. That's required, not a shortcut. Effect Events deliberately get a new identity on every render, so listing one makes the Effect re-run every time. You need a recent `eslint-plugin-react-hooks` (6.1 or later) so the linter knows this too.

The restrictions are tight: call Effect Events only from Effects or other Effect Events, and don't pass them to children or other Hooks. If you need a click handler, write a normal function.

## Cleanup sees the next render, not the last one

Now suppose you want to track how long someone spent on an article:

```jsx
function Article({ articleId, plan }) {
  const onLeave = useEffectEvent((seconds) => {
    track("article_left", { articleId, plan, seconds });
  });

  useEffect(() => {
    const start = performance.now();
    return () => onLeave((performance.now() - start) / 1000);
  }, [articleId]);

  // ...
}
```

This looks right, and it passes the linter. But when the reader moves from article `a` to article `b`, the event reports `b`. All the time spent on `a` gets credited to the article they just opened.

The order of operations explains it. React renders with the new props, commits, and then runs the old Effect's cleanup. By that point the Effect Event already points at the new render, so `articleId` inside it is `b`. A plain cleanup function wouldn't have this problem, because it closes over the values from the render that created it.

The fix is to pass anything that identifies the event as an argument:

```jsx
const onLeave = useEffectEvent((leftId, seconds) => {
  track("article_left", { articleId: leftId, plan, seconds });
});

useEffect(() => {
  const start = performance.now();
  return () => onLeave(articleId, (performance.now() - start) / 1000);
}, [articleId]);
```

Now `articleId` comes from the Effect's own closure, and `plan` is still read fresh. There's a second benefit: because the Effect itself uses `articleId`, the linter will complain if someone later deletes it from the array. In the first version it wouldn't have said a word.

That gives you a useful rule: **values that say _what happened_ are arguments, and values that are just context get read inside.**

## After an await, "latest" stops being latest

The second surprise goes the other way. An Effect Event picks up the latest values _when you call it_. After that, it's an ordinary closure:

```jsx
const onConnected = useEffectEvent(async () => {
  const profile = await fetchProfile();
  if (!muted) showNotification(`Welcome back, ${profile.name}`);
});
```

If the user hits mute while `fetchProfile()` is in flight, they still get the notification. `muted` was captured before the `await`, and nothing refreshes it.

Keep the async work in the Effect and call the event once you're ready to act:

```jsx
const onProfileReady = useEffectEvent((profile) => {
  if (!muted) showNotification(`Welcome back, ${profile.name}`);
});

useEffect(() => {
  let cancelled = false;
  fetchProfile(userId).then((profile) => {
    if (!cancelled) onProfileReady(profile);
  });
  return () => {
    cancelled = true;
  };
}, [userId]);
```

Now `muted` is read at the moment it matters, and the Effect can discard a stale response when `userId` changes.

## It's not a nicer way to silence the linter

The easiest way to misuse this Hook is to wrap an entire Effect body in it and leave the array empty:

```jsx
const logVisit = useEffectEvent(() => log(url));

useEffect(() => {
  logVisit();
}, []); // never logs the second page
```

I ran this through `eslint-plugin-react-hooks` 7.1.1 and got no warnings. The old `eslint-disable` comment at least left something to search for. This version hides the same bug and looks idiomatic.

So before you extract anything, ask whether the Effect should run again when the value changes. If yes, it's a dependency. If no, it belongs in an Effect Event. Then go back to that list of `eslint-disable` comments and apply the question to each one. React's guide to [separating events from Effects](https://react.dev/learn/separating-events-from-effects) is the best companion for the job, and the [`useEffectEvent` reference](https://react.dev/reference/react/useEffectEvent) covers the remaining rules.
