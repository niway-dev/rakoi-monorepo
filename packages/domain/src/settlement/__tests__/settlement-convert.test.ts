import { describe, expect, it } from "vitest";
import {
  convertForSettlement,
  isCrossCurrency,
  isSameCurrency,
  validateCrossSettlement,
} from "../index";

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

describe("isCrossCurrency", () => {
  it("is cross only when both currencies are recorded and different", () => {
    expect(isCrossCurrency("JPY", "PEN")).toBe(true);
    expect(isCrossCurrency("JPY", "JPY")).toBe(false);
    expect(isCrossCurrency(null, null)).toBe(false);
    expect(isCrossCurrency(null, "PEN")).toBe(false);
    expect(isCrossCurrency("PEN", null)).toBe(false);
    expect(isCrossCurrency(undefined, "PEN")).toBe(false);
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

  it("widens the tolerance by half a unit of the rate's 8th decimal on large JPY→COP amounts", () => {
    const amount = 1_000_000_000;
    const rate = "28.00000000";
    const expected = convertForSettlement({
      amountFromMinor: amount,
      fromCurrency: "JPY",
      toCurrency: "COP",
      rate,
    });
    // Half of 0.00000001 on ¥1,000,000,000 is 500 COP minor units.
    expect(validateCrossSettlement(amount, "JPY", "COP", rate, expected + 501).valid).toBe(true);
    expect(validateCrossSettlement(amount, "JPY", "COP", rate, expected - 501).valid).toBe(true);
    expect(validateCrossSettlement(amount, "JPY", "COP", rate, expected + 502).valid).toBe(false);
    expect(validateCrossSettlement(amount, "JPY", "COP", rate, expected - 502).valid).toBe(false);
  });

  it("keeps the tolerance at 1 when half a rate unit is below one COP→JPY minor unit", () => {
    const amount = 2_000_000_000;
    const rate = "0.03700000";
    const expected = convertForSettlement({
      amountFromMinor: amount,
      fromCurrency: "COP",
      toCurrency: "JPY",
      rate,
    });
    expect(validateCrossSettlement(amount, "COP", "JPY", rate, expected + 1).valid).toBe(true);
    expect(validateCrossSettlement(amount, "COP", "JPY", rate, expected - 1).valid).toBe(true);
    expect(validateCrossSettlement(amount, "COP", "JPY", rate, expected + 2).valid).toBe(false);
    expect(validateCrossSettlement(amount, "COP", "JPY", rate, expected - 2).valid).toBe(false);
  });
});
