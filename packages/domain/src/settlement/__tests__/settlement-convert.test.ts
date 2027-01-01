import { describe, expect, it } from "vitest";
import { convertForSettlement, isSameCurrency, validateCrossSettlement } from "../index";

describe("convertForSettlement", () => {
  it("suggests the destination amount (¥10,000 → S/246.50)", () => {
    expect(
      convertForSettlement({
        amountFromMinor: 10000,
        fromCurrency: "JPY",
        toCurrency: "PEN",
        rate: "0.02465",
      }),
    ).toBe(24650);
  });
});

describe("isSameCurrency", () => {
  it("detects same vs cross", () => {
    expect(isSameCurrency("PEN", "PEN")).toBe(true);
    expect(isSameCurrency("PEN", "JPY")).toBe(false);
  });
});

describe("validateCrossSettlement", () => {
  it("accepts the exact converted amount", () => {
    const v = validateCrossSettlement(10000, "JPY", "PEN", "0.02465", 24650);
    expect(v).toEqual({ valid: true, expectedToMinor: 24650, difference: 0 });
  });

  it("allows ±1 minor unit (user's bank rounds slightly differently)", () => {
    expect(validateCrossSettlement(10000, "JPY", "PEN", "0.02465", 24651).valid).toBe(true);
    expect(validateCrossSettlement(10000, "JPY", "PEN", "0.02465", 24649).valid).toBe(true);
  });

  it("rejects a difference larger than 1", () => {
    const v = validateCrossSettlement(10000, "JPY", "PEN", "0.02465", 24700);
    expect(v.valid).toBe(false);
    expect(v.expectedToMinor).toBe(24650);
    expect(v.difference).toBe(50);
  });

  it("reports a negative difference when the user underpays", () => {
    const v = validateCrossSettlement(10000, "JPY", "PEN", "0.02465", 24000);
    expect(v.valid).toBe(false);
    expect(v.difference).toBe(-650);
  });
});
