import { describe, expect, it } from "vitest";
import { formatMoney, MoneyParseError, parseMoneyInput } from "../money";

describe("formatMoney", () => {
  it("renders 2-decimal currencies with a fraction", () => {
    expect(formatMoney(1250, "PEN", "en-US")).toMatch(/12\.50/);
    expect(formatMoney(1250, "PEN", "es-PE")).toMatch(/12\.50/);
  });

  it("renders exponent-0 currencies with NO fraction (JPY, CLP)", () => {
    const jpy = formatMoney(1200, "JPY", "en-US");
    expect(jpy).toMatch(/1,200/);
    expect(jpy).not.toMatch(/\.\d/);

    const clp = formatMoney(1200, "CLP", "en-US");
    expect(clp).toMatch(/1,200/);
    expect(clp).not.toMatch(/\.\d/);
  });

  it("groups thousands", () => {
    expect(formatMoney(1000025, "PEN", "en-US")).toMatch(/10,000\.25/);
  });
});

describe("parseMoneyInput", () => {
  it("parses valid amounts to minor units", () => {
    expect(parseMoneyInput("12.50", "PEN")).toBe(1250);
    expect(parseMoneyInput("12.5", "PEN")).toBe(1250);
    expect(parseMoneyInput("5", "PEN")).toBe(500);
    expect(parseMoneyInput("1200", "JPY")).toBe(1200);
  });

  it("accepts a comma as decimal separator", () => {
    expect(parseMoneyInput("12,50", "PEN")).toBe(1250);
  });

  it("rejects more decimals than the exponent", () => {
    expect(() => parseMoneyInput("12.5", "JPY")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("12.505", "PEN")).toThrow(MoneyParseError);
  });

  it("rejects garbage and negatives", () => {
    expect(() => parseMoneyInput("", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("abc", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("-3", "PEN")).toThrow(MoneyParseError);
    expect(() => parseMoneyInput("1.2.3", "PEN")).toThrow(MoneyParseError);
  });
});
