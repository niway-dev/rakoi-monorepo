import { describe, expect, it } from "vitest";

import {
  CURRENCY_PREFERENCES,
  DEFAULT_CURRENCY,
  OTHER_CURRENCIES,
  MAIN_CURRENCIES,
  parseCurrencyPreference,
} from "./currency-preference";

describe("parseCurrencyPreference", () => {
  it("reads a stored currency", () => {
    expect(parseCurrencyPreference("PEN")).toBe("PEN");
    expect(parseCurrencyPreference("USD")).toBe("USD");
    expect(parseCurrencyPreference("EUR")).toBe("EUR");
    expect(parseCurrencyPreference("MXN")).toBe("MXN");
    expect(parseCurrencyPreference("GBP")).toBe("GBP");
  });

  it("defaults to soles when nothing is stored", () => {
    expect(parseCurrencyPreference(null)).toBe("PEN");
    expect(DEFAULT_CURRENCY).toBe("PEN");
  });

  it("falls back to soles for a value that is no longer offered", () => {
    expect(parseCurrencyPreference("JPY")).toBe("PEN");
    expect(parseCurrencyPreference("CLP")).toBe("PEN");
    expect(parseCurrencyPreference("XYZ")).toBe("PEN");
    expect(parseCurrencyPreference("")).toBe("PEN");
  });
});

describe("currency choices", () => {
  it("offers the common currencies first and the rest under another currency", () => {
    expect(MAIN_CURRENCIES).toEqual(["PEN", "USD", "EUR"]);
    expect(OTHER_CURRENCIES).toEqual(["MXN", "COP", "BRL", "ARS", "GBP"]);
    expect(CURRENCY_PREFERENCES).toEqual(["PEN", "USD", "EUR", "MXN", "COP", "BRL", "ARS", "GBP"]);
  });

  it("leaves out zero-decimal currencies the web cannot show", () => {
    expect(CURRENCY_PREFERENCES).not.toContain("JPY");
    expect(CURRENCY_PREFERENCES).not.toContain("CLP");
  });
});
