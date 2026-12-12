// Runs LinkedIn's OAuth sign-in on localhost and prints the two secrets the
// workflow needs. Re-run it when the token expires (about every 60 days).
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { on, once } from "node:events";
import { createServer } from "node:http";

const PORT = 8765;
const CALLBACK_PATH = "/callback";
const REDIRECT_URI = `http://localhost:${PORT}${CALLBACK_PATH}`;
const AUTHORIZE_URL = "https://www.linkedin.com/oauth/v2/authorization";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
const USER_INFO_URL = "https://api.linkedin.com/v2/userinfo";
const SCOPES = "openid profile w_member_social";
const SECONDS_PER_DAY = 86_400;

const clientId = process.env.LINKEDIN_CLIENT_ID;
const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  throw new Error(
    "Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET first (see scripts/social/README.md).",
  );
}

async function readJson(response) {
  if (!response.ok) {
    throw new Error(
      `LinkedIn returned HTTP ${response.status}: ${await response.text()}`,
    );
  }
  return response.json();
}

function readAuthorizationCode(callbackUrl, expectedState) {
  const { searchParams } = callbackUrl;
  if (searchParams.get("state") !== expectedState) {
    throw new Error("The sign-in response has the wrong state. Try again.");
  }
  const code = searchParams.get("code");
  if (!code) {
    throw new Error(
      `LinkedIn sign-in failed: ${searchParams.get("error_description") ?? "no code returned"}`,
    );
  }
  return code;
}

async function waitForCallback(server) {
  for await (const [request, response] of on(server, "request")) {
    const url = new URL(request.url, REDIRECT_URI);
    if (url.pathname === CALLBACK_PATH) {
      response.setHeader("Connection", "close");
      response.end("Return to the terminal to finish. You can close this tab.");
      return url;
    }
    response.writeHead(404).end();
  }
  throw new Error("The local server closed before LinkedIn called back.");
}

async function requestAuthorizationCode() {
  const state = randomUUID();
  const server = createServer().listen(PORT, "localhost");
  await once(server, "listening");

  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    state,
  });
  const signInUrl = `${AUTHORIZE_URL}?${query}`;
  console.log(`Sign in to LinkedIn in your browser:\n\n${signInUrl}\n`);
  if (process.platform === "darwin") {
    execFile("open", [signInUrl]);
  }

  try {
    return readAuthorizationCode(await waitForCallback(server), state);
  } finally {
    server.close();
  }
}

async function exchangeCode(code) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
    }),
  });
  return readJson(response);
}

async function fetchPersonUrn(accessToken) {
  const response = await fetch(USER_INFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const { sub } = await readJson(response);
  return `urn:li:person:${sub}`;
}

const token = await exchangeCode(await requestAuthorizationCode());
const personUrn = await fetchPersonUrn(token.access_token);
const lifetimeDays = Math.floor(token.expires_in / SECONDS_PER_DAY);

console.log(`LINKEDIN_ACCESS_TOKEN (expires in ${lifetimeDays} days):`);
console.log(`${token.access_token}\n`);
console.log("LINKEDIN_PERSON_URN:");
console.log(personUrn);
