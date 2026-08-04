import { describe, expect, it } from "vitest";
import { CURRENCY_EXPONENT, isSupportedCurrency, SUPPORTED_CURRENCIES } from "../currency";

describe("currency table", () => {
  it("every supported currency has an exponent", () => {
    for (const c of SUPPORTED_CURRENCIES) {
      expect(CURRENCY_EXPONENT[c]).toBeTypeOf("number");
    }
  });

  it("has no exponent entry for an unsupported currency (table stays in sync)", () => {
    expect(Object.keys(CURRENCY_EXPONENT).sort()).toEqual([...SUPPORTED_CURRENCIES].sort());
  });

  it("encodes the ISO-4217 traps: JPY and CLP are exponent 0", () => {
    expect(CURRENCY_EXPONENT.JPY).toBe(0);
    expect(CURRENCY_EXPONENT.CLP).toBe(0);
    expect(CURRENCY_EXPONENT.PEN).toBe(2);
    expect(CURRENCY_EXPONENT.USD).toBe(2);
  });

  it("isSupportedCurrency guards unknown codes", () => {
    expect(isSupportedCurrency("PEN")).toBe(true);
    expect(isSupportedCurrency("BTC")).toBe(false);
    expect(isSupportedCurrency("pen")).toBe(false);
  });
});
