import { describe, expect, it } from "vitest";
import {
  createTokenKey,
  decryptToken,
  encryptToken,
} from "../../../../scripts/social/xTokens.mjs";

describe("token encryption", () => {
  const key = createTokenKey();

  it("round-trips without exposing the token or repeating itself", () => {
    const first = encryptToken("refresh-token", key);
    const second = encryptToken("refresh-token", key);
    expect(decryptToken(first, key)).toBe("refresh-token");
    expect(first).not.toContain("refresh-token");
    expect(first).not.toContain(btoa("refresh-token"));
    expect(second).not.toBe(first);
  });

  it("rejects another key, altered contents and a shortened tag", () => {
    const contents = encryptToken("refresh-token", key);
    const parts = JSON.parse(contents);
    const altered = JSON.stringify({ ...parts, ciphertext: btoa("other") });
    const shortTag = Buffer.from(parts.tag, "base64").subarray(0, 4);
    const shortened = JSON.stringify({
      ...parts,
      tag: shortTag.toString("base64"),
    });
    expect(() => decryptToken(contents, createTokenKey())).toThrow(
      "does not open",
    );
    expect(() => decryptToken(altered, key)).toThrow("does not open");
    expect(() => decryptToken(shortened, key)).toThrow("does not open");
    expect(() => decryptToken("{}", key)).toThrow("does not open");
  });

  it("rejects a key of the wrong length without repeating it", () => {
    expect(() => encryptToken("refresh-token", "c2hvcnQ=")).toThrow(
      /^X_TOKEN_KEY is not a key printed by the X auth helper/,
    );
  });
});
