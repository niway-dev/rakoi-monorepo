import { describe, it, expect } from "vitest";
import { generateInviteCode } from "../invite-code";

describe("generateInviteCode", () => {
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
