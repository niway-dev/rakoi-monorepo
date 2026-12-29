import { describe, it, expect, afterEach, vi } from "vitest";
import { generateInviteCode, INVITE_CODE_CHARS } from "../invite-code";

describe("generateInviteCode", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not depend on Math.random", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);

    expect(generateInviteCode()).not.toBe(generateInviteCode());
  });

  it("has an alphabet length that divides 256, so a random byte maps without bias", () => {
    expect(256 % INVITE_CODE_CHARS.length).toBe(0);
  });

  it("returns a string of length 8", () => {
    const code = generateInviteCode();
    expect(code).toHaveLength(8);
  });

  it("only uses the documented alphabet (ABCDEFGHJKLMNPQRSTUVWXYZ23456789)", () => {
    const alphabet = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
    for (let i = 0; i < 100; i++) {
      expect(generateInviteCode()).toMatch(alphabet);
    }
  });

  it("produces unique codes with overwhelming probability", () => {
    const set = new Set<string>();
    for (let i = 0; i < 1000; i++) set.add(generateInviteCode());
    expect(set.size).toBe(1000);
  });
});
