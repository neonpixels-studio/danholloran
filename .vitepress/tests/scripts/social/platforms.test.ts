import { describe, expect, it, vi } from "vitest";
import {
  checkLivePage,
  parseOpenGraph,
} from "../../../../scripts/social/livePage.mjs";
import { blueskyPlatform } from "../../../../scripts/social/platforms/bluesky.mjs";
import { linkedinPlatform } from "../../../../scripts/social/platforms/linkedin.mjs";
import { xPlatform } from "../../../../scripts/social/platforms/x.mjs";
import { buildText } from "../../../../scripts/social/text.mjs";
import { jsonResponse, makePost } from "./fixtures";

const IMAGE_URL = "https://danholloran.me/image.jpg";
const UPLOAD_URL = "https://upload.test/image";
const post = makePost("a", { title: "CSS if()" });
const openGraph = {
  title: "Card title",
  description: "Card description",
  image: IMAGE_URL,
};
const silent = () => {};

type Handler = (options: RequestInit) => Response;

// Routes each request to the first handler whose key the URL contains.
function mockFetch(handlers: Record<string, Handler>) {
  return vi.fn(async (url: string, options: RequestInit = {}) => {
    const key = Object.keys(handlers).find((part) => url.includes(part));
    if (!key) {
      throw new Error(`Unexpected request: ${url}`);
    }
    return handlers[key](options);
  });
}

const callsTo = (fetchImpl: ReturnType<typeof mockFetch>, part: string) =>
  fetchImpl.mock.calls.filter(([url]) => url.includes(part));

const bodyOf = (fetchImpl: ReturnType<typeof mockFetch>, part: string) =>
  JSON.parse(String(callsTo(fetchImpl, part)[0][1]?.body));

const imageResponse = () =>
  new Response("jpeg", { headers: { "content-type": "image/jpeg" } });

describe("checkLivePage", () => {
  const check = (status: number) =>
    checkLivePage(
      post.url,
      vi.fn(async () => new Response(null, { status })),
    );

  it("separates live, not live and error", async () => {
    expect((await check(200)).status).toBe("live");
    expect((await check(404)).status).toBe("not live");
    expect((await check(503)).status).toBe("error");
    expect((await check(301)).status).toBe("error");
  });

  it("reports a network failure as an error", async () => {
    const page = await checkLivePage(
      post.url,
      vi.fn(async () => {
        throw new Error("timed out");
      }),
    );
    expect(page).toEqual({ status: "error", reason: "timed out" });
  });

  it("reads and decodes Open Graph tags", () => {
    const html = `<meta property="og:title" content="A &amp; B&#39;s &quot;C&quot;"><meta property="og:image" content="${IMAGE_URL}">`;
    expect(parseOpenGraph(html)).toEqual({
      title: `A & B's "C"`,
      description: undefined,
      image: IMAGE_URL,
    });
  });
});

describe("Bluesky", () => {
  const environment = {
    BLUESKY_HANDLE: "dan.test",
    BLUESKY_APP_PASSWORD: "app-password",
  };
  const handlers = {
    createSession: () =>
      jsonResponse({ accessJwt: "jwt", did: "did:plc:1", handle: "dan.test" }),
    uploadBlob: () => jsonResponse({ blob: { $type: "blob" } }),
    createRecord: () =>
      jsonResponse({ uri: "at://did:plc:1/app.bsky.feed.post/abc" }),
    "image.jpg": imageResponse,
  };
  const text = buildText("bluesky", post);

  it("posts a linked record with a card, reusing one session", async () => {
    const fetchImpl = mockFetch(handlers);
    const publish = await blueskyPlatform.connect({
      environment,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      log: silent,
    });
    const url = await publish({ post, text, openGraph });
    await publish({ post, text, openGraph });

    expect(url).toBe("https://bsky.app/profile/dan.test/post/abc");
    expect(callsTo(fetchImpl, "createSession")).toHaveLength(1);
    const { record } = bodyOf(fetchImpl, "createRecord");
    expect(record.text).toBe(text);
    expect(record.facets[0].features[0].uri).toBe(post.url);
    expect(record.embed.external).toEqual({
      uri: post.url,
      title: "Card title",
      description: "Card description",
      thumb: { $type: "blob" },
    });
  });

  it("posts without a thumbnail when the upload fails", async () => {
    const fetchImpl = mockFetch({
      ...handlers,
      uploadBlob: () => jsonResponse({ error: "TooLarge" }, { status: 413 }),
    });
    const publish = await blueskyPlatform.connect({
      environment,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      log: silent,
    });
    await publish({ post, text, openGraph });
    const { record } = bodyOf(fetchImpl, "createRecord");
    expect(record.embed.external).not.toHaveProperty("thumb");
    expect(record.embed.external.uri).toBe(post.url);
  });

  it("fails with the server's message when sign-in is rejected", async () => {
    const fetchImpl = mockFetch({
      createSession: () =>
        jsonResponse({ message: "Invalid password" }, { status: 401 }),
    });
    await expect(
      blueskyPlatform.connect({
        environment,
        fetchImpl: fetchImpl as unknown as typeof fetch,
        log: silent,
      }),
    ).rejects.toThrow("HTTP 401): Invalid password");
  });
});

