---
date: "2026-12-21T10:08:01.000-08:00"
tags: ["nuxt.js", "vue", "typescript", "node"]
draft: false
title: "Nuxt runtimeConfig Schemas: Fail the Boot, Not the Checkout"
image: "/images/posts/nuxt-runtimeconfig-schemas-fail-the-boot-not-the-checkout.jpg"
topic: "development"
description: "Nuxt 4.7 lets runtimeConfig values be Zod or ArkType schemas, so a missing secret stops the server at boot. What it checks, and what it quietly skips."
---

Here's a deploy that looks fine. The build is green, the health check passes, the homepage renders. Then the first customer reaches checkout and gets a 500, because nobody set `NUXT_STRIPE_SECRET` on the new server. Nuxt didn't complain, because as far as it knew, `stripeSecret: ''` in your `nuxt.config` was a perfectly good value.

That has been the deal with `runtimeConfig` since Nuxt 3. Each key is typed from its default, environment variables override it at runtime, and nothing ever tells you a value is missing. Nuxt 4.7 changes that: any value in `runtimeConfig` can now be a schema, and a missing or mistyped value stops the server before it takes a single request.

## Swap the placeholder for a schema

Any [Standard Schema](https://standardschema.dev) that also implements Standard JSON Schema works. Zod and ArkType schemas go in as is; Valibot needs to be wrapped in `toStandardJsonSchema()`.

```ts
// nuxt.config.ts
import { z } from "zod";

export default defineNuxtConfig({
  runtimeConfig: {
    stripeSecret: z.string(), // no default, so it's required
    session: z.object({
      maxAge: z
        .number()
        .int()
        .default(60 * 60),
      secure: z.boolean().default(true),
    }),
    public: {
      mode: z.enum(["preview", "production"]).default("production"),
    },
  },
});
```

A schema with a default behaves like the old plain value: the default is used unless an environment variable overrides it. A schema with no default is required. Nuxt warns about it during the build, and at startup the server refuses to boot until `NUXT_STRIPE_SECRET` is set. You get one `NUXT_E8014` error that lists every missing or invalid value at once, so you fix the deploy in one pass instead of five.

Nested keys still map to environment variables the usual way, so `NUXT_SESSION_MAX_AGE=7200` sets `session.maxAge`, and it arrives as a number because the schema says it's a number.

## It also fixes the casting bug you didn't know you had

Without a schema, Nuxt casts environment variables with `destr`, which guesses the type from the string. Usually that's harmless. Sometimes it isn't:

```bash
NUXT_API_KEY=4848e0 node .output/server/index.mjs
# config.apiKey === 4848  (a number, not your key)
```

`4848e0` looks like scientific notation, so it became the number `4848`. The old fix was to put literal double quotes inside the value (`NUXT_API_KEY='"4848e0"'`) and hope every hosting dashboard preserved them. With `apiKey: z.string()`, the value is converted to the schema's type instead, and it stays a string.

The types get better too. Before 4.7, the way to type a value with no sensible default, or an enum, was to augment the `RuntimeConfig` interface. The Nuxt docs now call that out as a trap: augmentation changes the types only, so you can describe a value your app never actually receives. A schema drives both the generated types and the runtime conversion, so they can't drift apart.

## What it deliberately doesn't check

This is the part to read before you lean on it. The schema is compiled at build time into a small description (each value's type, which values are required, and the allowed members of enums and unions) and the schema itself never ships in your server bundle. That keeps startup fast, and it means:

- **Refinements are not checked.** `z.string().min(32)` and `z.url()` are treated as "a string". A 4-character secret or a malformed URL boots fine.
- **Transforms are not supported.** Don't expect `.transform()` to reshape a value on the way in.
- **An empty string counts as provided.** `NUXT_STRIPE_SECRET=` satisfies `z.string()`. If empty should be invalid, you have to check that yourself.
- **Module schemas only warn.** Unless you opt into `future.compatibilityVersion: 5`, a schema that a module registers with `updateRuntimeConfig()` logs a warning and keeps its default. Only schemas declared in a `nuxt.config` (yours or a layer's) stop the server.

So treat this as presence and type checking, not full validation. If a value has rules that matter, check them once at startup in a server plugin, where a failure shows up in the boot log instead of in a customer's checkout:

```ts
// server/plugins/check-config.ts
export default defineNitroPlugin(() => {
  const { stripeSecret, public: pub } = useRuntimeConfig();

  if (!stripeSecret.startsWith("sk_")) {
    throw new Error(
      "NUXT_STRIPE_SECRET does not look like a Stripe secret key",
    );
  }
  if (pub.mode === "production" && !stripeSecret.startsWith("sk_live_")) {
    throw new Error("Production mode is running with a Stripe test key");
  }
});
```

One more caveat for static sites: while prerendering, a missing required value only throws when something reads it. The pages that depend on it fail to prerender, and the rest build normally.

## Should you switch now?

If you're on Nuxt 4.7 or later, yes, at least for secrets. Replacing `''` placeholders with `z.string()` is a few minutes of work and turns a class of silent production bugs into a loud deploy failure. If you were using the community `nuxt-safe-runtime-config` module, it's now deprecated in favor of the built-in feature and ships a codemod to migrate. Start with the keys that would hurt most if they were empty, add a startup plugin for the rules the schema skips, and read the [runtime config docs](https://nuxt.com/docs/4.x/guide/going-further/runtime-config#validating-with-a-schema) for the full list of edge cases.
