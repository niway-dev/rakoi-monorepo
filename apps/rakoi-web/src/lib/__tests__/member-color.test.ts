import { describe, it, expect } from "vitest";
import { getMemberColor, MEMBER_COLOR_PALETTE } from "../member-color";

describe("getMemberColor", () => {
  it("returns the same color for the same memberId", () => {
    const id = "0192ed40-1234-7000-aaaa-deadbeefcafe";
    expect(getMemberColor(id)).toEqual(getMemberColor(id));
  });

  it("returns a palette entry with a hex color", () => {
    const color = getMemberColor("any-id");
    expect(typeof color.hex).toBe("string");
    expect(color.hex).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("only ever returns members of the exported palette", () => {
    for (const id of ["a", "b", "c", "longer-id", "00000000-0000-0000-0000-000000000000"]) {
      expect(MEMBER_COLOR_PALETTE).toContain(getMemberColor(id));
    }
  });

  it("handles an empty string deterministically", () => {
    expect(getMemberColor("")).toEqual(getMemberColor(""));
  });
});
