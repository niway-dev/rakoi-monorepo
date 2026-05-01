import { describe, it, expect } from "vitest";
import { computeGroupsSummary } from "../groups-summary";

const stub = (id: string, balance: number) => ({ id, userBalance: balance });

describe("computeGroupsSummary", () => {
  it("returns zeros for empty input", () => {
    expect(computeGroupsSummary([])).toEqual({
      youOwe: 0,
      owedToYou: 0,
      oweGroups: 0,
      owedGroups: 0,
      settledGroups: 0,
      totalGroups: 0,
    });
  });

  it("sums positives into owedToYou and negatives into youOwe", () => {
    const result = computeGroupsSummary([
      stub("a", 1000),
      stub("b", -500),
      stub("c", 250),
      stub("d", -750),
      stub("e", 0),
    ]);
    expect(result.owedToYou).toBe(1250);
    expect(result.youOwe).toBe(1250);
    expect(result.owedGroups).toBe(2);
    expect(result.oweGroups).toBe(2);
    expect(result.settledGroups).toBe(1);
    expect(result.totalGroups).toBe(5);
  });

  it("treats zero balance as settled, not owed/owe", () => {
    const result = computeGroupsSummary([stub("a", 0), stub("b", 0)]);
    expect(result.settledGroups).toBe(2);
    expect(result.owedToYou).toBe(0);
    expect(result.youOwe).toBe(0);
  });
});
