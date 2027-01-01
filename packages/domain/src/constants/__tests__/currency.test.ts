import { describe, expect, it } from "vitest";
import {
  CURRENCIES,
  CURRENCY_INFO,
  CURRENCY_VALUES,
  isValidCurrency,
  type Currency,
} from "../currency";
import { SUPPORTED_CURRENCIES, CURRENCY_EXPONENT } from "../../money/currency";

const EXPECTED_SYMBOLS: Record<Currency, string> = {
  PEN: "S/",
  USD: "US$",
  EUR: "€",
  JPY: "¥",
  MXN: "MX$",
  COP: "COL$",
  CLP: "CLP$",
  BRL: "R$",
  ARS: "AR$",
  GBP: "£",
};

describe("currency tables", () => {
  it("derive every list from the same ten supported currencies", () => {
    expect(CURRENCY_VALUES).toEqual(SUPPORTED_CURRENCIES);
    expect(Object.keys(CURRENCIES).sort()).toEqual([...SUPPORTED_CURRENCIES].sort());
    expect(Object.keys(CURRENCY_INFO).sort()).toEqual([...SUPPORTED_CURRENCIES].sort());
  });

  it("gives every currency its symbol without spaces and its ISO exponent", () => {
    for (const code of SUPPORTED_CURRENCIES) {
      const info = CURRENCY_INFO[code];
      expect(info.symbol).toBe(EXPECTED_SYMBOLS[code]);
      expect(info.symbol).toMatch(/^\S+$/);
      expect(info.decimalPlaces).toBe(CURRENCY_EXPONENT[code]);
      expect(isValidCurrency(code)).toBe(true);
    }
  });

  it("rejects codes outside the supported list", () => {
    expect(isValidCurrency("BTC")).toBe(false);
    expect(isValidCurrency("pen")).toBe(false);
  });
});
