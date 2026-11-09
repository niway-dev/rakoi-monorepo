import { describe, expect, it } from "vitest";
import { formatMoney, MoneyParseError, parseMoneyInput } from "../money";

describe("parseMoneyInput — edge cases", () => {
  it("parses zero in its many forms", () => {
    expect(parseMoneyInput("0", "PEN")).toBe(0);
    expect(parseMoneyInput("0.00", "PEN")).toBe(0);
    expect(parseMoneyInput("0", "JPY")).toBe(0);
    expect(parseMoneyInput("000.50", "PEN")).toBe(50);
  });

  it("trims surrounding whitespace", () => {
    expect(parseMoneyInput("  12.5  ", "PEN")).toBe(1250);
  });

  it("pads decimals shorter than the exponent", () => {
    expect(parseMoneyInput("12.5", "PEN")).toBe(1250);
    expect(parseMoneyInput("12.05", "PEN")).toBe(1205);
  });

  it("rejects dangling dot and leading dot", () => {
    expect(() => parseMoneyInput("12.", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput(".5", "PEN")).toThrow(MoneyParseError);
  });

  it("rejects more decimals than the exponent (incl. trailing zeros)", () => {
    expect(() => parseMoneyInput("12.500", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("12.0", "JPY")).toThrow(MoneyParseError);
  });

  it("treats comma as a decimal separator (ambiguous thousands rejected)", () => {
    expect(parseMoneyInput("12,50", "PEN")).toBe(1250);
    // "1,200" → "1.200" → 3 decimals for PEN → invalid (ambiguous, rejected on purpose)
    expect(() => parseMoneyInput("1,200", "PEN")).toThrow(MoneyParseError);
    // and for JPY (exp 0) any decimal is invalid
    expect(() => parseMoneyInput("1,200", "JPY")).toThrow(MoneyParseError);
  });

  it("rejects negatives, signs and garbage", () => {
    expect(() => parseMoneyInput("-3", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("+3", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("abc", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("1 200", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("1.2.3", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("", "PEN")).toThrow(MoneyParseError);
  });

  it("accepts large-but-safe amounts and rejects unsafe ones", () => {
    expect(parseMoneyInput("90000000000", "JPY")).toBe(90000000000);
    expect(() => parseMoneyInput("99999999999999999", "PEN")).toThrow(MoneyParseError);
  });
});

describe("formatMoney — edge cases", () => {
  it("formats zero per exponent", () => {
    expect(formatMoney(0, "PEN", "en-US")).toMatch(/0\.00/);
    const zeroJpy = formatMoney(0, "JPY", "en-US");
    expect(zeroJpy).toMatch(/(^|\D)0(\D|$)/);
    expect(zeroJpy).not.toMatch(/\.\d/);
  });

  it("formats negatives (ledger balances can be negative)", () => {
    const neg = formatMoney(-1250, "PEN", "en-US");
    expect(neg).toMatch(/12\.50/);
    expect(neg).toMatch(/-|−|\(/); // minus sign or accounting parens
  });

  it("round-trips parse → format → parse for 2-decimal currencies", () => {
    const minor = parseMoneyInput("1,234.56".replace(",", ""), "USD");
    expect(minor).toBe(123456);
    expect(formatMoney(minor, "USD", "en-US")).toMatch(/1,234\.56/);
  });
});
