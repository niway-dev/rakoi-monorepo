import { describe, expect, it } from "vitest";

import { buildInviteMessage, extractInviteCode } from "./invite-code";

describe("extractInviteCode", () => {
  it("accepts a bare code and normalizes it to uppercase", () => {
    expect(extractInviteCode("  abcd2345 ")).toBe("ABCD2345");
  });

  it("extracts the code from a web invite link", () => {
    expect(extractInviteCode("https://rakoi.app/join/ABCD2345")).toBe("ABCD2345");
  });

  it("extracts the code from an app deep link with a trailing slash/query", () => {
    expect(extractInviteCode("mobile://join/abcd2345/?ref=wa")).toBe("ABCD2345");
  });

  it("rejects input that is not an 8-char invite code", () => {
    expect(extractInviteCode("")).toBeNull();
    expect(extractInviteCode("ABC")).toBeNull();
    expect(extractInviteCode("ABCD23456")).toBeNull();
    // 0, 1, I and O are excluded from the invite alphabet
    expect(extractInviteCode("ABCD0123")).toBeNull();
    expect(extractInviteCode("https://rakoi.app/groups/ABCD2345")).toBeNull();
  });
});

describe("buildInviteMessage", () => {
  it("includes the group name, the code and the deep link", () => {
    const msg = buildInviteMessage("Viaje a Cusco", "ABCD2345");
    expect(msg).toContain("Viaje a Cusco");
    expect(msg).toContain("ABCD2345");
    expect(msg).toContain("mobile://join/ABCD2345");
  });
});
