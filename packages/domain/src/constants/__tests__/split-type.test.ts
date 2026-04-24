import { describe, it, expect } from "vitest";
import {
  SPLIT_TYPES,
  SPLIT_TYPE_VALUES,
  isValidSplitType,
  splitEvenly,
  splitWithExtras,
  validateSplitAmounts,
  validateExtras,
} from "../split-type";

describe("SPLIT_TYPES constants", () => {
  it("exposes even, amounts, extras", () => {
    expect(SPLIT_TYPES).toEqual({ EVEN: "even", AMOUNTS: "amounts", EXTRAS: "extras" });
    expect(SPLIT_TYPE_VALUES).toEqual(["even", "amounts", "extras"]);
  });

  it("isValidSplitType accepts documented values", () => {
    expect(isValidSplitType("even")).toBe(true);
    expect(isValidSplitType("amounts")).toBe(true);
    expect(isValidSplitType("extras")).toBe(true);
    expect(isValidSplitType("unknown")).toBe(false);
  });
});

describe("splitEvenly", () => {
  it("returns empty array when no members", () => {
    expect(splitEvenly(1000, [])).toEqual([]);
  });

  it("splits evenly when total divides evenly", () => {
    expect(splitEvenly(900, ["a", "b", "c"])).toEqual([
      { memberId: "a", amount: 300 },
      { memberId: "b", amount: 300 },
      { memberId: "c", amount: 300 },
    ]);
  });

  it("distributes remainder cents to the first N members", () => {
    const result = splitEvenly(1000, ["a", "b", "c"]);
    expect(result).toEqual([
      { memberId: "a", amount: 334 },
      { memberId: "b", amount: 333 },
      { memberId: "c", amount: 333 },
    ]);
    expect(result.reduce((s, r) => s + r.amount, 0)).toBe(1000);
  });
});

describe("splitWithExtras", () => {
  it("adds extras on top of evenly-split shared pool", () => {
    const extras = new Map([["a", 100]]);
    const result = splitWithExtras(900, ["a", "b", "c"], extras);
    expect(result[0]).toMatchObject({ memberId: "a", extraAmount: 100 });
    expect(result[0]!.amount).toBe(367);
    expect(result.reduce((s, r) => s + r.amount, 0)).toBe(900);
  });

  it("returns empty array when no members", () => {
    expect(splitWithExtras(500, [], new Map())).toEqual([]);
  });
});

describe("validateSplitAmounts", () => {
  it("accepts exact sums", () => {
    expect(validateSplitAmounts(1000, [500, 500])).toEqual({ valid: true, difference: 0 });
  });

  it("tolerates ±1 centavo", () => {
    expect(validateSplitAmounts(1000, [500, 499])).toEqual({ valid: true, difference: -1 });
    expect(validateSplitAmounts(1000, [500, 501])).toEqual({ valid: true, difference: 1 });
  });

  it("rejects splits off by more than 1 centavo", () => {
    expect(validateSplitAmounts(1000, [400, 500])).toEqual({ valid: false, difference: -100 });
  });
});

describe("validateExtras", () => {
  it("accepts when shared pool is positive", () => {
    expect(validateExtras(1000, 200)).toEqual({ valid: true, sharedPool: 800 });
  });

  it("rejects when extras equal or exceed total", () => {
    expect(validateExtras(1000, 1000)).toEqual({ valid: false, sharedPool: 0 });
    expect(validateExtras(1000, 1200)).toEqual({ valid: false, sharedPool: -200 });
  });
});
