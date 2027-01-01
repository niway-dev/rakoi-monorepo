import { describe, it, expect } from "vitest";
import { formatAmount, formatDate, formatNet } from "../format";

describe("formatDate", () => {
  it("formats an ISO date string in es-PE locale: short month + numeric day", () => {
    const formatted = formatDate("2026-04-08T12:00:00Z");
    expect(formatted.toLowerCase()).toContain("abr");
    expect(formatted).toContain("8");
  });
});

describe("formatAmount", () => {
  it("divides by the currency's exponent, not a fixed 100", () => {
    expect(formatAmount(5000, "JPY")).toBe("¥5,000");
    expect(formatAmount(5000, "CLP")).toBe("CLP$5,000");
  });

  it("still formats two-decimal currencies with centimos", () => {
    expect(formatAmount(1000025, "PEN")).toBe("S/10,000.25");
    expect(formatAmount(1250, "USD")).toBe("US$12.50");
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
