import { describe, expect, it } from "vitest";
import {
  dateRange,
  dueLabel,
  formatDay,
  isoDay,
  monthKey,
  monthLabel,
  monthName,
  monthNameFor,
  nextMonthKey,
  previousMonthKey,
  relativeDay,
  timeAgo,
} from "./dates";

const now = new Date(2026, 11, 30, 15, 0);
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();

describe("formatDay", () => {
  it("writes the day and the short Spanish month", () => {
    expect(formatDay(local(2026, 12, 30), "es")).toBe("30 dic.");
    expect(formatDay(local(2026, 9, 1), "es")).toBe("1 set.");
  });

  it("writes the short English month", () => {
    expect(formatDay(local(2026, 12, 30), "en")).toBe("30 Dec");
    expect(formatDay(local(2026, 9, 1), "en")).toBe("1 Sep");
  });

  it("keeps a date-only value on its calendar day in any time zone", () => {
    expect(formatDay("2026-12-28T00:00:00.000Z", "es")).toBe("28 dic.");
    expect(formatDay("2026-12-28T00:00:00.000Z", "en")).toBe("28 Dec");
  });
});

describe("relativeDay", () => {
  it("names today and yesterday, then falls back to the date", () => {
    expect(relativeDay(local(2026, 12, 30, 1), "es", now)).toBe("Hoy");
    expect(relativeDay(local(2026, 12, 29, 23), "es", now)).toBe("Ayer");
    expect(relativeDay(local(2026, 12, 27), "es", now)).toBe("27 dic.");
  });

  it("speaks English when asked", () => {
    expect(relativeDay(local(2026, 12, 30, 1), "en", now)).toBe("Today");
    expect(relativeDay(local(2026, 12, 29, 23), "en", now)).toBe("Yesterday");
    expect(relativeDay(local(2026, 12, 27), "en", now)).toBe("27 Dec");
  });
});

describe("timeAgo", () => {
  it("uses the shortest unit that fits", () => {
    const ago = (ms: number) => timeAgo(new Date(now.getTime() - ms).toISOString(), "es", now);
    const min = 60_000;
    expect(ago(20_000)).toBe("Ahora");
    expect(ago(5 * min)).toBe("5 min");
    expect(ago(2 * 60 * min)).toBe("2 h");
    expect(ago(30 * 60 * min)).toBe("Ayer");
    expect(ago(4 * 24 * 60 * min)).toBe("4 d");
    expect(ago(10 * 24 * 60 * min)).toBe("20 dic.");
  });

  it("says now and yesterday in English", () => {
    const ago = (ms: number) => timeAgo(new Date(now.getTime() - ms).toISOString(), "en", now);
    const min = 60_000;
    expect(ago(20_000)).toBe("Now");
    expect(ago(30 * 60 * min)).toBe("Yesterday");
    expect(ago(10 * 24 * 60 * min)).toBe("20 Dec");
  });
});

describe("dueLabel", () => {
  it("says when a bill is due, or how late it is", () => {
    const due = (d: number) => dueLabel(`2026-12-${d}T00:00:00.000Z`, "es", now);
    expect(due(27)).toBe("Venció hace 3 días");
    expect(due(29)).toBe("Venció ayer");
    expect(due(30)).toBe("Vence hoy");
    expect(due(31)).toBe("Vence mañana");
    expect(dueLabel("2027-01-01T00:00:00.000Z", "es", now)).toBe("Vence en 2 días");
  });

  it("says it in English too", () => {
    const due = (d: number) => dueLabel(`2026-12-${d}T00:00:00.000Z`, "en", now);
    expect(due(27)).toBe("Overdue by 3 days");
    expect(due(29)).toBe("Due yesterday");
    expect(due(30)).toBe("Due today");
    expect(due(31)).toBe("Due tomorrow");
    expect(dueLabel("2027-01-01T00:00:00.000Z", "en", now)).toBe("Due in 2 days");
  });
});

describe("dateRange", () => {
  it("joins the first and last day, naming each month once", () => {
    expect(dateRange([local(2026, 12, 30), local(2026, 12, 26), local(2026, 12, 28)], "es")).toBe(
      "26 al 30 de diciembre",
    );
    expect(dateRange([local(2026, 11, 30), local(2026, 12, 2)], "es")).toBe(
      "30 de noviembre al 2 de diciembre",
    );
    expect(dateRange([local(2026, 12, 26)], "es")).toBe("26 de diciembre");
    expect(dateRange([], "es")).toBe("");
  });

  it("writes the English range", () => {
    expect(dateRange([local(2026, 12, 30), local(2026, 12, 26)], "en")).toBe("26–30 December");
    expect(dateRange([local(2026, 11, 30), local(2026, 12, 2)], "en")).toBe(
      "30 November to 2 December",
    );
    expect(dateRange([local(2026, 12, 26)], "en")).toBe("26 December");
  });
});

describe("months and days", () => {
  it("builds the API keys from the device calendar", () => {
    expect(monthKey(now)).toBe("2026-12");
    expect(monthName("es", now)).toBe("diciembre");
    expect(monthName("en", now)).toBe("December");
    expect(isoDay(new Date(2026, 11, 30, 23, 30))).toBe("2026-12-30T00:00:00.000Z");
  });

  it("steps back to the previous month key across the year", () => {
    expect(previousMonthKey("2026-12")).toBe("2026-11");
    expect(previousMonthKey("2026-01")).toBe("2025-12");
  });

  it("steps forward to the next month key across the year", () => {
    expect(nextMonthKey("2026-01")).toBe("2026-02");
    expect(nextMonthKey("2026-12")).toBe("2027-01");
  });

  it("writes the short month label with the year", () => {
    expect(monthLabel("2026-12", "es")).toBe("Dic. 2026");
    expect(monthLabel("2026-01", "es")).toBe("Ene. 2026");
    expect(monthLabel("2026-09", "es")).toBe("Set. 2026");
    expect(monthLabel("2026-12", "en")).toBe("Dec 2026");
  });

  it("names a month from its key", () => {
    expect(monthNameFor("2026-12", "es")).toBe("diciembre");
    expect(monthNameFor("2026-01", "es")).toBe("enero");
    expect(monthNameFor("2026-01", "en")).toBe("January");
  });
});
