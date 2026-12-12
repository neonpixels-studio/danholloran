import { REQUEST_TIMEOUT_MS } from "../config.mjs";
import { buildLinkFacet } from "../text.mjs";
import { uploadThumbnailOrSkip } from "./thumbnail.mjs";

const SERVICE_URL = "https://bsky.social/xrpc";
const POST_COLLECTION = "app.bsky.feed.post";

// Plain XRPC calls instead of @atproto/api: that package pins zod 3, which has an
// unpatched high advisory that fails the dependency audit.
async function callXrpc({ method, headers, body, fetchImpl }) {
  const response = await fetchImpl(`${SERVICE_URL}/${method}`, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload.message ?? payload.error ?? "no details";
    throw new Error(
      `Bluesky ${method} failed (HTTP ${response.status}): ${detail}`,
    );
  }
  return payload;
}

export const blueskyPlatform = {
  credentials: ["BLUESKY_HANDLE", "BLUESKY_APP_PASSWORD"],

  // Signs in once; the returned publish() reuses that session for the run.
  async connect({ environment, fetchImpl = fetch, log = console.log }) {
    const session = await callXrpc({
      method: "com.atproto.server.createSession",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: environment.BLUESKY_HANDLE,
        password: environment.BLUESKY_APP_PASSWORD,
      }),
      fetchImpl,
    });
    const authorization = { Authorization: `Bearer ${session.accessJwt}` };

    async function uploadBlob({ bytes, contentType }) {
      const { blob } = await callXrpc({
        method: "com.atproto.repo.uploadBlob",
        headers: { ...authorization, "Content-Type": contentType },
        body: bytes,
        fetchImpl,
      });
      return blob;
    }

    return async function publish({ post, text, openGraph }) {
      const thumb = await uploadThumbnailOrSkip({
        imageUrl: openGraph.image,
        upload: uploadBlob,
        fetchImpl,
        log,
      });
      const { uri } = await callXrpc({
        method: "com.atproto.repo.createRecord",
        headers: { ...authorization, "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: session.did,
          collection: POST_COLLECTION,
          record: {
            $type: POST_COLLECTION,
            text,
            createdAt: new Date().toISOString(),
            langs: ["en"],
            facets: [buildLinkFacet(text, post.url)],
            embed: {
              $type: "app.bsky.embed.external",
              external: {
                uri: post.url,
                title: openGraph.title ?? post.title,
                description: openGraph.description ?? post.description ?? "",
                thumb,
              },
            },
          },
        }),
        fetchImpl,
      });
      const recordKey = uri.split("/").at(-1);
      return `https://bsky.app/profile/${session.handle}/post/${recordKey}`;
    };
  },
};
