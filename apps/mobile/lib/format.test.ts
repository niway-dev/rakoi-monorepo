import { describe, expect, it } from "vitest";
import {
  amountFontSize,
  amountPlaceholder,
  centsToInput,
  currencyExponent,
  currencySymbol,
  formatAmount,
  formatNet,
  isLongFigure,
  parseAmountToCents,
  splitAmount,
  typedAmount,
} from "./format";

describe("formatAmount", () => {
  it("formats céntimos with symbol and thousands separators", () => {
    expect(formatAmount(1000025, "PEN")).toBe("S/ 10,000.25");
    expect(formatAmount(1250, "USD")).toBe("US$ 12.50");
    expect(formatAmount(0, "PEN")).toBe("S/ 0.00");
  });

  it("formats every supported currency with its own symbol and exponent", () => {
    expect(formatAmount(123456, "EUR")).toBe("€ 1,234.56");
    expect(formatAmount(1200, "CLP")).toBe("CLP$ 1,200");
    expect(formatAmount(1500, "JPY")).toBe("¥ 1,500");
    expect(formatAmount(1250, "MXN")).toBe("MX$ 12.50");
    expect(formatAmount(1250, "COP")).toBe("COL$ 12.50");
    expect(formatAmount(1250, "BRL")).toBe("R$ 12.50");
    expect(formatAmount(1250, "ARS")).toBe("AR$ 12.50");
    expect(formatAmount(1250, "GBP")).toBe("£ 12.50");
  });

  it("falls back to the raw number for unknown currencies", () => {
    expect(formatAmount(1250, "XYZ")).toBe("1250");
  });
});

describe("currencySymbol", () => {
  it("names the symbol of every supported currency", () => {
    expect(currencySymbol("PEN")).toBe("S/");
    expect(currencySymbol("USD")).toBe("US$");
    expect(currencySymbol("EUR")).toBe("€");
    expect(currencySymbol("XYZ")).toBe("");
  });
});

describe("currencyExponent", () => {
  it("reads the currency exponent and defaults unknown currencies to two", () => {
    expect(currencyExponent("JPY")).toBe(0);
    expect(currencyExponent("CLP")).toBe(0);
    expect(currencyExponent("PEN")).toBe(2);
    expect(currencyExponent("XYZ")).toBe(2);
  });
});

describe("amountPlaceholder", () => {
  it("shows no decimals for exponent-0 currencies", () => {
    expect(amountPlaceholder(0)).toBe("0");
    expect(amountPlaceholder(2)).toBe("0.00");
  });
});

describe("parseAmountToCents", () => {
  it("parses decimal strings into integer céntimos", () => {
    expect(parseAmountToCents("12.50")).toBe(1250);
    expect(parseAmountToCents("1,000.25")).toBe(100025);
    expect(parseAmountToCents("5")).toBe(500);
  });

  it("reads a decimal comma, the key of Spanish keyboards", () => {
    expect(parseAmountToCents("12,50")).toBe(1250);
    expect(parseAmountToCents("50,5")).toBe(5050);
    expect(parseAmountToCents("1.000,25")).toBe(100025);
    expect(parseAmountToCents("1,000")).toBe(100000);
    expect(parseAmountToCents("1,2,3")).toBeNull();
  });

  it("reads the exponent of currencies without decimals", () => {
    expect(parseAmountToCents("1200", 0)).toBe(1200);
  });

  it("rejects invalid or negative input", () => {
    expect(parseAmountToCents("")).toBeNull();
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents("-3")).toBeNull();
    expect(parseAmountToCents("1.2.3")).toBeNull();
  });

  it("round-trips with centsToInput", () => {
    expect(parseAmountToCents(centsToInput(1250))).toBe(1250);
    expect(parseAmountToCents(centsToInput(1200, 0), 0)).toBe(1200);
  });
});

describe("typedAmount", () => {
  it("turns the decimal comma into a dot as it is typed", () => {
    expect(typedAmount("12,")).toBe("12.");
    expect(typedAmount("12,5")).toBe("12.5");
  });

  it("keeps one decimal separator and two decimals", () => {
    expect(typedAmount("38..50")).toBe("38.50");
    expect(typedAmount("10.5.5")).toBe("10.55");
    expect(typedAmount("1.000")).toBe("1.00");
  });

  it("drops the thousands separators and symbols of a pasted amount", () => {
    expect(typedAmount("S/ 1,000.25")).toBe("1000.25");
    expect(typedAmount("1.000,25")).toBe("1000.25");
    expect(typedAmount("")).toBe("");
  });

  it("keeps exponent-0 currencies whole, reading grouped dots as thousands", () => {
    expect(typedAmount("1.200", 0)).toBe("1200");
    expect(typedAmount("12,5", 0)).toBe("125");
    expect(typedAmount("1500", 0)).toBe("1500");
  });
});

describe("formatNet", () => {
  it("prefixes sign for non-zero amounts", () => {
    expect(formatNet(1250, "PEN")).toBe("+ S/ 12.50");
    expect(formatNet(-1250, "PEN")).toBe("− S/ 12.50");
  });

  it("shows zero without a sign", () => {
    expect(formatNet(0, "PEN")).toBe("S/ 0.00");
  });
});

describe("splitAmount", () => {
  it("separates the symbol from the figure so the card can size them apart", () => {
    expect(splitAmount(152200, "PEN")).toEqual({ symbol: "S/", value: "1,522.00" });
    expect(splitAmount(2050, "USD")).toEqual({ symbol: "US$", value: "20.50" });
  });

  it("leaves no decimals on exponent-0 currencies", () => {
    expect(splitAmount(1200, "CLP")).toEqual({ symbol: "CLP$", value: "1,200" });
    expect(splitAmount(1500, "JPY")).toEqual({ symbol: "¥", value: "1,500" });
  });
});

describe("amountFontSize", () => {
  it("shrinks long figures so they stay on one line of the card", () => {
    expect(amountFontSize("365.00")).toBe(58);
    expect(amountFontSize("1,522.00")).toBe(52);
    expect(amountFontSize("12,345.67")).toBe(44);
    expect(amountFontSize("1,234,567.89")).toBe(36);
  });
});

describe("isLongFigure", () => {
  it("tells apart the figures that would run into the waves of the card", () => {
    expect(isLongFigure("365.00")).toBe(false);
    expect(isLongFigure("1,522.00")).toBe(true);
  });
});
