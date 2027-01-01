import { describe, expect, it } from "vitest";
import { isMonthCurrentInAnyTimezone, utcMonthKey } from "../month";

describe("utcMonthKey", () => {
  it("formats year and month in UTC", () => {
    expect(utcMonthKey(new Date("2026-03-04T23:30:00.000Z"))).toBe("2026-03");
    expect(utcMonthKey(new Date("2026-01-01T00:00:00.000Z"))).toBe("2026-01");
  });
});

describe("isMonthCurrentInAnyTimezone", () => {
  it("accepts the UTC month in the middle of the month", () => {
    const now = new Date("2026-03-15T12:00:00.000Z");
    expect(isMonthCurrentInAnyTimezone("2026-03", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2026-02", now)).toBe(false);
    expect(isMonthCurrentInAnyTimezone("2026-04", now)).toBe(false);
  });

  it("accepts the previous month at the UTC boundary because Peru is still in it", () => {
    // 2026-04-01T01:00Z is 2026-03-31 20:00 in Peru (UTC-5)
    const now = new Date("2026-04-01T01:00:00.000Z");
    expect(isMonthCurrentInAnyTimezone("2026-03", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2026-04", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2026-02", now)).toBe(false);
    expect(isMonthCurrentInAnyTimezone("2026-05", now)).toBe(false);
  });

  it("accepts the next month when UTC+14 has crossed the boundary", () => {
    // 2026-03-31T11:00Z is 2026-04-01 01:00 at UTC+14
    const now = new Date("2026-03-31T11:00:00.000Z");
    expect(isMonthCurrentInAnyTimezone("2026-03", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2026-04", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2026-02", now)).toBe(false);
    expect(isMonthCurrentInAnyTimezone("2026-05", now)).toBe(false);
  });

  it("rejects a month that is current nowhere in the UTC-12..UTC+14 range", () => {
    const now = new Date("2026-12-31T22:00:00.000Z");
    expect(isMonthCurrentInAnyTimezone("2026-12", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2027-01", now)).toBe(true);
    expect(isMonthCurrentInAnyTimezone("2026-11", now)).toBe(false);
    expect(isMonthCurrentInAnyTimezone("2027-02", now)).toBe(false);
  });
});
