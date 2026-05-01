import { describe, it, expect } from "vitest";
import { segmentGroups, applyGroupsFilter } from "../groups-segments";

const g = (id: string, balance: number, name = id) => ({ id, name, userBalance: balance });

describe("segmentGroups", () => {
  it("buckets groups by balance sign", () => {
    const result = segmentGroups([g("a", -100), g("b", 200), g("c", 0), g("d", -50)]);
    expect(result.actionNeeded.map((x) => x.id)).toEqual(["a", "d"]);
    expect(result.theyOweYou.map((x) => x.id)).toEqual(["b"]);
    expect(result.settled.map((x) => x.id)).toEqual(["c"]);
  });

  it("returns empty arrays for empty input", () => {
    expect(segmentGroups([])).toEqual({ actionNeeded: [], theyOweYou: [], settled: [] });
  });
});

describe("applyGroupsFilter", () => {
  const groups = [g("a", -100), g("b", 200), g("c", 0)];

  it("returns all groups when filter is 'all'", () => {
    expect(applyGroupsFilter(groups, "all", "")).toEqual(groups);
  });

  it("returns only debit groups when filter is 'owe'", () => {
    expect(applyGroupsFilter(groups, "owe", "").map((x) => x.id)).toEqual(["a"]);
  });

  it("returns only credit groups when filter is 'owed'", () => {
    expect(applyGroupsFilter(groups, "owed", "").map((x) => x.id)).toEqual(["b"]);
  });

  it("filters by name substring (case-insensitive)", () => {
    const named = [g("a", 0, "Salida a Playa"), g("b", 0, "Viaje Cusco"), g("c", 0, "Almuerzo")];
    expect(applyGroupsFilter(named, "all", "playa").map((x) => x.id)).toEqual(["a"]);
    expect(applyGroupsFilter(named, "all", "CUSCO").map((x) => x.id)).toEqual(["b"]);
  });

  it("combines filter and search", () => {
    const named = [g("a", -100, "Trip A"), g("b", -200, "Trip B"), g("c", 100, "Trip A2")];
    const result = applyGroupsFilter(named, "owe", "trip a");
    expect(result.map((x) => x.id)).toEqual(["a"]);
  });
});
