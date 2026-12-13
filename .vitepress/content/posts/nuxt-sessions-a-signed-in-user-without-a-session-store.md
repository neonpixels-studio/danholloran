---
date: "2026-12-13T02:15:31.000-08:00"
tags: ["nuxt.js", "vue", "node", "typescript"]
draft: false
title: "Nuxt Sessions: A Signed-In User Without a Session Store"
image: "/images/posts/nuxt-sessions-a-signed-in-user-without-a-session-store.jpg"
topic: "development"
description: "Nuxt 4.6 seals sessions into an encrypted cookie with one secret and no Redis. Here's the login flow, the 4 KB ceiling, and the import mistake that breaks it."
---

Remembering who someone is between two requests has always been an oddly heavy lift in Nuxt. You either installed an auth module to do one small job, wired up Redis for a session store you barely needed, or hand-rolled a signed cookie and hoped you got the crypto right. For a lot of apps the actual requirement is "keep a user ID around", and everything else is ceremony.

Nuxt 4.6 ships that small job in the box. `useSession` from `nuxt/server` seals your session data into an encrypted cookie, so there is nothing to provision on the server, and one environment variable covers the key.

## One secret, derived everywhere

The release adds a root application secret, `runtimeConfig.appSecret`, set through `NUXT_APP_SECRET`. Sessions (and any module that needs a key) derive their own purpose-specific secret from it, so it's the only one you have to manage.

```bash
openssl rand -base64 32
```

```bash
# .env (and your production environment)
NUXT_APP_SECRET=paste-the-generated-value-here
```

In development, Nuxt generates and persists a secret for you, so sessions work on first run. Builds never generate one, which means a production deploy without `NUXT_APP_SECRET` fails loudly: the derivation throws a `500` naming the variable when it's missing or shorter than 32 characters. That's the right failure mode. A silently regenerated secret would log everyone out on every deploy.

If a module needs its own key, it doesn't need to ask you for another env var:

```ts
import { deriveSecret } from "nuxt/server";

const password = await deriveSecret("my-module:tokens");
```

Each purpose string gets a distinct, stable 32-byte secret for as long as `appSecret` stays the same.

## A login flow in three routes

Here is a minimal sign-in, read, and sign-out. Credential checking is deliberately left as a comment; the session part is the point.

```ts
// server/api/login.post.ts
import { defineHandler, readValidatedBody, useSession } from "nuxt/server";
import { z } from "zod";

export default defineHandler(async (event) => {
  const { email, password } = await readValidatedBody(
    event,
    z.object({ email: z.string().email(), password: z.string() }),
  );

  const user = await verifyCredentials(email, password); // your code
  const session = await useSession<{ userId?: string }>(event);
  await session.update((data) => ({ ...data, userId: user.id }));

  return { ok: true };
});
```

```ts
// server/api/me.get.ts
import { createError, defineHandler, useSession } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await useSession<{ userId?: string }>(event);
  if (!session.data.userId) {
    throw createError({ status: 401, statusText: "Unauthorized" });
  }
  return { userId: session.data.userId };
});
```

```ts
// server/api/logout.post.ts
import { clearSession, defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  await clearSession(event);
  return { ok: true };
});
```

`session.update` takes a function that receives the current data and returns the next value; spreading `data` keeps any other fields you've stored. The session is unsealed once per request, so a shared `requireUser(event)` helper can call `getSession` from several places without paying for it twice.

The cookie defaults to `nuxt-session` with `httpOnly`, `secure`, `sameSite: 'lax'`, and `path: '/'`. You can override that per call:

```ts
const session = await useSession<{ userId?: string }>(event, {
  maxAge: 60 * 60 * 24 * 7, // seconds; expires the cookie and the sealed value
});
```

The other options are `name` (to run separate sessions side by side), `cookie` (any cookie attribute), and `password` (at least 32 characters, if you want your own key instead of the derived one). Every route that touches a session needs the same `name`, or it's reading a different cookie.

Because the data lives in the cookie, any server instance with the same `NUXT_APP_SECRET` can read it. No sticky sessions, no shared store.

## Where it bites

**The auto-import trap.** In Nuxt 4 server code, the auto-imported `defineEventHandler`, `useSession`, and friends are still h3's helpers. h3 has its own session functions with the same names, a different default cookie (`h3`), and an incompatible seal. Mix them and the request fails, or one side can't read what the other wrote. Import the handler and the session helpers explicitly from `nuxt/server` in the same file, every time.

**The 4 KB ceiling.** A session that serializes past 4096 bytes throws on write. Store an ID and look the rest up server-side. It's sealed, not hidden from the network: it rides along on every request, so don't put access tokens or anything you'd regret in there either.

**Plain-HTTP staging.** `secure` is on by default, so a built app served over plain HTTP sets the cookie and the browser never sends it back. Login "works" and the next request is anonymous.

**The seal format can change.** The API is stable, but Nuxt plans to move to an AES-GCM seal once `iron-webcrypto` ships one. Old sessions are read and resealed on their next write, so users stay signed in, but don't build anything that parses the cookie yourself.

## When to reach for a module instead

Built-in sessions are for small server-side state: a user ID, a cart reference, a feature flag. Once you need OAuth providers, passkeys, or a client-side session composable, `nuxt-auth-utils` is the better fit, and it now builds on this same `useSession` under the hood with its own cookie name. Either way, the move is the same: delete the hand-rolled cookie code, set `NUXT_APP_SECRET` in every environment, and let the framework own the crypto. The [Server Imports guide](https://nuxt.com/docs/4.x/guide/going-further/server-imports#sessions) has the full option list.
