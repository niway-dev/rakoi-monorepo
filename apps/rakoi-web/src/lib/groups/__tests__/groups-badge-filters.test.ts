import { describe, it, expect } from "vitest";
import {
  computeDynamicBadges,
  applyBadgeFilter,
  sortWithPinnedFirst,
  type BadgeFilterable,
} from "../groups-badge-filters";

type TestGroup = BadgeFilterable & { name: string };

const makeGroup = (overrides: Partial<TestGroup> & { id: string }): TestGroup => ({
  id: overrides.id,
  name: overrides.name ?? overrides.id,
  category: overrides.category ?? "other",
  userBalance: overrides.userBalance ?? 0,
  pinnedAt: overrides.pinnedAt ?? null,
});

describe("computeDynamicBadges", () => {
  it("returns one badge per unique category present in groups", () => {
    const groups = [
      makeGroup({ id: "1", category: "travel" }),
      makeGroup({ id: "2", category: "home" }),
      makeGroup({ id: "3", category: "travel" }),
    ];
    const badges = computeDynamicBadges(groups);
    expect(badges).toHaveLength(2);
    expect(badges.map((b) => b.value)).toEqual(expect.arrayContaining(["travel", "home"]));
  });

  it("returns empty when all groups are category other", () => {
    const groups = [makeGroup({ id: "1", category: "other" })];
    const badges = computeDynamicBadges(groups);
    expect(badges).toHaveLength(0);
  });
});

describe("applyBadgeFilter", () => {
  it("returns all groups when filter is all", () => {
    const groups = [
      makeGroup({ id: "1", userBalance: -100 }),
      makeGroup({ id: "2", userBalance: 0 }),
    ];
    expect(applyBadgeFilter(groups, "all", "")).toHaveLength(2);
  });

  it("filters to pinned only", () => {
    const groups = [
      makeGroup({ id: "1", pinnedAt: new Date().toISOString() }),
      makeGroup({ id: "2" }),
    ];
    expect(applyBadgeFilter(groups, "pinned", "")).toHaveLength(1);
    expect(applyBadgeFilter(groups, "pinned", "")[0]!.id).toBe("1");
  });

  it("filters to negative balance (you owe)", () => {
    const groups = [
      makeGroup({ id: "1", userBalance: -100 }),
      makeGroup({ id: "2", userBalance: 50 }),
    ];
    expect(applyBadgeFilter(groups, "owe", "")).toHaveLength(1);
    expect(applyBadgeFilter(groups, "owe", "")[0]!.id).toBe("1");
  });

  it("filters to positive balance (owed to you)", () => {
    const groups = [
      makeGroup({ id: "1", userBalance: -100 }),
      makeGroup({ id: "2", userBalance: 50 }),
    ];
    expect(applyBadgeFilter(groups, "owed", "")).toHaveLength(1);
    expect(applyBadgeFilter(groups, "owed", "")[0]!.id).toBe("2");
  });

  it("filters by category value", () => {
    const groups = [
      makeGroup({ id: "1", category: "travel" }),
      makeGroup({ id: "2", category: "home" }),
    ];
    expect(applyBadgeFilter(groups, "travel", "")).toHaveLength(1);
    expect(applyBadgeFilter(groups, "travel", "")[0]!.id).toBe("1");
  });

  it("applies case-insensitive search on top of category filter", () => {
    const groups = [
      makeGroup({ id: "1", name: "Cusco Trip", category: "travel" }),
      makeGroup({ id: "2", name: "Beach House", category: "travel" }),
    ];
    expect(applyBadgeFilter(groups, "travel", "cusco")).toHaveLength(1);
  });
});

describe("sortWithPinnedFirst", () => {
  it("pinned groups come before unpinned", () => {
    const groups = [
      makeGroup({ id: "1" }),
      makeGroup({ id: "2", pinnedAt: new Date().toISOString() }),
      makeGroup({ id: "3" }),
    ];
    const sorted = sortWithPinnedFirst(groups);
    expect(sorted[0]!.id).toBe("2");
  });

  it("does not change relative order of non-pinned groups", () => {
    const groups = [makeGroup({ id: "1" }), makeGroup({ id: "2" }), makeGroup({ id: "3" })];
    const sorted = sortWithPinnedFirst(groups);
    expect(sorted.map((g) => g.id)).toEqual(["1", "2", "3"]);
  });
});
