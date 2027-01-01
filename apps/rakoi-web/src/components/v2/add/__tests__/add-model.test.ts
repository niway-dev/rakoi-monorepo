import { describe, expect, it } from "vitest";
import { effectiveRepeat, repeatBlock, repeatOptions } from "../add-model";

const group = { type: "expense", toWallet: false, isAdmin: true, severalPayers: false } as const;

describe("repeat choices", () => {
  it("offers monthly in My wallet, and weekly too in a group", () => {
    expect(repeatOptions(true)).toEqual(["none", "monthly"]);
    expect(repeatOptions(false)).toEqual(["none", "weekly", "monthly"]);
  });

  it("lets a wallet expense and a group admin's expense repeat", () => {
    expect(repeatBlock({ ...group, toWallet: true, isAdmin: false })).toBeNull();
    expect(repeatBlock(group)).toBeNull();
  });

  it("says why an expense cannot repeat", () => {
    expect(repeatBlock({ ...group, type: "income", toWallet: true })).toBe("income");
    expect(repeatBlock({ ...group, isAdmin: false })).toBe("notAdmin");
    expect(repeatBlock({ ...group, severalPayers: true })).toBe("severalPayers");
  });

  it("does not block while the group is still loading", () => {
    expect(repeatBlock({ ...group, isAdmin: undefined })).toBeNull();
  });

  it("repeats only what is offered and allowed", () => {
    expect(effectiveRepeat("weekly", ["none", "weekly", "monthly"], null)).toBe("weekly");
    expect(effectiveRepeat("weekly", ["none", "monthly"], null)).toBe("none");
    expect(effectiveRepeat("monthly", ["none", "monthly"], "income")).toBe("none");
  });
});
