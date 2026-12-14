# Social cross-posting

Once a day at 9:17 Pacific, `.github/workflows/social-cross-post.yml` announces newly live posts on Bluesky, X, and LinkedIn. LinkedIn only gets the `development` and `ai` topics.

**Adding a platform's secrets turns it on.** The next scheduled run posts for real. A platform with none of its secrets set is skipped with a warning; one with only some of them set fails the run.

Add secrets under **Settings > Secrets and variables > Actions > New repository secret**, or with `gh secret set NAME`, which prompts for the value so it stays out of your shell history.

## Bluesky

1. In Bluesky, open **Settings > Privacy and security > App passwords** and add one. Leave direct message access off.
2. Set `BLUESKY_HANDLE` to your handle without the `@`, for example `name.bsky.social`.
3. Set `BLUESKY_APP_PASSWORD` to the app password, not your account password.

## X

X charges per request: $0.20 to create anything containing a link, as of December 2026. Every announcement has a link, so 36 a month is about $7.

1. Sign in to the [X developer console](https://console.x.com) with the account that should post, and buy credits. Set a spending limit if the console offers one.
2. Create an app. In its user authentication settings, choose **Read and write**.
3. Under **Keys and tokens**, copy the API key and secret into `X_API_KEY` and `X_API_SECRET`.
4. Generate an access token and secret for your account, and copy them into `X_ACCESS_TOKEN` and `X_ACCESS_SECRET`. If you change the app's permissions later, generate these again: existing tokens keep the old permissions.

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

## Dry run

Run the workflow by hand from the **Actions** tab. `dry_run` is on by default, and the run summary shows the exact text for each platform.

To do the same locally, which needs no secrets:

```sh
git clone --branch social-state --single-branch "$(git remote get-url origin)" /tmp/social-state
SOCIAL_STATE_DIR=/tmp/social-state node scripts/social/run.mjs
```

`run.mjs` only posts when `DRY_RUN=false`.

## How posted state works

`posted.json` on the `social-state` branch records what each platform has announced. The run saves it after every success. If a save fails, the whole run stops, so at most one announcement can be missing from the file.

- **A save failed:** the run log shows the link of the last announcement. Add that slug to `posted.json` by hand before the next run, or it will be announced again.
- **A create timed out:** the platform may still have accepted it. Check your feed, and add the slug by hand if it is there.
- **Skip a post on one platform:** add its slug under that platform with `{ "url": null, "postedAt": null }`.
- **Announce something again:** remove its slug.
- **Turning a platform on late:** it catches up on everything since December 10, 2026, oldest first, five a day.

A failed run opens or updates a `social-post-failure` issue assigned to `grimicorn`. The next successful run closes it.

## Seeding

`seed-ledger.mjs` created the `social-state` branch from the old Obsidian logs. It marks everything dated before December 10, 2026 as announced on every platform, and refuses to run with `--push` once the branch exists.

```sh
node scripts/social/seed-ledger.mjs --logs-dir "<folder with the three log files>" [--push]
```