describe("X", () => {
  const connect = (tweet: (text: string) => Promise<unknown>, log = silent) =>
    xPlatform.connect({
      environment: {},
      log,
      createClient: (() => ({ v2: { tweet } })) as unknown as NonNullable<
        Parameters<typeof xPlatform.connect>[0]["createClient"]
      >,
    });

  it("returns the link and logs the billable create", async () => {
    const tweet = vi.fn(async () => ({ data: { id: "42" } }));
    const log = vi.fn();
    const publish = await connect(tweet, log);
    expect(await publish({ post, text: "hello" })).toBe(
      "https://x.com/i/web/status/42",
    );
    expect(tweet).toHaveBeenCalledWith("hello");
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("billable create succeeded: a"),
    );
  });

  it("reports the reason without leaking the signed request", async () => {
    const error = Object.assign(new Error("Request failed"), {
      code: 402,
      data: { detail: "No credits left" },
      request: { headers: { Authorization: "OAuth secret" } },
    });
    const publish = await connect(vi.fn().mockRejectedValue(error));
    const failure = await publish({ post, text: "hello" }).catch(
      (reason: unknown) => reason,
    );
    expect(failure).toMatchObject({
      message: "X create failed (HTTP 402): No credits left",
    });
    expect(failure).not.toHaveProperty("request");
  });
});

describe("LinkedIn", () => {
  const environment = {
    LINKEDIN_ACCESS_TOKEN: "token",
    LINKEDIN_PERSON_URN: "urn:li:person:me",
  };
  const handlers: Record<string, Handler> = {
    userinfo: () => jsonResponse({ sub: "me" }),
    initializeUpload: () =>
      jsonResponse({
        value: { uploadUrl: UPLOAD_URL, image: "urn:li:image:1" },
      }),
    [UPLOAD_URL]: () => new Response(null, { status: 201 }),
    "image.jpg": imageResponse,
    "/rest/posts": () =>
      new Response(null, {
        status: 201,
        headers: { "x-restli-id": "urn:li:share:9" },
      }),
  };
  const text = buildText("linkedin", post);
  const connect = (fetchImpl: ReturnType<typeof mockFetch>) =>
    linkedinPlatform.connect({
      environment,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      log: silent,
    });

  it("creates a public post with escaped text and an article card", async () => {
    const fetchImpl = mockFetch(handlers);
    const publish = await connect(fetchImpl);
    expect(await publish({ post, text, openGraph })).toBe(
      "https://www.linkedin.com/feed/update/urn:li:share:9/",
    );
    const body = bodyOf(fetchImpl, "/rest/posts");
    expect(body).toMatchObject({
      author: "urn:li:person:me",
      visibility: "PUBLIC",
      content: {
        article: { source: post.url, thumbnail: "urn:li:image:1" },
      },
    });
    expect(body.commentary).toContain("CSS if\\(\\)");
    const [, options] = callsTo(fetchImpl, "/rest/posts")[0];
    expect(options?.headers).toMatchObject({
      "LinkedIn-Version": expect.stringMatching(/^\d{6}$/),
    });
  });

  it("explains an expired token before posting anything", async () => {
    const fetchImpl = mockFetch({
      ...handlers,
      userinfo: () => jsonResponse({}, { status: 401 }),
    });
    await expect(connect(fetchImpl)).rejects.toThrow(
      "LinkedIn token expired, re-run the auth helper",
    );
    expect(callsTo(fetchImpl, "/rest/posts")).toHaveLength(0);
  });

  it("rejects a person URN that belongs to another account", async () => {
    const fetchImpl = mockFetch({
      ...handlers,
      userinfo: () => jsonResponse({ sub: "someone-else" }),
    });
    await expect(connect(fetchImpl)).rejects.toThrow("does not belong to");
  });
});
