# Social cross-posting

Three times a day, `.github/workflows/social-cross-post.yml` announces newly live posts on Bluesky, X, and LinkedIn. Each run announces one post, oldest first, on every platform that still needs it, so no feed gets several in a row. LinkedIn only gets the `development` and `ai` topics, and sits out a run whose post has another topic. A [cron-job.org](https://cron-job.org) job starts it; see [Trigger](#trigger).

**Adding a platform's secrets turns it on.** The next scheduled run posts for real. A platform with none of its secrets set is skipped with a warning; one with only some of them set fails the run.

Add secrets under **Settings > Secrets and variables > Actions > New repository secret**, or with `gh secret set NAME`, which prompts for the value so it stays out of your shell history.

## Bluesky

1. In Bluesky, open **Settings > Privacy and security > App passwords** and add one. Leave direct message access off.
2. Set `BLUESKY_HANDLE` to your handle without the `@`, for example `name.bsky.social`.
3. Set `BLUESKY_APP_PASSWORD` to the app password, not your account password.

## X

X charges per request: $0.20 to create anything containing a link, as of December 2026. Every announcement has a link, so 36 a month is about $7.

1. Sign in to the [X developer console](https://console.x.com) and buy credits. Set a spending limit if the console offers one.
2. Create an app. In its user authentication settings, choose **Read and write**, the type **Web App, Automated App or Bot**, and add the callback URL `http://127.0.0.1:8765/callback`. X does not accept `localhost`.
3. Under **Keys and tokens**, copy the OAuth 2.0 **Client ID** and **Client Secret**. The Consumer Key, its secret, and the Bearer Token are not used: X has disabled that older sign-in (OAuth 1.0a) for new apps.
4. From a checkout of this repo that can push to it, run:

   ```sh
   export X_CLIENT_ID=your-client-id
   read -rs X_CLIENT_SECRET && export X_CLIENT_SECRET
   node scripts/social/x-auth.mjs
   ```

   Approve access with the account that should post. The helper prints that account's name, saves the encrypted sign-in to the `social-state` branch, and prints a key.

5. Set `X_CLIENT_ID`, `X_CLIENT_SECRET`, and `X_TOKEN_KEY` (the printed key).

There is nothing to renew while the workflow runs regularly. X access tokens last two hours, so each run that has something to announce trades the saved refresh token for a new one and saves that back to `x-token.json`, encrypted with `X_TOKEN_KEY`. If X rejects the saved sign-in, repeat step 4 and update `X_TOKEN_KEY`: the helper makes a new key each time.

## LinkedIn

1. Create an app in the [LinkedIn developer portal](https://www.linkedin.com/developers/apps). It has to be linked to a LinkedIn page.
2. On the **Products** tab, add **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**.
3. On the **Auth** tab, add the redirect URL `http://localhost:8765/callback`.
4. Copy the client ID and client secret from the same tab, then run:

   ```sh
   export LINKEDIN_CLIENT_ID=your-client-id
   read -rs LINKEDIN_CLIENT_SECRET && export LINKEDIN_CLIENT_SECRET
   node scripts/social/linkedin-auth.mjs
   ```

   The `read` line waits for you to paste the secret and press Enter, without showing it.

5. Copy the two printed values into `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_PERSON_URN`.

The token lasts about 60 days. When it expires, the run fails with "LinkedIn token expired, re-run the auth helper": repeat step 4 and update `LINKEDIN_ACCESS_TOKEN`.

LinkedIn retires each API version after about a year. Once a year, update `LINKEDIN_VERSION` in `platforms/linkedin.mjs`.

## Trigger

The workflow has no GitHub `schedule`: GitHub started this repo's scheduled runs 8 to 22 hours late, which could announce posts in the middle of the night. Instead, a job on [cron-job.org](https://cron-job.org) calls GitHub's workflow dispatch API. GitHub starts a dispatched run within seconds.

The job uses a fine-grained personal access token. Create it under **GitHub Settings > Developer settings > Fine-grained tokens** with:

- **Resource owner:** `neonpixels-studio`
- **Repository access:** only `danholloran`
- **Permissions:** **Actions: Read and write**, nothing else. It can start, rerun, and cancel workflows, but it can't read secrets or change code.
- **Expiration:** the longest allowed

The cron-job.org job:

- **URL:** `https://api.github.com/repos/neonpixels-studio/danholloran/actions/workflows/social-cross-post.yml/dispatches`
- **Schedule:** three times a day, for example 9:17, 13:17, and 17:17, time zone `America/Los_Angeles`. The number of daily runs is the most posts that can go out in a day.
- **Method:** `POST`
- **Headers:** `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`
- **Body:** `{"ref":"main","inputs":{"dry_run":"false"}}`. Use `"true"` to test a change to the job.

The production deploy has its own cron-job.org job that uses the same token; the root README's **Production deploy** entry lists its settings.

GitHub answers `204` when it accepted the run. cron-job.org emails you when a call fails, which is how an expired token shows up: create a new token with the same settings and replace it in the job's `Authorization` header.

## Dry run

Run the workflow by hand from the **Actions** tab. `dry_run` is on by default, and the run summary shows the next post to go out, with the exact text for each platform.

To do the same locally, which needs no secrets:

```sh
git clone --branch social-state --single-branch "$(git remote get-url origin)" /tmp/social-state
SOCIAL_STATE_DIR=/tmp/social-state node scripts/social/run.mjs
```

`run.mjs` only posts when `DRY_RUN=false`.

## How posted state works

`posted.json` on the `social-state` branch records what each platform has announced. The run saves it after every success. If a save fails, the whole run stops, so at most one announcement can be missing from the file.

- **A save failed:** the run log shows the link of the last announcement. Add that slug to `posted.json` by hand before the next run, or it will be announced again.
- **The save that failed was `x-token.json`:** nothing was posted to X, but the saved sign-in may be used up. Run the X auth helper again and update `X_TOKEN_KEY`.
- **A create timed out:** the platform may still have accepted it. Check your feed, and add the slug by hand if it is there.
- **A post failed on one platform:** the next run retries it there, and the other platforms sit that run out.
- **A platform keeps failing:** the other platforms move on to newer posts, and the failing one retries its oldest post every run. Fix the cause, or skip the post if only that post is rejected. The platform then catches up one post per run, and the others wait while it does.
- **Skip a post on one platform:** add its slug under that platform with `{ "url": null, "postedAt": null }`.
- **Announce something again:** remove its slug.
- **Turning a platform on late:** it catches up on everything since December 10, 2026, oldest first, one per run. Newer posts wait on every platform until it has caught up.

A post still unannounced on a turned-on platform more than 3 days after its publish time fails every run until it is announced or skipped (`UNANNOUNCED_LIMIT_DAYS` in `config.mjs`). The run summary names the post, the platform, and the reason: the page returns 404, the live check fails, the post has no usable title or description, the platform failed, or the post is still waiting behind older ones. That includes the catch-up after turning a platform on late. Dry runs and platforms with none of their secrets set never fail this way.

A failed run opens or updates a `social-post-failure` issue assigned to `grimicorn`. The next successful run closes it.

## Seeding

`seed-ledger.mjs` created the `social-state` branch from the old Obsidian logs. It marks everything dated before December 10, 2026 as announced on every platform, and refuses to run with `--push` once the branch exists.

```sh
node scripts/social/seed-ledger.mjs --logs-dir "<folder with the three log files>" [--push]
```
