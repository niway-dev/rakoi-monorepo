import { describe, expect, it } from "vitest";
import {
  amountFontSize,
  centsToInput,
  formatAmount,
  formatNet,
  isLongFigure,
  parseAmountToCents,
  splitAmount,
} from "./format";

describe("formatAmount", () => {
  it("formats céntimos with symbol and thousands separators", () => {
    expect(formatAmount(1000025, "PEN")).toBe("S/ 10,000.25");
    expect(formatAmount(1250, "USD")).toBe("$ 12.50");
    expect(formatAmount(0, "PEN")).toBe("S/ 0.00");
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
    expect(splitAmount(2050, "USD")).toEqual({ symbol: "$", value: "20.50" });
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
