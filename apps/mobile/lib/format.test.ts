import { describe, expect, it } from "vitest";
import { centsToInput, formatAmount, formatNet, parseAmountToCents } from "./format";

describe("formatAmount", () => {
  it("formats céntimos with symbol and thousands separators", () => {
    expect(formatAmount(1000025, "PEN")).toBe("S/10,000.25");
    expect(formatAmount(1250, "USD")).toBe("$12.50");
    expect(formatAmount(0, "PEN")).toBe("S/0.00");
  });

  it("falls back to the raw number for unknown currencies", () => {
    expect(formatAmount(1250, "JPY")).toBe("1250");
  });
});

describe("parseAmountToCents", () => {
  it("parses decimal strings into integer céntimos", () => {
    expect(parseAmountToCents("12.50")).toBe(1250);
    expect(parseAmountToCents("1,000.25")).toBe(100025);
    expect(parseAmountToCents("5")).toBe(500);
  });

  it("rejects invalid or negative input", () => {
    expect(parseAmountToCents("")).toBeNull();
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents("-3")).toBeNull();
    expect(parseAmountToCents("1.2.3")).toBeNull();
  });

  it("round-trips with centsToInput", () => {
    expect(parseAmountToCents(centsToInput(1250))).toBe(1250);
  });
});

describe("formatNet", () => {
  it("prefixes sign for non-zero amounts", () => {
    expect(formatNet(1250, "PEN")).toBe("+S/12.50");
    expect(formatNet(-1250, "PEN")).toBe("−S/12.50");
  });

  it("shows zero without a sign", () => {
    expect(formatNet(0, "PEN")).toBe("S/0.00");
  });
});
