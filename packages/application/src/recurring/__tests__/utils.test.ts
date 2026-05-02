import { describe, it, expect } from "vitest";
import {
  calculatePeriodEnd,
  calculateSplits,
  formatPeriod,
  filterParticipatingMembers,
} from "../utils";

describe("calculatePeriodEnd", () => {
  const start = new Date(2026, 0, 15); // Jan 15 2026

  it("adds 7 days for weekly", () => {
    const end = calculatePeriodEnd(start, "weekly");
    expect(end.getDate()).toBe(22);
    expect(end.getMonth()).toBe(0);
  });

  it("adds 14 days for biweekly", () => {
    const end = calculatePeriodEnd(start, "biweekly");
    expect(end.getDate()).toBe(29);
  });

  it("adds 1 month for monthly", () => {
    const end = calculatePeriodEnd(start, "monthly");
    expect(end.getMonth()).toBe(1);
    expect(end.getDate()).toBe(15);
  });

  it("adds 1 year for yearly", () => {
    const end = calculatePeriodEnd(start, "yearly");
    expect(end.getFullYear()).toBe(2027);
  });

  it("does not mutate the input date", () => {
    const original = new Date(start);
    calculatePeriodEnd(start, "monthly");
    expect(start.getTime()).toBe(original.getTime());
  });
});

describe("calculateSplits — even mode", () => {
  it("splits evenly when divisible", () => {
    const splits = calculateSplits(3000, "even", null, ["m1", "m2", "m3"]);
    expect(splits).toEqual([
      { memberId: "m1", amount: 1000 },
      { memberId: "m2", amount: 1000 },
      { memberId: "m3", amount: 1000 },
    ]);
  });

  it("distributes remainder to first members", () => {
    const splits = calculateSplits(1000, "even", null, ["m1", "m2", "m3"]);
    const amounts = splits.map((s) => s.amount);
    expect(amounts.reduce((a, b) => a + b)).toBe(1000);
    // first member gets the extra centimo(s)
    expect(amounts[0]).toBe(334);
    expect(amounts[1]).toBe(333);
    expect(amounts[2]).toBe(333);
  });
});

describe("calculateSplits — custom mode", () => {
  it("uses custom amounts from JSON when splitMode is custom", () => {
    const customJson = JSON.stringify({ m1: 600, m2: 400 });
    const splits = calculateSplits(1000, "custom", customJson, ["m1", "m2"]);
    expect(splits).toEqual([
      { memberId: "m1", amount: 600 },
      { memberId: "m2", amount: 400 },
    ]);
  });

  it("falls back to even split if customSplitsJson is null", () => {
    const splits = calculateSplits(1000, "custom", null, ["m1", "m2"]);
    expect(splits.map((s) => s.amount).reduce((a, b) => a + b)).toBe(1000);
  });

  it("falls back to even split if JSON is malformed", () => {
    const splits = calculateSplits(1000, "custom", "not-json{{{", ["m1", "m2"]);
    expect(splits.map((s) => s.amount).reduce((a, b) => a + b)).toBe(1000);
  });
});

describe("formatPeriod", () => {
  it("formats a date range in es-PE locale", () => {
    const start = new Date(2026, 0, 1);
    const end = new Date(2026, 0, 31);
    const result = formatPeriod(start, end);
    expect(result).toContain("ene");
    expect(result).toContain("1");
    expect(result).toContain("31");
    expect(result).toContain(" - ");
  });
});

describe("filterParticipatingMembers", () => {
  const activeMembers = [{ memberId: "m1" }, { memberId: "m2" }, { memberId: "m3" }];

  it("returns all active member IDs when memberIds config is null", () => {
    const ids = filterParticipatingMembers({ memberIds: null }, activeMembers);
    expect(ids).toEqual(["m1", "m2", "m3"]);
  });

  it("filters to intersection of config IDs and active members", () => {
    const configMemberIds = JSON.stringify(["m1", "m4"]); // m4 is not active
    const ids = filterParticipatingMembers({ memberIds: configMemberIds }, activeMembers);
    expect(ids).toEqual(["m1"]);
  });

  it("falls back to all active members if JSON is malformed", () => {
    const ids = filterParticipatingMembers({ memberIds: "not-json" }, activeMembers);
    expect(ids).toEqual(["m1", "m2", "m3"]);
  });
});
