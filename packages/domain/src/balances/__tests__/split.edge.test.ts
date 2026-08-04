import { describe, expect, it } from "vitest";
import { isExactSplit, splitEven } from "../split";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("splitEven — exhaustive edges", () => {
  it("total 0 gives all zeros", () => {
    expect(splitEven(0, 4)).toEqual([0, 0, 0, 0]);
  });

  it("total < n distributes single units to the first participants", () => {
    expect(splitEven(2, 3)).toEqual([1, 1, 0]);
    expect(splitEven(1, 100)[0]).toBe(1);
    expect(sum(splitEven(1, 100))).toBe(1);
  });

  it("n equal to total gives all ones", () => {
    expect(splitEven(100, 100).every((x) => x === 1)).toBe(true);
  });

  it("preserves the sum for negative totals (refund-style), still balanced", () => {
    const parts = splitEven(-1000, 3);
    expect(sum(parts)).toBe(-1000);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
  });

  it("property sweep: sum preserved & spread <= 1 across many inputs", () => {
    for (let total = 0; total <= 50; total++) {
      for (let n = 1; n <= 9; n++) {
        const parts = splitEven(total, n);
        expect(parts).toHaveLength(n);
        expect(sum(parts)).toBe(total);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("handles large safe totals", () => {
    const parts = splitEven(1_000_000_001, 7);
    expect(sum(parts)).toBe(1_000_000_001);
  });

  it("negative or zero participant count yields empty", () => {
    expect(splitEven(100, 0)).toEqual([]);
    expect(splitEven(100, -3)).toEqual([]);
  });
});

describe("isExactSplit — edges", () => {
  it("empty parts equal total 0 only", () => {
    expect(isExactSplit(0, [])).toBe(true);
    expect(isExactSplit(1, [])).toBe(false);
  });
  it("works with negative components", () => {
    expect(isExactSplit(0, [100, -100])).toBe(true);
  });
});
