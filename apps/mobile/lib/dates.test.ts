import { describe, expect, it } from "vitest";
import {
  dateRange,
  dueLabel,
  formatDay,
  isoDay,
  monthKey,
  monthName,
  relativeDay,
  timeAgo,
} from "./dates";

const now = new Date(2026, 11, 30, 15, 0);
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();

describe("formatDay", () => {
  it("writes the day and the short Spanish month", () => {
    expect(formatDay(local(2026, 12, 30))).toBe("30 dic.");
    expect(formatDay(local(2026, 9, 1))).toBe("1 set.");
  });

  it("keeps a date-only value on its calendar day in any time zone", () => {
    expect(formatDay("2026-12-28T00:00:00.000Z")).toBe("28 dic.");
  });
});

describe("relativeDay", () => {
  it("names today and yesterday, then falls back to the date", () => {
    expect(relativeDay(local(2026, 12, 30, 1), now)).toBe("Hoy");
    expect(relativeDay(local(2026, 12, 29, 23), now)).toBe("Ayer");
    expect(relativeDay(local(2026, 12, 27), now)).toBe("27 dic.");
  });
});

describe("timeAgo", () => {
  it("uses the shortest unit that fits", () => {
    const ago = (ms: number) => timeAgo(new Date(now.getTime() - ms).toISOString(), now);
    const min = 60_000;
    expect(ago(20_000)).toBe("Ahora");
    expect(ago(5 * min)).toBe("5 min");
    expect(ago(2 * 60 * min)).toBe("2 h");
    expect(ago(30 * 60 * min)).toBe("Ayer");
    expect(ago(4 * 24 * 60 * min)).toBe("4 d");
    expect(ago(10 * 24 * 60 * min)).toBe("20 dic.");
  });
});

describe("dueLabel", () => {
  it("says when a bill is due, or how late it is", () => {
    const due = (d: number) => dueLabel(`2026-12-${d}T00:00:00.000Z`, now);
    expect(due(27)).toBe("Venció hace 3 días");
    expect(due(29)).toBe("Venció ayer");
    expect(due(30)).toBe("Vence hoy");
    expect(due(31)).toBe("Vence mañana");
    expect(dueLabel("2027-01-01T00:00:00.000Z", now)).toBe("Vence en 2 días");
  });
});

describe("dateRange", () => {
  it("joins the first and last day, naming each month once", () => {
    expect(dateRange([local(2026, 12, 30), local(2026, 12, 26), local(2026, 12, 28)])).toBe(
      "26 al 30 de diciembre",
    );
    expect(dateRange([local(2026, 11, 30), local(2026, 12, 2)])).toBe(
      "30 de noviembre al 2 de diciembre",
    );
    expect(dateRange([local(2026, 12, 26)])).toBe("26 de diciembre");
    expect(dateRange([])).toBe("");
  });
});

describe("months and days", () => {
  it("builds the API keys from the device calendar", () => {
    expect(monthKey(now)).toBe("2026-12");
    expect(monthName(now)).toBe("diciembre");
    expect(isoDay(new Date(2026, 11, 30, 23, 30))).toBe("2026-12-30T00:00:00.000Z");
  });
});
