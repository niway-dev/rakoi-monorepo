import { describe, it, expect } from "vitest";
import { formatDate, formatNet } from "../format";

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
