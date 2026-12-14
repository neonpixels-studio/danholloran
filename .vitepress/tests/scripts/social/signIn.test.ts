// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { requestAuthorizationCode } from "../../../../scripts/social/signIn.mjs";

// Plays the browser: follows the sign-in link by calling the redirect URL.
function signIn(reply: (state: string) => Record<string, string>) {
  const opened: URL[] = [];
  const code = requestAuthorizationCode({
    service: "Example",
    host: "127.0.0.1",
    authorizeUrl: "https://example.test/authorize",
    parameters: { client_id: "client", scope: "read write" },
    log: vi.fn(),
    openUrl: async (signInUrl: string) => {
      const url = new URL(signInUrl);
      opened.push(url);
      const redirect = new URL(url.searchParams.get("redirect_uri") ?? "");
      await fetch(new URL("/favicon.ico", redirect));
      const state = url.searchParams.get("state") ?? "";
      redirect.search = String(new URLSearchParams(reply(state)));
      await fetch(redirect);
    },
  });
  return { code, opened };
}

describe("requestAuthorizationCode", () => {
  it("returns the code from the callback, ignoring other requests", async () => {
    const { code, opened } = signIn((state) => ({ state, code: "abc" }));
    expect(await code).toBe("abc");
    expect(Object.fromEntries(opened[0].searchParams)).toMatchObject({
      response_type: "code",
      client_id: "client",
      scope: "read write",
      redirect_uri: "http://127.0.0.1:8765/callback",
    });
  });

  it("rejects a callback with the wrong state", async () => {
    const { code } = signIn(() => ({ state: "forged", code: "abc" }));
    await expect(code).rejects.toThrow("wrong state");
  });

  it("reports why the service refused", async () => {
    const { code } = signIn((state) => ({ state, error: "access_denied" }));
    await expect(code).rejects.toThrow("Example sign-in failed: access_denied");
  });
});
