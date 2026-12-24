import { describe, it, expect, vi, afterEach } from "vitest";
import { postToKit } from "../../theme/utils/kitClient";

const EMAIL_ADDRESS = "reader@example.com";

function stubFetch(body: string, status = 200) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(body, { status }));
}

describe("postToKit", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns subscribed on status success", async () => {
    stubFetch('{"status":"success"}');

    expect(await postToKit(EMAIL_ADDRESS)).toEqual({ kind: "subscribed" });
  });

  it("returns the verification url on a quarantined signup", async () => {
    const url = "https://app.kit.com/forms/guard";
    stubFetch(JSON.stringify({ status: "quarantined", url }));

    expect(await postToKit(EMAIL_ADDRESS)).toEqual({
      kind: "quarantined",
      verificationUrl: url,
    });
  });

  it("rejects a non-OK response whatever its body says", async () => {
    stubFetch('{"status":"success"}', 500);

    expect(await postToKit(EMAIL_ADDRESS)).toEqual({ kind: "rejected" });
  });

  it("throws when the request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));

    await expect(postToKit(EMAIL_ADDRESS)).rejects.toThrow("offline");
  });
});
