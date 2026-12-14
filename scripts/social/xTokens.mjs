import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { REQUEST_TIMEOUT_MS } from "./config.mjs";

const TOKEN_URL = "https://api.x.com/2/oauth2/token";
const CIPHER = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function createTokenKey() {
  return randomBytes(KEY_BYTES).toString("base64");
}

function parseKey(encodedKey) {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(
      "X_TOKEN_KEY is not a key printed by the X auth helper (node scripts/social/x-auth.mjs).",
    );
  }
  return key;
}

// The state branch is public, so the refresh token is only ever stored encrypted.
export function encryptToken(token, encodedKey) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, parseKey(encodedKey), iv, {
    authTagLength: TAG_BYTES,
  });
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  const parts = { iv, tag: cipher.getAuthTag(), ciphertext };
  const encoded = Object.entries(parts).map(([name, bytes]) => [
    name,
    bytes.toString("base64"),
  ]);
  return `${JSON.stringify(Object.fromEntries(encoded), null, 2)}\n`;
}

export function decryptToken(contents, encodedKey) {
  const key = parseKey(encodedKey);
  try {
    const { iv, tag, ciphertext } = JSON.parse(contents);
    const decipher = createDecipheriv(CIPHER, key, Buffer.from(iv, "base64"), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch (error) {
    throw new Error(
      "X_TOKEN_KEY does not open the saved X sign-in. Re-run the auth helper (node scripts/social/x-auth.mjs) and update the secret.",
      { cause: error },
    );
  }
}

export async function requestTokens({
  clientId,
  clientSecret,
  parameters,
  fetchImpl = fetch,
}) {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` },
    body: new URLSearchParams(parameters),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload.error_description ?? payload.error ?? "no details";
    throw new Error(`X sign-in failed (HTTP ${response.status}): ${detail}`);
  }
  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
  };
}
