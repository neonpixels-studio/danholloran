import { describe, expect, it, vi } from "vitest";
import {
  checkLivePage,
  parseOpenGraph,
} from "../../../../scripts/social/livePage.mjs";
import { blueskyPlatform } from "../../../../scripts/social/platforms/bluesky.mjs";
import { linkedinPlatform } from "../../../../scripts/social/platforms/linkedin.mjs";
import { xPlatform } from "../../../../scripts/social/platforms/x.mjs";
import { StateSaveError } from "../../../../scripts/social/stateBranch.mjs";
import { buildText } from "../../../../scripts/social/text.mjs";
import {
  createTokenKey,
  decryptToken,
  encryptToken,
} from "../../../../scripts/social/xTokens.mjs";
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
  const tokenKey = createTokenKey();
  const environment = {
    X_CLIENT_ID: "client-id",
    X_CLIENT_SECRET: "client-secret",
  };
  const handlers: Record<string, Handler> = {
    "oauth2/token": () =>
      jsonResponse({ access_token: "access-1", refresh_token: "refresh-2" }),
    "/2/tweets": () => jsonResponse({ data: { id: "42" } }, { status: 201 }),
  };
  const makeState = () => ({
    readFile: vi.fn((_file: string) => encryptToken("refresh-1", tokenKey)),
    saveFile: vi.fn((_file: string, _contents: string, _message: string) => {}),
  });
  const connect = (
    fetchImpl: ReturnType<typeof mockFetch>,
    { state = makeState(), log = silent, key = tokenKey } = {},
  ) =>
    xPlatform.connect({
      environment: { ...environment, X_TOKEN_KEY: key },
      state,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      log,
    } as unknown as Parameters<typeof xPlatform.connect>[0]);

  it("trades the saved refresh token once, then posts with the access token", async () => {
    const fetchImpl = mockFetch(handlers);
    const log = vi.fn();
    const publish = await connect(fetchImpl, { log });
    expect(await publish({ post, text: "hello" })).toBe(
      "https://x.com/i/web/status/42",
    );
    await publish({ post, text: "again" });

    expect(callsTo(fetchImpl, "oauth2/token")).toHaveLength(1);
    const [, refresh] = callsTo(fetchImpl, "oauth2/token")[0];
    expect(String(refresh?.body)).toBe(
      "grant_type=refresh_token&refresh_token=refresh-1",
    );
    expect(refresh?.headers).toEqual({
      Authorization: `Basic ${btoa("client-id:client-secret")}`,
    });
    const [, create] = callsTo(fetchImpl, "/2/tweets")[0];
    expect(create?.headers).toMatchObject({ Authorization: "Bearer access-1" });
    expect(bodyOf(fetchImpl, "/2/tweets")).toEqual({ text: "hello" });
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("billable create succeeded: a"),
    );
  });

  it("saves the new refresh token, encrypted, before anything is posted", async () => {
    const fetchImpl = mockFetch(handlers);
    const state = makeState();
    await connect(fetchImpl, { state });
    expect(callsTo(fetchImpl, "/2/tweets")).toHaveLength(0);
    const [file, contents] = state.saveFile.mock.calls[0];
    expect(file).toBe("x-token.json");
    expect(contents).not.toContain("refresh-2");
    expect(decryptToken(contents, tokenKey)).toBe("refresh-2");
  });

  it("posts nothing when the new refresh token cannot be saved", async () => {
    const fetchImpl = mockFetch(handlers);
    const state = makeState();
    state.saveFile.mockImplementation(() => {
      throw new StateSaveError("Could not save x-token.json");
    });
    await expect(connect(fetchImpl, { state })).rejects.toThrow(StateSaveError);
    expect(callsTo(fetchImpl, "/2/tweets")).toHaveLength(0);
  });

  it("saves nothing when X keeps the same refresh token", async () => {
    const fetchImpl = mockFetch({
      ...handlers,
      "oauth2/token": () => jsonResponse({ access_token: "access-1" }),
    });
    const state = makeState();
    await connect(fetchImpl, { state });
    expect(state.saveFile).not.toHaveBeenCalled();
  });

  it("points to the auth helper when X rejects the refresh token", async () => {
    const fetchImpl = mockFetch({
      "oauth2/token": () =>
        jsonResponse(
          { error: "invalid_request", error_description: "Token was invalid" },
          { status: 400 },
        ),
    });
    await expect(connect(fetchImpl)).rejects.toThrow(
      /HTTP 400\): Token was invalid\. .*x-auth\.mjs/,
    );
  });

  it("does not use up the refresh token when it cannot be read", async () => {
    const fetchImpl = mockFetch(handlers);
    const state = makeState();
    await expect(
      connect(fetchImpl, { state, key: createTokenKey() }),
    ).rejects.toThrow("X_TOKEN_KEY does not open");
    state.readFile.mockImplementation(() => {
      throw new Error("ENOENT");
    });
    await expect(connect(fetchImpl, { state })).rejects.toThrow(
      "No saved X sign-in",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports why a create was rejected", async () => {
    const fetchImpl = mockFetch({
      ...handlers,
      "/2/tweets": () =>
        jsonResponse({ detail: "No credits left" }, { status: 402 }),
    });
    const publish = await connect(fetchImpl);
    await expect(publish({ post, text: "hello" })).rejects.toThrow(
      "X create failed (HTTP 402): No credits left",
    );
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
