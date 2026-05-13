import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// The api-client module performs side-effects at import time. The route module
// imports it transitively, so we stub it to a no-op for these pure-helper tests.
vi.mock("@/lib/api-client", () => ({
  orpc: {
    wallet: {
      getDashboard: { queryOptions: () => ({ queryKey: [], queryFn: vi.fn() }) },
      createEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      confirmEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
      syncEntry: { mutationOptions: () => ({ mutationFn: vi.fn() }) },
    },
  },
}));

import { currentMonthStr, urgency, dayLabel, formatMoney, toDateKey } from "../index";

// ── currentMonthStr ─────────────────────────────────────────────

describe("currentMonthStr", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats today's month as YYYY-MM, padding the month to two digits", () => {
    vi.setSystemTime(new Date(2026, 0, 15)); // January
    expect(currentMonthStr()).toBe("2026-01");
  });

  it("does not pad two-digit months", () => {
    vi.setSystemTime(new Date(2024, 10, 1)); // November
    expect(currentMonthStr()).toBe("2024-11");
  });
});

// ── urgency ─────────────────────────────────────────────────────

describe("urgency", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Pin "today" to 2026-05-10 in local time.
    vi.setSystemTime(new Date(2026, 4, 10, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns negative tone with overdue days when due date is in the past", () => {
    const result = urgency("2026-05-07");
    expect(result.tone).toBe("negative");
    expect(result.label).toMatch(/Overdue/);
    expect(result.label).toMatch(/3d/);
    expect(result.days).toBe(-3);
  });

  it("returns warning tone with 'Due today' when due date is today", () => {
    const result = urgency("2026-05-10");
    expect(result.tone).toBe("warning");
    expect(result.label).toBe("Due today");
    expect(result.days).toBe(0);
  });

  it("returns warning tone when due in 1-3 days", () => {
    const result = urgency("2026-05-12");
    expect(result.tone).toBe("warning");
    expect(result.label).toBe("Due in 2d");
    expect(result.days).toBe(2);
  });

  it("returns neutral tone with a formatted date label when due >3 days away", () => {
    const result = urgency("2026-05-20");
    expect(result.tone).toBe("neutral");
    expect(result.label).toMatch(/Due /);
    expect(result.label).toMatch(/May 20/);
    expect(result.formatted).toMatch(/May 20/);
  });
});

// ── dayLabel ────────────────────────────────────────────────────

describe("dayLabel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 10, 8, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 'TODAY' for today's date", () => {
    expect(dayLabel("2026-05-10")).toBe("TODAY");
  });

  it("returns 'YESTERDAY' for yesterday's date", () => {
    expect(dayLabel("2026-05-09")).toBe("YESTERDAY");
  });

  it("returns an uppercased weekday + short date for older days", () => {
    const result = dayLabel("2026-05-05");
    // dayLabel returns a string (not an object) — check that it's uppercase
    expect(typeof result).toBe("string");
    expect(result).toBe(result.toUpperCase());
    expect(result).toMatch(/MAY 5/);
  });

  it("strips the time portion when the input is an ISO datetime string", () => {
    expect(dayLabel("2026-05-10T15:43:00.000Z")).toBe("TODAY");
  });
});

// ── formatMoney ─────────────────────────────────────────────────

describe("formatMoney", () => {
  it("renders PEN amounts with the S/ symbol and two decimals", () => {
    expect(formatMoney(1234, "PEN")).toBe("S/12.34");
  });

  it("renders USD amounts with the $ symbol", () => {
    expect(formatMoney(500, "USD")).toBe("$5.00");
  });

  it("uses the absolute value (no sign in the output)", () => {
    expect(formatMoney(-1234, "PEN")).toBe("S/12.34");
  });

  it("falls back to the currency code when there is no symbol mapping", () => {
    expect(formatMoney(100, "EUR")).toBe("EUR1.00");
  });
});

// ── toDateKey ───────────────────────────────────────────────────

describe("toDateKey", () => {
  it("returns the YYYY-MM-DD portion of an ISO string", () => {
    expect(toDateKey("2026-05-10T03:00:00.000Z")).toBe("2026-05-10");
  });

  it("returns a YYYY-MM-DD only input unchanged", () => {
    expect(toDateKey("2026-05-10")).toBe("2026-05-10");
  });

  it("formats a Date object via toISOString and strips the time", () => {
    expect(toDateKey(new Date("2026-05-10T12:34:56.000Z"))).toBe("2026-05-10");
  });
});
