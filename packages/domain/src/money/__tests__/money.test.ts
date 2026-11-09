import { describe, expect, it } from "vitest";
import { CurrencyMismatchError } from "../errors";
import { add, compare, equals, isZero, money, negate, sub } from "../money";

const pen = (n: number) => money(n, "PEN");
const jpy = (n: number) => money(n, "JPY");

describe("money()", () => {
  it("rejects non-integer minor amounts", () => {
    expect(() => money(12.5, "PEN")).toThrow(RangeError);
  });
  it("allows negatives (ledger context)", () => {
    expect(money(-500, "PEN").amountMinor).toBe(-500);
  });
});

describe("add / sub (same currency)", () => {
  it("adds and subtracts within a currency", () => {
    expect(add(pen(1250), pen(750))).toEqual(pen(2000));
    expect(sub(pen(1250), pen(750))).toEqual(pen(500));
  });
  it("throws CurrencyMismatchError across currencies", () => {
    expect(() => add(pen(1000), jpy(1000))).toThrow(CurrencyMismatchError);
    expect(() => sub(pen(1000), jpy(1000))).toThrow(CurrencyMismatchError);
  });
});

describe("negate / isZero / compare / equals", () => {
  it("negates", () => {
    expect(negate(pen(1250))).toEqual(pen(-1250));
  });
  it("detects zero", () => {
    expect(isZero(pen(0))).toBe(true);
    expect(isZero(pen(1))).toBe(false);
  });
  it("compares within a currency", () => {
    expect(compare(pen(100), pen(200))).toBe(-1);
    expect(compare(pen(200), pen(200))).toBe(0);
    expect(compare(pen(300), pen(200))).toBe(1);
  });
  it("compare throws across currencies", () => {
    expect(() => compare(pen(100), jpy(100))).toThrow(CurrencyMismatchError);
  });
  it("equals never throws and requires same currency + amount", () => {
    expect(equals(pen(100), pen(100))).toBe(true);
    expect(equals(pen(100), pen(101))).toBe(false);
    expect(equals(pen(100), jpy(100))).toBe(false);
  });
});
