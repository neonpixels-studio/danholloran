import { TwitterApi } from "twitter-api-v2";

function createTwitterClient(environment) {
  return new TwitterApi({
    appKey: environment.X_API_KEY,
    appSecret: environment.X_API_SECRET,
    accessToken: environment.X_ACCESS_TOKEN,
    accessSecret: environment.X_ACCESS_SECRET,
  });
}

// Rebuilt from the status and detail only: the library's error object also holds
// the signed request headers.
function toSafeError(error) {
  const detail = error.data?.detail ?? error.data?.title ?? error.message;
  const status = error.code ? ` (HTTP ${error.code})` : "";
  return new Error(`X create failed${status}: ${detail}`);
}

export const xPlatform = {
  credentials: [
    "X_API_KEY",
    "X_API_SECRET",
    "X_ACCESS_TOKEN",
    "X_ACCESS_SECRET",
  ],

  async connect({
    environment,
    log = console.log,
    createClient = createTwitterClient,
  }) {
    const client = createClient(environment);

    return async function publish({ post, text }) {
      try {
        const { data } = await client.v2.tweet(text);
        log(`X billable create succeeded: ${post.slug} (id ${data.id})`);
        return `https://x.com/i/web/status/${data.id}`;
      } catch (error) {
        throw toSafeError(error);
      }
    };
  },
};
