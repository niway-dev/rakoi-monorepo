import { describe, expect, it } from "vitest";
import { formatMoneyForNotification } from "../format-money";

describe("formatMoneyForNotification", () => {
  it("formats PEN with its symbol and two decimals", () => {
    expect(formatMoneyForNotification(1250, "PEN")).toBe("S/12.50");
  });

  it("formats USD with its symbol", () => {
    expect(formatMoneyForNotification(500, "USD")).toBe("$5.00");
  });

  it("uses the currency exponent for currencies without decimals", () => {
    expect(formatMoneyForNotification(1200, "JPY")).toBe("JPY 1200");
  });

  it("formats zero and large amounts without floating point", () => {
    expect(formatMoneyForNotification(0, "PEN")).toBe("S/0.00");
    expect(formatMoneyForNotification(123456789, "PEN")).toBe("S/1234567.89");
  });
});
