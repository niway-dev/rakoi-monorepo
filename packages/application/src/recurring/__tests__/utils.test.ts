import { describe, it, expect, onTestFinished, vi } from "vitest";
import { calculateSplits, formatPeriod, filterParticipatingMembers } from "../utils";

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
    const start = new Date(Date.UTC(2026, 0, 1));
    const end = new Date(Date.UTC(2026, 0, 31));
    const result = formatPeriod(start, end);
    expect(result).toContain("ene");
    expect(result).toContain("1");
    expect(result).toContain("31");
    expect(result).toContain(" - ");
  });

  it("names the UTC days, whatever the zone of the machine", () => {
    vi.stubEnv("TZ", "America/Lima");
    onTestFinished(() => void vi.unstubAllEnvs());
    const result = formatPeriod(new Date("2027-02-01T00:00:00Z"), new Date("2027-03-01T00:00:00Z"));
    expect(result).toMatch(/^1 feb.* - 1 mar/);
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

  it.each(["not-json", "{}", "null"])(
    "takes nobody when the list is unreadable (%s)",
    (memberIds) => {
      expect(filterParticipatingMembers({ memberIds }, activeMembers)).toEqual([]);
    },
  );
});
