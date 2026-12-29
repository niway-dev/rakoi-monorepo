import { describe, expect, it } from "vitest";

import { safeRedirect } from "../safe-redirect";

describe("safeRedirect", () => {
  it.each(["/groups", "/groups/1?tab=a#b", "/s/some-slug", "/join/ABC12345", "/authors"])(
    "keeps the path on this site %j",
    (target) => {
      expect(safeRedirect(target)).toBe(target);
    },
  );

  it.each([
    ["an absolute URL", "https://evil.example"],
    ["a protocol-relative URL", "//evil.example"],
    ["a backslash after the slash", "/\\evil.example"],
    ["a backslash further on", "/groups\\..\\evil.example"],
    ["a script URL", "javascript:alert(1)"],
    ["a relative path", "groups"],
    ["a tab", "/\t/evil.example"],
    ["a newline", "/\n/evil.example"],
    ["a NUL", "/groups\u0000"],
    ["a DEL", "/groups\u007f"],
    ["dot segments that leave a protocol-relative path", "/.//evil.example"],
    ["the login page", "/auth/login"],
    ["the signup page with a query", "/auth/signup?redirect=%2Fgroups"],
    ["the auth root", "/auth"],
    ["an auth page in another case", "/AUTH/login"],
    ["an auth page behind dot segments", "/groups/../auth/login"],
    ["an auth page with an encoded letter", "/%61uth/login"],
    ["an empty string", ""],
    ["a protocol-relative URL with an unparsable host", "//["],
    ["a protocol-relative URL with only a port", "//:80"],
  ])("falls back to /groups for %s", (_name, target) => {
    expect(safeRedirect(target)).toBe("/groups");
  });

  it("falls back to /groups when there is no target", () => {
    expect(safeRedirect(undefined)).toBe("/groups");
  });
});
