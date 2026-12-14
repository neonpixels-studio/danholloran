// Runs LinkedIn's OAuth sign-in on localhost and prints the two secrets the
// workflow needs. Re-run it when the token expires (about every 60 days).
import { buildRedirectUri, requestAuthorizationCode } from "./signIn.mjs";

const HOST = "localhost";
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

async function exchangeCode(code) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: buildRedirectUri(HOST),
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

const code = await requestAuthorizationCode({
  service: "LinkedIn",
  host: HOST,
  authorizeUrl: AUTHORIZE_URL,
  parameters: { client_id: clientId, scope: SCOPES },
});
const token = await exchangeCode(code);
const personUrn = await fetchPersonUrn(token.access_token);
const lifetimeDays = Math.floor(token.expires_in / SECONDS_PER_DAY);

console.log(`LINKEDIN_ACCESS_TOKEN (expires in ${lifetimeDays} days):`);
console.log(`${token.access_token}\n`);
console.log("LINKEDIN_PERSON_URN:");
console.log(personUrn);
