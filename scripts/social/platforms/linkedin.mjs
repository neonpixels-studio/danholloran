import { REQUEST_TIMEOUT_MS } from "../config.mjs";
import { escapeLinkedInText } from "../text.mjs";
import { uploadThumbnailOrSkip } from "./thumbnail.mjs";

const API_URL = "https://api.linkedin.com";
// LinkedIn retires each version about a year after release; bump this yearly.
const LINKEDIN_VERSION = "202611";
const EXPIRED_TOKEN_STATUS = 401;
const EXPIRED_TOKEN_MESSAGE =
  "LinkedIn token expired, re-run the auth helper (node scripts/social/linkedin-auth.mjs).";

export const linkedinPlatform = {
  credentials: ["LINKEDIN_ACCESS_TOKEN", "LINKEDIN_PERSON_URN"],

  async connect({ environment, fetchImpl = fetch, log = console.log }) {
    const author = environment.LINKEDIN_PERSON_URN;
    const authorization = {
      Authorization: `Bearer ${environment.LINKEDIN_ACCESS_TOKEN}`,
    };
    const restHeaders = {
      ...authorization,
      "Content-Type": "application/json",
      "LinkedIn-Version": LINKEDIN_VERSION,
      "X-Restli-Protocol-Version": "2.0.0",
    };

    async function call(url, options) {
      const response = await fetchImpl(url, {
        ...options,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === EXPIRED_TOKEN_STATUS) {
        throw new Error(EXPIRED_TOKEN_MESSAGE);
      }
      if (!response.ok) {
        const { message } = await response.json().catch(() => ({}));
        throw new Error(
          `LinkedIn request failed (HTTP ${response.status}): ${message ?? "no details"}`,
        );
      }
      return response;
    }

    // Checks the token without posting. LinkedIn's introspection endpoint needs
    // the app's client secret, which this workflow deliberately does not hold.
    async function assertTokenMatchesAuthor() {
      const response = await call(`${API_URL}/v2/userinfo`, {
        headers: authorization,
      });
      const { sub } = await response.json();
      if (author !== `urn:li:person:${sub}`) {
        throw new Error(
          "LINKEDIN_PERSON_URN does not belong to LINKEDIN_ACCESS_TOKEN. Re-run the auth helper and update both secrets.",
        );
      }
    }

    async function uploadImage({ bytes }) {
      const response = await call(
        `${API_URL}/rest/images?action=initializeUpload`,
        {
          method: "POST",
          headers: restHeaders,
          body: JSON.stringify({ initializeUploadRequest: { owner: author } }),
        },
      );
      const { value } = await response.json();
      await call(value.uploadUrl, {
        method: "PUT",
        headers: authorization,
        body: bytes,
      });
      return value.image;
    }

    await assertTokenMatchesAuthor();

    return async function publish({ post, text, openGraph }) {
      const thumbnail = await uploadThumbnailOrSkip({
        imageUrl: openGraph.image,
        upload: uploadImage,
        fetchImpl,
        log,
      });
      const response = await call(`${API_URL}/rest/posts`, {
        method: "POST",
        headers: restHeaders,
        body: JSON.stringify({
          author,
          commentary: escapeLinkedInText(text),
          visibility: "PUBLIC",
          distribution: {
            feedDistribution: "MAIN_FEED",
            targetEntities: [],
            thirdPartyDistributionChannels: [],
          },
          // The API does not scrape links, so the preview card is sent explicitly.
          content: {
            article: {
              source: post.url,
              title: openGraph.title ?? post.title,
              description: openGraph.description ?? post.description,
              thumbnail,
            },
          },
          lifecycleState: "PUBLISHED",
          isReshareDisabledByAuthor: false,
        }),
      });
      const urn = response.headers.get("x-restli-id");
      return `https://www.linkedin.com/feed/update/${urn}/`;
    };
  },
};
