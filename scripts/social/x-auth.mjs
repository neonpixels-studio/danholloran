// Runs X's OAuth sign-in on this machine, saves the encrypted sign-in to the
// social-state branch, and prints the key the workflow needs to open it.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STATE_BRANCH, X_TOKEN_FILE } from "./config.mjs";
import { buildRedirectUri, requestAuthorizationCode } from "./signIn.mjs";
import { openStateBranch } from "./stateBranch.mjs";
import { createTokenKey, encryptToken, requestTokens } from "./xTokens.mjs";

// X does not accept "localhost" here.
const HOST = "127.0.0.1";
const AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const USER_URL = "https://api.x.com/2/users/me";
// offline.access is what makes X issue a refresh token.
const SCOPES = "tweet.read tweet.write users.read offline.access";
const VERIFIER_BYTES = 32;

const clientId = process.env.X_CLIENT_ID;
const clientSecret = process.env.X_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  throw new Error(
    "Set X_CLIENT_ID and X_CLIENT_SECRET first (see scripts/social/README.md).",
  );
}

async function signIn() {
  const codeVerifier = randomBytes(VERIFIER_BYTES).toString("base64url");
  const code = await requestAuthorizationCode({
    service: "X",
    host: HOST,
    authorizeUrl: AUTHORIZE_URL,
    parameters: {
      client_id: clientId,
      scope: SCOPES,
      code_challenge: createHash("sha256")
        .update(codeVerifier)
        .digest("base64url"),
      code_challenge_method: "S256",
    },
  });
  const tokens = await requestTokens({
    clientId,
    clientSecret,
    parameters: {
      grant_type: "authorization_code",
      code,
      redirect_uri: buildRedirectUri(HOST),
      code_verifier: codeVerifier,
    },
  });
  if (!tokens.refreshToken) {
    throw new Error("X did not return a refresh token, so nothing was saved.");
  }
  return tokens;
}

async function fetchUsername(accessToken) {
  const response = await fetch(USER_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(
      `X returned HTTP ${response.status}: ${await response.text()}`,
    );
  }
  const { data } = await response.json();
  return data.username;
}

// Works in a throwaway clone, so this checkout is never touched.
function saveSignIn(contents) {
  const directory = mkdtempSync(join(tmpdir(), "social-state-"));
  const remoteUrl = execFileSync("git", ["remote", "get-url", "origin"], {
    encoding: "utf8",
  }).trim();
  try {
    execFileSync("git", [
      "clone",
      "--quiet",
      "--single-branch",
      "--branch",
      STATE_BRANCH,
      remoteUrl,
      directory,
    ]);
    openStateBranch(directory).saveFile(
      X_TOKEN_FILE,
      contents,
      "Save a new X sign-in",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const { accessToken, refreshToken } = await signIn();
const username = await fetchUsername(accessToken);
const tokenKey = createTokenKey();
saveSignIn(encryptToken(refreshToken, tokenKey));

console.log(`Signed in as @${username}. Announcements will post from there.\n`);
console.log("X_TOKEN_KEY:");
console.log(tokenKey);
