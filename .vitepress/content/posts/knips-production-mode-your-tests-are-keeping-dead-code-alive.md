---
date: "2026-12-27T02:12:27.000-08:00"
tags: ["tooling", "javascript", "typescript", "testing"]
draft: false
title: "Knip's Production Mode: Your Tests Are Keeping Dead Code Alive"
image: "/images/posts/knips-production-mode-your-tests-are-keeping-dead-code-alive.jpg"
topic: "development"
description: "Knip exits clean while dead code sits in your repo, because a test still imports it. Production mode finds it, but be careful what you let it fix."
---

You add [Knip](https://knip.dev) to a project, clean up what it reports, and wire it into CI. It exits 0. No unused files, no unused exports, no unused dependencies. Then someone asks what `legacy-discount.ts` does, and it turns out nothing in the app has called it since the pricing rewrite.

Knip isn't broken. It was asked whether anything uses that file, and something does: its own test. The more carefully a feature was tested, the better it hides after you stop shipping it.

## The import that doesn't count

Here's a small project that shows it. The app entry uses `formatPrice` and nothing else:

```ts
// src/index.ts
import { formatPrice } from "./pricing/format.ts";

console.log(formatPrice(1999));
```

The old discount logic is still around, and it's the only thing that needs `date-fns`:

```ts
// src/pricing/legacy-discount.ts
import { isBefore } from "date-fns";

export function legacyDiscount(cents: number, signedUp: Date) {
  return isBefore(signedUp, new Date("2024-01-01")) ? cents * 0.9 : cents;
}
```

There's a passing `legacy-discount.test.ts` next to it. Knip's Vitest plugin treats test files as entry points, which is the right default, since otherwise every test would be reported as unused. But it also means anything a test imports counts as used. Run `npx knip` on this project (I used 6.58.0) and it reports nothing.

Now ask a narrower question:

```bash
npx knip --production
```

```
Unused files (2)
src/pricing/legacy-discount.ts
src/test-helpers/customers.ts
Unused dependencies (1)
date-fns  package.json
Unused exports (1)
toDollars  function  src/pricing/format.ts:5:17
```

[Production mode](https://knip.dev/features/production-mode) drops the tests, stories, and tooling config from the graph and starts only from production entries. The dead file shows up, and so does the runtime dependency it was holding in your `package.json`.

## Telling Knip what you ship

One of those results is noise. `test-helpers/customers.ts` is a fixture, so of course production code doesn't import it. The fix is the `!` suffix, which marks a pattern as production code:

```json
{
  "$schema": "https://unpkg.com/knip@6/schema.json",
  "entry": ["src/index.ts!"],
  "project": ["src/**/*.ts!", "!src/test-helpers/**!"]
}
```

A `!` at the end means "this is production." A `!` at both ends means "leave this out of production mode." The default run reads the same patterns, so one config serves both modes.

Resist the urge to put `**/*.test.ts` in `ignore` instead. That setting hides issues from the report without removing files from the analysis, so your tests would go on vouching for dead code. The [docs call this out](https://knip.dev/guides/configuring-project-files#production-mode) as a mistake.

## Don't reach for --fix yet

The three remaining results look alike in the report, but they need different responses.

**`legacy-discount.ts` is dead.** Delete it together with its test. Then run plain `knip` again: in this project, the default run immediately flags the orphaned `customers.ts` fixture and `date-fns`, because the test was the last thing holding them up.

**`toDollars` is not dead.** `formatPrice` calls it in the same file. Only the `export` keyword is unused in production, and it's there so a unit test can reach the function. That's a judgment call. You can test it through `formatPrice` and drop the export, or say that the export is deliberate:

```ts
/** @internal exported for tests */
export function toDollars(cents: number) {
  return (cents / 100).toFixed(2);
}
```

Production mode skips exports tagged `@internal`.

This difference is why `--production --fix` is risky. Knip will strip the `export` from `toDollars` without considering the test that imports it, because in this mode it can't see that test. When I ran it here, `format.test.ts` started failing. Adding `--allow-remove-files` also deleted `legacy-discount.ts` and left its test behind, importing a file that no longer existed. Knip did what it was told, but use this mode as a report, make the edits yourself, and run your tests afterward.

## Run both in CI

Production mode doesn't replace the default run. It can't tell you about an unused dev dependency or an abandoned test helper, because it's not looking at that code. Run the two side by side:

```json
{
  "scripts": {
    "knip": "knip",
    "knip:prod": "knip --production"
  }
}
```

If the first production run on an older codebase returns a few hundred results, you can take a baseline with `knip --production --suppress-all`. It writes [a suppressions file](https://knip.dev/features/bulk-suppressions) specific to production mode, and later runs only fail on new issues.

Static analysis still has its usual blind spot: a file loaded through a path built at runtime can look unused when it isn't, so check before you delete. But try `npx knip --production` on a project where plain `knip` already passes. Whatever it prints is code you're testing, type-checking, and upgrading dependencies for, and not shipping to anyone.
