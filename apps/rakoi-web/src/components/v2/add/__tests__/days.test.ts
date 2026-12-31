import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayBefore, dayOfMonth, formatDay, today } from "../days";

const zone = process.env.TZ;

beforeEach(() => {
  process.env.TZ = "America/Lima";
  // 9 pm on New Year's Eve in Lima, already next year in UTC.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-01T02:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
  process.env.TZ = zone;
});

describe("days", () => {
  it("takes today from the person's clock, not from UTC", () => {
    expect(new Date().toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(today()).toBe("2026-12-31");
  });

  it("finds the day before across a month and a year", () => {
    expect(dayBefore("2026-12-31")).toBe("2026-12-30");
    expect(dayBefore("2027-01-01")).toBe("2026-12-31");
    expect(dayBefore("2028-03-01")).toBe("2028-02-29");
  });

  it("reads the day of the month", () => {
    expect(dayOfMonth("2026-12-05")).toBe(5);
    expect(dayOfMonth("2026-12-31")).toBe(31);
  });

  it("writes the day that was picked, whatever the zone, with the year when it is another", () => {
    expect(formatDay("2026-12-05", "en")).toBe("Dec 5");
    expect(formatDay("2025-12-05", "en")).toBe("Dec 5, 2025");
    expect(formatDay("2026-12-05", "es")).toMatch(/^5 dic/);
  });
});
