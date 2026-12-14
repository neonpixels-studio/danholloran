import { REQUEST_TIMEOUT_MS, SITE_URL } from "./config.mjs";

const USER_AGENT = `danholloran-social-crosspost (+${SITE_URL})`;
const META_TAG_PATTERN = /<meta\s[^>]*>/gi;
const HTML_ENTITIES = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&lt;": "<",
  "&gt;": ">",
};
const HTML_ENTITY_PATTERN = new RegExp(
  Object.keys(HTML_ENTITIES).join("|"),
  "g",
);

export const PAGE_STATUS = {
  LIVE: "live",
  NOT_LIVE: "not live",
  ERROR: "error",
};

function request(url, fetchImpl) {
  return fetchImpl(url, {
    redirect: "manual",
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

function readAttribute(tag, name) {
  const match = new RegExp(`\\b${name}="([^"]*)"`, "i").exec(tag);
  return match?.[1].replace(
    HTML_ENTITY_PATTERN,
    (entity) => HTML_ENTITIES[entity],
  );
}

export function parseOpenGraph(html) {
  const pairs = (html.match(META_TAG_PATTERN) ?? []).map((tag) => [
    readAttribute(tag, "property"),
    readAttribute(tag, "content"),
  ]);
  const tags = new Map(pairs);
  return {
    title: tags.get("og:title"),
    description: tags.get("og:description"),
    image: tags.get("og:image"),
  };
}

// Only a 200 counts as live. A 404 is normal (the nightly deploy has not shipped
// the page yet); anything else is reported as an error.
export async function checkLivePage(url, fetchImpl = fetch) {
  try {
    const response = await request(url, fetchImpl);
    if (response.status === 404) {
      return { status: PAGE_STATUS.NOT_LIVE };
    }
    if (response.status !== 200) {
      return { status: PAGE_STATUS.ERROR, reason: `HTTP ${response.status}` };
    }
    return {
      status: PAGE_STATUS.LIVE,
      openGraph: parseOpenGraph(await response.text()),
    };
  } catch (error) {
    return { status: PAGE_STATUS.ERROR, reason: error.message };
  }
}

export async function downloadImage(url, fetchImpl = fetch) {
  if (!url) {
    throw new Error("the page has no og:image");
  }
  const response = await request(url, fetchImpl);
  if (response.status !== 200) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") ?? "image/jpeg",
  };
}
