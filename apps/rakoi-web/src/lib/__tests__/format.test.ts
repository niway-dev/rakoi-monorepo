import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { formatDate, formatNet, formatTimeAgo } from "../format";

describe("formatDate", () => {
  it("formats a date in es-PE locale: short month + numeric day", () => {
    // Use mid-day UTC to avoid timezone-flips on the date boundary.
    const date = new Date("2026-04-08T12:00:00Z");
    const formatted = formatDate(date);
    expect(formatted.toLowerCase()).toContain("abr");
    expect(formatted).toContain("8");
  });
});

describe("formatNet", () => {
  it("returns the zero-formatted value when amount is 0", () => {
    expect(formatNet(0, "PEN")).toBe("S/0.00");
  });

  it("prefixes a positive amount with '+'", () => {
    expect(formatNet(1250, "PEN")).toBe("+S/12.50");
  });

  it("prefixes a negative amount with the unicode minus '−' (U+2212), not a hyphen", () => {
    expect(formatNet(-1250, "PEN")).toBe("−S/12.50");
  });

  it("formats large amounts with thousand separators", () => {
    expect(formatNet(12345678, "PEN")).toBe("+S/123,456.78");
    expect(formatNet(-12345678, "PEN")).toBe("−S/123,456.78");
  });
});

describe("formatTimeAgo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-30T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns 'just now' for < 60 seconds ago", () => {
    expect(formatTimeAgo(new Date("2026-04-30T11:59:30Z"))).toBe("just now");
  });

  it("returns 'Nm ago' for < 60 minutes", () => {
    expect(formatTimeAgo(new Date("2026-04-30T11:30:00Z"))).toBe("30m ago");
  });

  it("returns 'Nh ago' for < 24 hours", () => {
    expect(formatTimeAgo(new Date("2026-04-30T09:00:00Z"))).toBe("3h ago");
  });

  it("returns 'yesterday' for exactly 1 day ago", () => {
    expect(formatTimeAgo(new Date("2026-04-29T12:00:00Z"))).toBe("yesterday");
  });

  it("returns 'Nd ago' for 2–6 days ago", () => {
    expect(formatTimeAgo(new Date("2026-04-27T12:00:00Z"))).toBe("3d ago");
  });

  it("returns a formatted month/day string for >= 7 days ago", () => {
    const result = formatTimeAgo(new Date("2026-04-22T12:00:00Z"));
    expect(result.toLowerCase()).toContain("apr");
    expect(result).toContain("22");
  });

  it("accepts a string date input", () => {
    expect(formatTimeAgo("2026-04-30T11:59:30Z")).toBe("just now");
  });
});
