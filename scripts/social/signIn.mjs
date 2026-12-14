// The browser half of an OAuth sign-in, shared by the two auth helpers.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { on, once } from "node:events";
import { createServer } from "node:http";

const PORT = 8765;
const CALLBACK_PATH = "/callback";

export function buildRedirectUri(host) {
  return `http://${host}:${PORT}${CALLBACK_PATH}`;
}

function openInBrowser(url) {
  if (process.platform === "darwin") {
    execFile("open", [url]);
  }
}

function readAuthorizationCode({ callbackUrl, expectedState, service }) {
  const { searchParams } = callbackUrl;
  if (searchParams.get("state") !== expectedState) {
    throw new Error("The sign-in response has the wrong state. Try again.");
  }
  const code = searchParams.get("code");
  if (!code) {
    const reason =
      searchParams.get("error_description") ??
      searchParams.get("error") ??
      "no code returned";
    throw new Error(`${service} sign-in failed: ${reason}`);
  }
  return code;
}

async function waitForCallback({ server, redirectUri, service }) {
  for await (const [request, response] of on(server, "request")) {
    const url = new URL(request.url, redirectUri);
    response.setHeader("Connection", "close");
    if (url.pathname === CALLBACK_PATH) {
      response.end("Return to the terminal to finish. You can close this tab.");
      return url;
    }
    response.writeHead(404).end();
  }
  throw new Error(`The local server closed before ${service} called back.`);
}

// `host` must match the redirect URL registered with the service exactly:
// LinkedIn uses localhost, X asks for 127.0.0.1.
export async function requestAuthorizationCode({
  service,
  host,
  authorizeUrl,
  parameters,
  openUrl = openInBrowser,
  log = console.log,
}) {
  const state = randomUUID();
  const redirectUri = buildRedirectUri(host);
  const server = createServer().listen(PORT, host);
  await once(server, "listening");

  const query = new URLSearchParams({
    response_type: "code",
    redirect_uri: redirectUri,
    state,
    ...parameters,
  });
  const signInUrl = `${authorizeUrl}?${query}`;
  log(`Sign in to ${service} in your browser:\n\n${signInUrl}\n`);
  openUrl(signInUrl);

  try {
    const callbackUrl = await waitForCallback({ server, redirectUri, service });
    return readAuthorizationCode({
      callbackUrl,
      expectedState: state,
      service,
    });
  } finally {
    server.close();
  }
}
