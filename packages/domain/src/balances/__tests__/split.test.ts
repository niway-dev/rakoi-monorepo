import { describe, expect, it } from "vitest";
import { isExactSplit, splitEven } from "../split";

describe("splitEven", () => {
  it("matches the documented examples", () => {
    expect(splitEven(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEven(100, 7)).toEqual([15, 15, 14, 14, 14, 14, 14]);
    expect(splitEven(900, 3)).toEqual([300, 300, 300]);
  });

  it("property: parts always sum to the total", () => {
    for (const [total, n] of [
      [1000, 3],
      [100, 7],
      [1, 4],
      [99999, 11],
      [0, 5],
    ] as const) {
      const parts = splitEven(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("property: max part − min part <= 1", () => {
    for (const [total, n] of [
      [1000, 3],
      [100, 7],
      [12345, 6],
    ] as const) {
      const parts = splitEven(total, n);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
  });

  it("is deterministic (same input → same output)", () => {
    expect(splitEven(1001, 3)).toEqual(splitEven(1001, 3));
    expect(splitEven(1001, 3)).toEqual([334, 334, 333]);
  });

  it("handles edge counts and rejects non-integers", () => {
    expect(splitEven(500, 0)).toEqual([]);
    expect(splitEven(500, 1)).toEqual([500]);
    expect(() => splitEven(12.5, 2)).toThrow(RangeError);
  });
});

describe("isExactSplit", () => {
  it("accepts parts that sum to the total, rejects otherwise", () => {
    expect(isExactSplit(1000, [600, 400])).toBe(true);
    expect(isExactSplit(1000, [600, 399])).toBe(false);
    expect(isExactSplit(1000, [600, 401])).toBe(false);
  });
});
