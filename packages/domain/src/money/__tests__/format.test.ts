import { describe, expect, it } from "vitest";
import { formatMoneyForNotification } from "../format";
import { SUPPORTED_CURRENCIES, type CurrencyCode } from "../currency";

describe("formatMoneyForNotification", () => {
  it("formats PEN with its symbol and two decimals", () => {
    expect(formatMoneyForNotification(1250, "PEN")).toBe("S/12.50");
  });

  it("formats USD with its symbol", () => {
    expect(formatMoneyForNotification(500, "USD")).toBe("US$5.00");
  });

  it("uses the currency exponent for currencies without decimals", () => {
    expect(formatMoneyForNotification(1200, "JPY")).toBe("¥1200");
  });

  it("formats zero and large amounts without floating point", () => {
    expect(formatMoneyForNotification(0, "PEN")).toBe("S/0.00");
    expect(formatMoneyForNotification(123456789, "PEN")).toBe("S/1234567.89");
  });
});

describe("formatMoneyForNotification with every supported currency", () => {
  it("uses the currency's symbol and ISO exponent", () => {
    expect(formatMoneyForNotification(5000, "JPY")).toBe("¥5000");
    expect(formatMoneyForNotification(1200, "CLP")).toBe("CLP$1200");
  });

  it("never emits a space between the symbol and the amount", () => {
    for (const code of SUPPORTED_CURRENCIES) {
      const text = formatMoneyForNotification(123456, code as CurrencyCode);
      expect(text).toMatch(/^\S+$/);
    }
  });

  it("keeps an unknown code readable instead of throwing", () => {
    expect(formatMoneyForNotification(500, "XYZ")).toBe("XYZ5.00");
  });

  it("keeps the sign before the symbol", () => {
    expect(formatMoneyForNotification(-1250, "PEN")).toBe("-S/12.50");
  });
});
