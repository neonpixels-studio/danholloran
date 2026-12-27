# danholloran.me

Personal blog and portfolio for Dan Holloran — full-stack developer and photographer based in Reno, NV.

## Development Setup

### Prerequisites

- [Node.js](https://nodejs.org/) v26+ (use [nvm](https://github.com/nvm-sh/nvm): `nvm use`)
- [npm](https://www.npmjs.com/) v11+
- [gitleaks](https://github.com/gitleaks/gitleaks#installing) (optional, `brew install gitleaks`): the pre-commit hook scans staged changes for secrets and skips with a warning when it is missing. CI always scans pull requests and pushes to `main`.

### Getting Started

1. Clone the repository:

   ```sh
   git clone https://github.com/neonpixels-studio/danholloran.git
   cd danholloran-me
   ```

2. Install the correct Node version:

   ```sh
   nvm use
   ```

3. Install dependencies:

   ```sh
   npm install
   ```

4. Start the development server:

   ```sh
   npm run dev
   ```

### Tooling config

Lint, format, type, test, and dead-code config is built on the shared `@neon-pixels` packages: `prettier-config`, `tsconfig`, `eslint-config`, `vitest-preset`, and `fallow-config`. Each local config file (`prettier.config.js`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `.fallowrc.json`) extends its preset and keeps only what is specific to this site: path aliases, test globs, `allowJs`, the per-file ESLint overrides (each with a reason), and fallow entry points and ignores. Change shared rules in the packages repository, not here. A local `ignoreDependencies` array in `.fallowrc.json` replaces the preset's, so it repeats the preset's entries.

### Shared workflows and scripts

These files are synced from `@neon-pixels/scripts` with `npx np-sync-templates --stack vitepress`: `.gitleaks.toml`, `.github/dependabot.yml`, `.husky/pre-commit`, `.husky/pre-push`, `.husky/post-merge`, `.husky/post-checkout`, `.nvmrc`, and `package.json` `engines`. Edits outside the `np-sync:begin` / `np-sync:end` sections are overwritten on the next sync, and CI fails on drift (`npx np-sync-templates --stack vitepress --check`). This repository keeps its own lines in the `repo-specific` (pre-commit and pre-push), `repo-allowlists` (gitleaks), `repo-groups`, and `repo-ignores` (Dependabot) sections.

The secret scan, the dependency audit, and the production deploy trigger run as reusable workflows from `neonpixels-studio/packages`, with the bins from `@neon-pixels/scripts` (a dev dependency at an exact version). Every call is pinned to the same full commit SHA with a trailing date comment, and every `scripts-version` input must equal the installed `@neon-pixels/scripts` version. Dependabot moves the SHA (`github-actions`) and the package, but not the inputs, so `.vitepress/tests/workflows/sharedWorkflows.test.ts` fails until every `scripts-version` input matches `package.json` again and all calls share one SHA. After a `@neon-pixels/scripts` bump, also run `npx np-sync-templates --stack vitepress` and commit the result, because the new version may ship changed templates and CI fails on drift.

- **Secret scan** (`secret-scan.yml`): calls `gitleaks.yml`, which scans the pull request range (or the full history on pushes) with `.gitleaks.toml`.
- **Dependency audit** (`dependency-audit.yml`): calls `dependency-audit.yml` with `include-dev: true`, because VitePress and the build tooling are dev dependencies. It stays a separate workflow from `ci.yml` so it runs on every push to `main` and daily at 13:00 UTC, which catches a new advisory against an unchanged lockfile. High and critical advisories fail it unless they are in `audit-allowlist.json`. Each entry has an `id`, a `package` (the entry covers that advisory in every install of the package), a `reason`, and an `expires` date: on that date the entry fails the gate until someone re-reviews it. Run `npx np-audit-gate --include-dev` locally to check.
- **Production deploy** (`daily-production-deploy.yml`): production ships only from this workflow, daily at 22:00 Pacific and on manual dispatch. A [cron-job.org](https://cron-job.org) job starts the 22:00 run, because GitHub ran this repo's schedules 8 to 22 hours late. It POSTs `{"ref":"main","inputs":{"skip_when_deployed":"true"}}` to `https://api.github.com/repos/neonpixels-studio/danholloran/actions/workflows/daily-production-deploy.yml/dispatches`, with the same token and headers as the social job (see [Trigger](scripts/social/README.md#trigger)), daily at 22:00 `America/Los_Angeles`. The GitHub schedule stays as a backup and usually skips because the dispatched run already deployed `main`. The local `decide` job runs `scripts/check-undeployed-commits.mjs` on scheduled runs and on dispatches with `skip_when_deployed` on (skip when `main` is already live, unless a scheduled post came due; a plain manual dispatch always deploys) and records the checked-out commit. The `deploy` job calls `production-deploy-trigger.yml`, which refuses to run if `main` moved after the decision, fires the Netlify build hook, verifies the deploy was built from that commit, and opens (or comments on) a `deploy-failure` issue when it fails. A later verified deploy closes the issue. Netlify's production context still builds only when a build hook triggered it.
- **Social cross-post** (`social-cross-post.yml`): announces one newly live post per run on Bluesky, X, and LinkedIn, three times a day when a [cron-job.org](https://cron-job.org) job dispatches it. It is a local workflow, not a shared one. See [Social cross-posting](#social-cross-posting).
- **Lighthouse** stays a local job in `ci.yml`, because it reuses the `site-build` artifact from the `ci` job.

### Social cross-posting

`social-cross-post.yml` runs `scripts/social/run.mjs` three times a day, started by a [cron-job.org](https://cron-job.org) job instead of a GitHub schedule because GitHub ran this repo's schedules 8 to 22 hours late. Each run announces one post through the Bluesky, X, and LinkedIn APIs: the oldest published post that returns a 200 on the live site and that the posted ledger doesn't yet show on every platform that takes its topic. The ledger is `posted.json` on the `social-state` branch, because the `main` ruleset blocks direct commits; never delete that branch. Manual runs are dry runs unless you turn `dry_run` off. Each platform needs repository secrets and stays off until they are set. Setup (including the cron-job.org job and its GitHub token), token renewal, and recovery steps are in [`scripts/social/README.md`](scripts/social/README.md).

### Environment variables (dotenvx)

Production build secrets (the Sentry source map upload token first) live in `.env.production`, committed encrypted with [dotenvx](https://dotenvx.com). Netlify holds one value, `DOTENV_PRIVATE_KEY_PRODUCTION` (delete any separate `SENTRY_*` variables there: dotenvx never overrides a variable that is already set, so a leftover would silently shadow the encrypted value), and the Production deploy context builds with `npm run build:production`, which decrypts the file with `dotenvx run --strict`. `--strict` fails the build when the key is missing instead of building without the values. Deploy Previews, branch deploys, CI, the dependency audit, and Lighthouse use the plain `npm run build` and never need the key.

- **Add or change a value:** `npx dotenvx set KEY value -f .env.production`, which encrypts it (start the command with a space, with `HISTCONTROL=ignorespace`, to keep the value out of shell history). Add the name to `.env.example` with a comment saying what it is and where the value comes from; a test fails if the two files declare different names or if any value is not encrypted. The pre-commit hook runs `npx dotenvx ext precommit`, which refuses a commit that stages plaintext in a tracked `.env*` file.
- **Where the private key lives:** in the gitignored `.env.keys` on the maintainer's machine and in the Netlify environment as `DOTENV_PRIVATE_KEY_PRODUCTION` (Production context, Builds scope only, so Functions can never read it; mark it "Contains secret values"). It is never committed.
- **Rotate the key:** dotenvx 2 has no rotate command, and `encrypt` reuses the key pair it finds. With the old key in `.env.keys`, run `npx dotenvx decrypt -f .env.production`, delete the `DOTENV_PUBLIC_KEY_PRODUCTION` line from `.env.production` and the old entry from `.env.keys`, then `npx dotenvx encrypt -f .env.production`, which generates a new pair. Confirm with `npx dotenvx keypair -f .env.production` that the public key changed. Commit the re-encrypted file (never the decrypted one), then update `DOTENV_PRIVATE_KEY_PRODUCTION` in Netlify before the next production deploy. Rotating does not change the underlying secrets, so also revoke any credential that was exposed.

### Responsive post images

Post cover images under `public/images/posts/` (`.jpg`/`.jpeg`/`.png`, directly
in that directory — see `isVariantEligible` in `responsiveImage.ts`) are served
through a shared `ResponsiveImage.vue` component that renders a `<picture>`
with avif/webp variants sized for their context (small list/card thumbnails
vs. the larger single-post hero). A cover image outside that set (a different
format/location) renders as a plain `<img>` instead — a `<picture>`'s
`<source>` does not fall back to the next one on a 404, so `ResponsiveImage`
only ever points one at variant urls it's sure were generated.

The variant files are generated by [`sharp`](https://sharp.pixelplumbing.com/)
and **committed** to `public/image-variants/`, so builds never encode
images (encoding ~330 images on every Netlify deploy took the build past 10
minutes). Each source image's content fingerprint is recorded in
`.vitepress/data/imageVariantsManifest.json`; only images whose fingerprint
changed get re-encoded, and variants for deleted images are pruned.

- **Pull requests:** the Image Variants GitHub Action
  (`.github/workflows/image-variants.yml`) runs on any PR touching
  `public/images/posts/` and commits the new variants back to the PR branch.
  It pushes with the `IMAGE_VARIANTS_TOKEN` secret, so the required checks and
  the other pull request workflows start on that commit like on any other push.
  The push starts Image Variants once more, which finds nothing to commit.
  Nothing to do by hand, including for posts opened by automation. Pull
  requests from forks are skipped, and Dependabot runs cannot read Actions
  secrets.
  - **The secret:** a repository Actions secret holding a fine-grained personal
    access token limited to this repository, with **Contents: Read and write**.
    Only the `commit-variants` job receives it. That job runs no code from
    `npm ci` or `npm run images`; those run in a separate job that hands over
    the variant changes as a patch.
  - **When it expires:** the `commit-variants` job fails and names
    `IMAGE_VARIANTS_TOKEN`. Generate a new token with the same access, run
    `gh secret set IMAGE_VARIANTS_TOKEN` and paste it at the prompt, then
    choose **Re-run all jobs** on the failed run.
- **Locally:** `npm run dev` runs `npm run images` first. Run `npm run images`
  directly to regenerate without starting the dev server.
- **Builds:** `npm run build` only verifies that every post image has current
  variants and fails with the list of stale images otherwise. Netlify deploy
  previews are skipped (via `netlify-ignore.sh`) while a PR's variants are
  still pending from the Action; production always builds.

Adding a post image while `npm run dev` is already running needs a
dev-server restart (or `npm run images`) before its `<picture>` has real
variants.

### Resume PDF

The downloadable resume (`public/dan_holloran_resume.pdf`, linked from
`/resume`) is a static export of the live resume data — `resume.ts` plus
everything it reads from (`skills.ts`, `past-locations.json`,
`theme/utils/constants.ts`, `data/location.json`) — kept in sync by a human
re-running the Claude skill `resume-pdf-export`. It isn't regenerated
automatically, since that skill isn't available in CI. To guard against the
PDF silently going stale, a combined content fingerprint of those source
files, the PDF's own fingerprint, and the "years of experience" value the
exporting machine renders from its local year (which no file stores, so a year
rollover alone can make the PDF stale) are recorded in
`.vitepress/data/resumePdfManifest.json`. The check compares that value against
the current UTC year:

1. Edit `resume.ts` (or one of the files it reads from).
2. Re-run the `resume-pdf-export` skill to regenerate the PDF.
3. Run `npm run resume:pdf:sync` to record the new state.
4. Commit the resume source file(s), the PDF, and
   `resumePdfManifest.json` together.

If the source data changed but the PDF's bytes didn't, `resume:pdf:sync`
refuses (the export skill most likely never actually ran) unless you pass
`npm run resume:pdf:sync --force` (or `npm run resume:pdf:sync -- --force`;
both work, since the script also reads the `npm_config_force` variable npm
sets when it claims a bare `--force` for itself).

`npm run build` runs `npm run resume:pdf:check` first and fails with a fix-it
message if a content fingerprint doesn't match or a file is missing. A stale
years-of-experience value on its own only prints a warning, so January 1st
doesn't block CI or deploys. After January 1st, re-export the PDF and run
`npm run resume:pdf:sync` to bring it up to date. The content check also runs
against the real committed files in `resumePdfManifest.test.ts`, so `npm run
test:ci` (part of the `ci` GitHub Action) catches drift on every PR, not
just at deploy time. It intentionally does **not** run at `vitepress
dev`/`preview` config-load time — nothing regenerates the PDF the way `npm
run images` does for post images, so that would just break local dev the
moment the resume data changes.

### Sweep commits: the `Skip-Modified` trailer

The sitemap `lastmod` date and the post "last modified" date come from git
history (`gitLastModified` in `.vitepress/theme/utils/gitLastModified.ts`).
A commit that carries the trailer `Skip-Modified: true` is ignored when
picking a file's last-modified date, so mechanical changes don't make every
post look freshly edited.

Add the trailer to any sweep commit that changes post files without changing
their content: Prettier runs, frontmatter migrations, description trims,
bulk renames. Git only reads trailers from the last paragraph of the message,
so keep it in the final block, with no blank line between it and any other
trailers:

```text
Trim post descriptions to 160 characters

Skip-Modified: true
Co-Authored-By: Name <name@example.com>
```

PRs are squash-merged, so the trailer must be in the final squash commit
message, not just on a branch commit. GitHub's default squash message
concatenates the branch commits, so edit it before merging and put
`Skip-Modified: true` in the last paragraph, in the same block as any
`Co-authored-by:` lines. Commits that touch more than 20 markdown
files are skipped automatically, but rely on the trailer for smaller sweeps.
If every commit for a file is skipped and the file has 50 or fewer commits,
its creation commit date is used instead; otherwise no git date is returned. Trailer parsing needs Git 2.22 or newer; on older Git the trailer is
silently ignored and only the 20-file threshold applies. The behavior is
pinned by `.vitepress/tests/utils/gitLastModified.test.ts`.

### Error reporting

Production builds report browser errors to [Sentry](https://sentry.io) with `@sentry/vue`, filtered and scrubbed by `@neon-pixels/sentry`. Errors only: no tracing, Session Replay, or session tracking, and no user info or cookies, so it does not depend on analytics consent. The SDK is a separate chunk loaded after the page has finished loading (`startErrorReporting.ts`), so it is not in the entry bundle and a failed load never breaks a page (errors thrown before it loads are not reported). The DSN is a public constant in `.vitepress/theme/utils/errorReporting.ts`, the Sentry ingest origin is allowed in `connect-src` (`CSP_DIRECTIVES` in `.vitepress/theme/utils/contentSecurityPolicy.ts`), and the privacy page describes what is sent.

Only the production site reports browser errors; deploy previews and local builds do not. `initErrorReporting` passes just the production origin (`SITE_URL`) to `allowUrls`, so an error whose stack trace points at a preview or local bundle is dropped before it is sent. The filter reads the script URL in the stack trace, so an error with no script URL (for example a promise rejected with a string) is not filtered. The Sentry environment still comes from Netlify's `CONTEXT`, read at build time, and labels whatever a non-production build does send as `preview` or `development`.

#### Source maps (optional)

Builds always generate hidden source maps. They are uploaded to Sentry only when all three variables are set in the build environment (for example the Netlify environment):

| Variable            | Description                                            |
| ------------------- | ------------------------------------------------------ |
| `SENTRY_AUTH_TOKEN` | Sentry auth token with release/source map write access |
| `SENTRY_ORG`        | Sentry organization slug                               |
| `SENTRY_PROJECT`    | Sentry project slug                                    |

Without them the build still succeeds, uploads nothing, and logs `Source map upload skipped`. Either way every `.map` file is removed from the published output (checked by `npm run test:dist`).

### Content-Security-Policy

Every build writes one enforced, hashed `Content-Security-Policy` (`@neon-pixels/security`'s `writeHeadersFile`, run last in `buildEnd` by `.vitepress/theme/utils/contentSecurityPolicy.ts`). Inline scripts and styles are allowed by SHA-256 hash, never `'unsafe-inline'` or `'unsafe-eval'`. The same call writes the other security headers (HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), so none of them live in `public/_headers`: the writer refuses to append when that file already sets one. Browsers send violations to this site's Sentry project through the security endpoint in `contentSecurityPolicy.ts` (a public value, like the DSN), tagged with `sentry_environment` `production`, `preview`, or `development` from Netlify's `CONTEXT`. Find them in Sentry as CSP issues, filtered by that environment. A new third-party host goes in `CSP_DIRECTIVES` in that file, for the one directive that needs it.

Inline `style` attributes and event handlers are gone from the site, so no hash has to cover them: static styles are scoped CSS or utility classes, code highlighting colors are classes (`shk-*`) and theme swatch colors are classes (`hex-*`), both generated from the theme data into a virtual stylesheet (`.vitepress/theme/utils/themeStylesheet.ts`). The build fails when a page has inline markup no hash can cover (a `style` attribute, event handler, or `javascript:` URL), naming each file and attribute. Components that Vue renders only in the browser, such as the 404 page, are not in the built pages, so `theme/inlineStyles.test.ts` also scans every template for them. Do not reintroduce `:style`, `v-show`, raw `style` attributes, or `onclick=""`-style attributes in templates or posts (`npm run build` fails on any in the built pages).

### Available Commands

| Command                    | Description                               |
| -------------------------- | ----------------------------------------- |
| `npm run dev`              | Start the development server              |
| `npm run build`            | Build for production                      |
| `npm run build:production` | Build with `.env.production` decrypted    |
| `npm run images`           | Generate responsive post images           |
| `npm run resume:pdf:check` | Verify the resume PDF matches resume.ts   |
| `npm run resume:pdf:sync`  | Record the resume PDF as freshly exported |
| `npm run test`             | Run tests in watch mode                   |
| `npm run test:ui`          | Run tests with Vitest UI                  |
| `npm run test:ci`          | Run tests once (CI mode)                  |
| `npm run lint`             | Check formatting and linting              |
| `npm run lint:fix`         | Fix formatting and linting issues         |
