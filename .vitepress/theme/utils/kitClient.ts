import { withTimeoutSignal } from "@utils/timeoutSignal";

const KIT_FORM_ACTION = "https://app.kit.com/forms/9565549/subscriptions";
// Bounds the Kit request so a hung connection aborts and re-enables the form
// instead of pinning status at "loading" until a page reload.
const REQUEST_TIMEOUT_MS = 10_000;

// Mirrors how Kit's own embed script (ck.5.js) reads a signup reply: the HTTP
// status alone does not say whether the address was accepted.
export type KitOutcome =
  | { kind: "subscribed" }
  | { kind: "quarantined"; verificationUrl: string }
  | { kind: "rejected" };

const KIT_DOMAINS = ["kit.com", "convertkit.com"];
const REJECTED: KitOutcome = { kind: "rejected" };

function isKitHost(hostname: string): boolean {
  return KIT_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

function toKitUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !isKitHost(url.hostname)) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

function toOutcome(body: unknown): KitOutcome {
  if (typeof body !== "object" || body === null) {
    return REJECTED;
  }
  const { status, url } = body as { status?: unknown; url?: unknown };
  if (status === "success") {
    return { kind: "subscribed" };
  }
  if (status !== "quarantined") {
    return REJECTED;
  }
  const verificationUrl = toKitUrl(url);
  if (!verificationUrl) {
    return REJECTED;
  }
  return { kind: "quarantined", verificationUrl };
}

// A body that is not JSON is a rejection; a request that dies mid-body (abort,
// dropped connection) still throws so the caller reports a network error.
async function readKitOutcome(response: Response): Promise<KitOutcome> {
  try {
    return toOutcome(await response.json());
  } catch (error) {
    if (error instanceof SyntaxError) {
      return REJECTED;
    }
    throw error;
  }
}

// Throws on network failure or timeout.
export async function postToKit(emailAddress: string): Promise<KitOutcome> {
  const timeout = withTimeoutSignal(REQUEST_TIMEOUT_MS);
  try {
    const formData = new FormData();
    formData.append("email_address", emailAddress);
    const response = await fetch(KIT_FORM_ACTION, {
      method: "POST",
      body: formData,
      headers: { Accept: "application/json" },
      signal: timeout.signal,
    });
    if (!response.ok) {
      return { kind: "rejected" };
    }
    return await readKitOutcome(response);
  } finally {
    timeout.clear();
  }
}
