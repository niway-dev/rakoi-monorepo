import { describe, expect, it } from "vitest";
import { buildEvenSplits, splitEven } from "./split";

describe("splitEven", () => {
  it("divides cleanly when it can", () => {
    expect(splitEven(900, 3)).toEqual([300, 300, 300]);
  });

  it("spreads the remainder one céntimo at a time, first members first", () => {
    expect(splitEven(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEven(1001, 3)).toEqual([334, 334, 333]);
  });

  it("always sums back to the exact total (no lost céntimos)", () => {
    for (const [total, n] of [
      [1000, 3],
      [9999, 7],
      [1, 4],
      [12345, 6],
    ] as const) {
      const parts = splitEven(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("handles edge counts", () => {
    expect(splitEven(500, 0)).toEqual([]);
    expect(splitEven(500, 1)).toEqual([500]);
  });
});

describe("buildEvenSplits", () => {
  it("maps each member to their share", () => {
    expect(buildEvenSplits(1000, ["a", "b", "c"])).toEqual([
      { memberId: "a", amount: 334 },
      { memberId: "b", amount: 333 },
      { memberId: "c", amount: 333 },
    ]);
  });
});
