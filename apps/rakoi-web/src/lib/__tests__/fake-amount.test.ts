import { describe, it, expect } from "vitest";
import { fakeAmount } from "../fake-amount";

describe("fakeAmount", () => {
  it("returns the same value for the same inputs (deterministic)", () => {
    expect(fakeAmount("member-abc", 0)).toBe(fakeAmount("member-abc", 0));
    expect(fakeAmount("member-xyz", 3)).toBe(fakeAmount("member-xyz", 3));
  });

  it("returns different values for different member IDs", () => {
    expect(fakeAmount("member-aaa", 0)).not.toBe(fakeAmount("member-bbb", 0));
  });

  it("returns different values for different row indices", () => {
    expect(fakeAmount("member-abc", 0)).not.toBe(fakeAmount("member-abc", 1));
  });

  it("returns a value in the range 500–9500 (centimos)", () => {
    const ids = ["abc", "def", "ghi", "jkl", "mno"];
    for (const id of ids) {
      for (let row = 0; row < 5; row++) {
        const val = fakeAmount(id, row);
        expect(val).toBeGreaterThanOrEqual(500);
        expect(val).toBeLessThanOrEqual(9500);
      }
    }
  });

  it("returns an integer", () => {
    expect(Number.isInteger(fakeAmount("member-abc", 2))).toBe(true);
  });
});
