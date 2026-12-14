import { REQUEST_TIMEOUT_MS, X_TOKEN_FILE } from "../config.mjs";
import { decryptToken, encryptToken, requestTokens } from "../xTokens.mjs";

const CREATE_URL = "https://api.x.com/2/tweets";
const RENEW_HINT =
  "If this keeps happening, re-run the auth helper (node scripts/social/x-auth.mjs).";

function readSavedToken({ environment, state }) {
  let contents;
  try {
    contents = state.readFile(X_TOKEN_FILE);
  } catch (error) {
    throw new Error(
      `No saved X sign-in (${X_TOKEN_FILE}). Run the auth helper (node scripts/social/x-auth.mjs).`,
      { cause: error },
    );
  }
  return decryptToken(contents, environment.X_TOKEN_KEY);
}

// X access tokens last two hours, so every run trades the saved refresh token
// for a new pair. X can retire the old refresh token as soon as it is used, so
// the new one is saved before anything is posted.
async function refreshAccessToken({ environment, state, fetchImpl }) {
  const savedToken = readSavedToken({ environment, state });
  const { accessToken, refreshToken } = await requestTokens({
    clientId: environment.X_CLIENT_ID,
    clientSecret: environment.X_CLIENT_SECRET,
    parameters: { grant_type: "refresh_token", refresh_token: savedToken },
    fetchImpl,
  }).catch((error) => {
    throw new Error(`${error.message}. ${RENEW_HINT}`, { cause: error });
  });
  if (refreshToken && refreshToken !== savedToken) {
    state.saveFile(
      X_TOKEN_FILE,
      encryptToken(refreshToken, environment.X_TOKEN_KEY),
      "Renew the X sign-in",
    );
  }
  return accessToken;
}

export const xPlatform = {
  credentials: ["X_CLIENT_ID", "X_CLIENT_SECRET", "X_TOKEN_KEY"],

  async connect({ environment, state, fetchImpl = fetch, log = console.log }) {
    const accessToken = await refreshAccessToken({
      environment,
      state,
      fetchImpl,
    });

    return async function publish({ post, text }) {
      const response = await fetchImpl(CREATE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = payload.detail ?? payload.title ?? "no details";
        throw new Error(`X create failed (HTTP ${response.status}): ${detail}`);
      }
      log(`X billable create succeeded: ${post.slug} (id ${payload.data.id})`);
      return `https://x.com/i/web/status/${payload.data.id}`;
    };
  },
};
