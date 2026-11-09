import { describe, expect, it } from "vitest";
import { CURRENCY_EXPONENT, SUPPORTED_CURRENCIES } from "../currency";
import { CurrencyMismatchError } from "../errors";
import { add, compare, equals, isZero, money, negate, sub } from "../money";

const pen = (n: number) => money(n, "PEN");
const jpy = (n: number) => money(n, "JPY");

describe("money() invariant — edge inputs", () => {
  it("rejects NaN / Infinity / -Infinity", () => {
    expect(() => money(Number.NaN, "PEN")).toThrow(RangeError);
    expect(() => money(Number.POSITIVE_INFINITY, "PEN")).toThrow(RangeError);
    expect(() => money(Number.NEGATIVE_INFINITY, "PEN")).toThrow(RangeError);
  });
  it("rejects any fractional value, including tiny ones", () => {
    expect(() => money(0.1, "PEN")).toThrow(RangeError);
    expect(() => money(-0.0001, "PEN")).toThrow(RangeError);
    expect(() => money(1e-7, "PEN")).toThrow(RangeError);
  });
  it("accepts 0, negatives and MAX_SAFE_INTEGER", () => {
    expect(money(0, "PEN").amountMinor).toBe(0);
    expect(money(-999, "PEN").amountMinor).toBe(-999);
    expect(money(Number.MAX_SAFE_INTEGER, "PEN").amountMinor).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("add / sub — algebraic edges", () => {
  it("does not mutate its operands (immutability)", () => {
    const a = pen(1000);
    const b = pen(250);
    add(a, b);
    sub(a, b);
    expect(a).toEqual({ amountMinor: 1000, currency: "PEN" });
    expect(b).toEqual({ amountMinor: 250, currency: "PEN" });
  });
  it("handles zero and sign changes", () => {
    expect(add(pen(0), pen(0))).toEqual(pen(0));
    expect(sub(pen(100), pen(300))).toEqual(pen(-200));
    expect(add(pen(-100), pen(100))).toEqual(pen(0));
  });
  it("mismatch error carries both currencies for messaging", () => {
    try {
      add(pen(1), jpy(1));
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(CurrencyMismatchError);
      const err = e as CurrencyMismatchError;
      expect(err.left).toBe("PEN");
      expect(err.right).toBe("JPY");
      expect(err._tag).toBe("CurrencyMismatchError");
    }
  });
});

describe("negate / isZero / compare — edges", () => {
  it("negate of zero stays zero-valued", () => {
    expect(isZero(negate(pen(0)))).toBe(true);
  });
  it("double negate is identity", () => {
    expect(negate(negate(pen(1234)))).toEqual(pen(1234));
  });
  it("compare returns only -1 | 0 | 1 even for huge gaps", () => {
    expect(compare(pen(1), pen(Number.MAX_SAFE_INTEGER))).toBe(-1);
    expect(compare(pen(Number.MAX_SAFE_INTEGER), pen(1))).toBe(1);
    expect(compare(pen(-5), pen(-5))).toBe(0);
  });
  it("equals is symmetric and currency-strict, never throws", () => {
    expect(equals(pen(5), pen(5))).toBe(equals(pen(5), pen(5)));
    expect(equals(pen(5), jpy(5))).toBe(false);
    expect(equals(jpy(5), pen(5))).toBe(false);
  });
});

describe("currency table — exhaustive invariants", () => {
  it("every exponent is 0, 2 or 3 (no stray values)", () => {
    for (const c of SUPPORTED_CURRENCIES) {
      expect([0, 2, 3]).toContain(CURRENCY_EXPONENT[c]);
    }
  });
  it("has no duplicate currency codes", () => {
    expect(new Set(SUPPORTED_CURRENCIES).size).toBe(SUPPORTED_CURRENCIES.length);
  });
});
