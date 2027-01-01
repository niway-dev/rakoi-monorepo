import { describe, expect, it } from "vitest";
import { convertMinor, deriveCrossRate, divideRoundHalfEven, parseRateToScaled } from "../convert";

describe("convertMinor — golden tests (doc 05)", () => {
  it("¥10,000 → S/246.50 at 0.02465", () => {
    expect(convertMinor(10000, "JPY", "PEN", "0.02465")).toBe(24650);
  });
  it("S/1.50 → ¥61 at 40.5680 (60.85 → 61)", () => {
    expect(convertMinor(150, "PEN", "JPY", "40.5680")).toBe(61);
  });
  it("¥1 → S/0.02 at 0.02465 (half-even on 2.465)", () => {
    expect(convertMinor(1, "JPY", "PEN", "0.02465")).toBe(2);
  });
  it("S/246.50 → ¥10,000 at 40.5680 (round-trip ≈, not exact)", () => {
    expect(convertMinor(24650, "PEN", "JPY", "40.5680")).toBe(10000);
  });
});

describe("convertMinor — edges", () => {
  it("converts zero to zero", () => {
    expect(convertMinor(0, "JPY", "PEN", "0.02465")).toBe(0);
  });
  it("preserves sign for negative (ledger) amounts", () => {
    expect(convertMinor(-10000, "JPY", "PEN", "0.02465")).toBe(-24650);
  });
  it("same-exponent conversion (USD→PEN)", () => {
    expect(convertMinor(10000, "USD", "PEN", "3.75")).toBe(37500); // $100 → S/375
  });
  it("rejects invalid rate strings and non-positive rates", () => {
    expect(() => convertMinor(100, "USD", "PEN", "3.")).toThrow(RangeError);
    expect(() => convertMinor(100, "USD", "PEN", "abc")).toThrow(RangeError);
    expect(() => convertMinor(100, "USD", "PEN", "3.123456789")).toThrow(RangeError); // >8 dp
    expect(() => convertMinor(100, "USD", "PEN", "0")).toThrow(RangeError);
  });
  it("rejects non-integer input", () => {
    expect(() => convertMinor(1.5, "USD", "PEN", "3.75")).toThrow(RangeError);
  });
});

describe("divideRoundHalfEven", () => {
  it("rounds half to even", () => {
    expect(divideRoundHalfEven(5n, 2n)).toBe(2n); // 2.5 → 2 (even)
    expect(divideRoundHalfEven(7n, 2n)).toBe(4n); // 3.5 → 4 (even)
    expect(divideRoundHalfEven(9n, 2n)).toBe(4n); // 4.5 → 4 (even)
    expect(divideRoundHalfEven(11n, 2n)).toBe(6n); // 5.5 → 6 (even)
  });
  it("rounds non-half normally", () => {
    expect(divideRoundHalfEven(7n, 3n)).toBe(2n); // 2.33 → 2
    expect(divideRoundHalfEven(8n, 3n)).toBe(3n); // 2.66 → 3
  });
});

describe("parseRateToScaled", () => {
  it("scales to 8 decimals", () => {
    expect(parseRateToScaled("0.02465")).toBe(2465000n);
    expect(parseRateToScaled("40.5680")).toBe(4056800000n);
    expect(parseRateToScaled("1")).toBe(100000000n);
  });
});

describe("deriveCrossRate (USD pivot)", () => {
  it("derives from→to = (USD→to)/(USD→from)", () => {
    // USD→PEN = 3.75, USD→JPY = 150 → PEN→JPY = 150/3.75 = 40
    expect(deriveCrossRate("3.75", "150")).toBe("40.00000000");
    // JPY→PEN = 3.75/150 = 0.025
    expect(deriveCrossRate("150", "3.75")).toBe("0.02500000");
  });
});
