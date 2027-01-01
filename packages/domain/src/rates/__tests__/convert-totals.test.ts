import { describe, expect, it } from "vitest";

import { convertTotals } from "../convert-totals";
import type { CurrencyValues, RatesSnapshot } from "../convert-totals";

const amounts = (currency: string, values: Record<string, number>): CurrencyValues => ({
  currency,
  values,
});

const rates = (rows: { quote: string; rate: string; rateDate?: string }[]): RatesSnapshot => ({
  base: "USD",
  rates: rows.map((row) => ({
    quote: row.quote,
    rate: row.rate,
    rateDate: row.rateDate ?? "2026-12-30",
    source: "test",
  })),
  fetchedAt: "2026-12-30T12:00:00.000Z",
});

const fullRates = rates([
  { quote: "PEN", rate: "3.75000000", rateDate: "2026-12-29" },
  { quote: "EUR", rate: "0.92000000", rateDate: "2026-12-30" },
  { quote: "MXN", rate: "18.50000000" },
]);

describe("convertTotals without rates", () => {
  it("keeps the preferred currency on the card when it has its own amount", () => {
    const result = convertTotals(
      [amounts("USD", { owed: 10000, owes: 2500 }), amounts("PEN", { owed: 30000, owes: 12000 })],
      "PEN",
      null,
    );
    expect(result).toEqual({
      converted: false,
      currency: "PEN",
      values: { owed: 30000, owes: 12000 },
      others: [{ currency: "USD", values: { owed: 10000, owes: 2500 } }],
      rateDate: null,
    });
  });

  it("falls back to the first currency with an amount in the caller's order", () => {
    const result = convertTotals(
      [amounts("USD", { total: 5000 }), amounts("PEN", { total: 1000 })],
      "EUR",
      rates([]),
    );
    expect(result).toEqual({
      converted: false,
      currency: "USD",
      values: { total: 5000 },
      others: [{ currency: "PEN", values: { total: 1000 } }],
      rateDate: null,
    });
  });

  it("takes the caller's first currency with an amount even when it is smaller", () => {
    const result = convertTotals(
      [amounts("GBP", { total: 500 }), amounts("USD", { total: 100000 })],
      "EUR",
      rates([]),
    );
    expect(result).toEqual({
      converted: false,
      currency: "GBP",
      values: { total: 500 },
      others: [{ currency: "USD", values: { total: 100000 } }],
      rateDate: null,
    });
  });

  it("skips a zero preferred currency for the first currency with an amount", () => {
    const result = convertTotals(
      [amounts("PEN", { owed: 0, owes: 0 }), amounts("USD", { owed: 10000, owes: 0 })],
      "PEN",
      null,
    );
    expect(result).toEqual({
      converted: false,
      currency: "USD",
      values: { owed: 10000, owes: 0 },
      others: [],
      rateDate: null,
    });
  });

  it("shows the preferred currency when no currency has an amount", () => {
    const result = convertTotals(
      [amounts("PEN", { owed: 0, owes: 0 }), amounts("USD", { owed: 0, owes: 0 })],
      "EUR",
      null,
    );
    expect(result).toEqual({
      converted: false,
      currency: "EUR",
      values: {},
      others: [],
      rateDate: null,
    });
  });

  it("shows the preferred currency with no amounts when there are no totals", () => {
    expect(convertTotals([], "EUR", null)).toEqual({
      converted: false,
      currency: "EUR",
      values: {},
      others: [],
      rateDate: null,
    });
  });

  it("does not call a single currency in the preferred currency converted", () => {
    const result = convertTotals([amounts("PEN", { in: 1000, out: 200 })], "PEN", fullRates);
    expect(result).toEqual({
      converted: false,
      currency: "PEN",
      values: { in: 1000, out: 200 },
      others: [],
      rateDate: null,
    });
  });
});

describe("convertTotals with rates", () => {
  it("converts every currency to the preferred currency through the USD pivot", () => {
    const result = convertTotals(
      [amounts("PEN", { owed: 18750, owes: 3750 }), amounts("USD", { owed: 10000, owes: 2500 })],
      "PEN",
      fullRates,
    );
    expect(result).toEqual({
      converted: true,
      currency: "PEN",
      values: { owed: 56250, owes: 13125 },
      others: [],
      rateDate: "2026-12-29",
    });
  });

  it("uses the rate date of the newest rate it used", () => {
    const result = convertTotals(
      [amounts("PEN", { value: 37500 }), amounts("EUR", { value: 10000 })],
      "EUR",
      fullRates,
    );
    expect(result).toEqual({
      converted: true,
      currency: "EUR",
      values: { value: 9200 + 10000 },
      others: [],
      rateDate: "2026-12-30",
    });
  });

  it("converts soles to dollars without a USD row", () => {
    const result = convertTotals([amounts("PEN", { value: 37500 })], "USD", fullRates);
    expect(result).toEqual({
      converted: true,
      currency: "USD",
      values: { value: 10000 },
      others: [],
      rateDate: "2026-12-29",
    });
  });

  it("converts each field once and sums the converted fields of every currency", () => {
    const result = convertTotals(
      [
        amounts("USD", { monthly: 10000, yearly: 120000 }),
        amounts("PEN", { monthly: 37500, yearly: 450000 }),
      ],
      "MXN",
      fullRates,
    );
    // USD 100 → MXN 1850; PEN 375 at 18.5/3.75 = 4.93333333 → 1850.
    expect(result).toEqual({
      converted: true,
      currency: "MXN",
      values: { monthly: 370000, yearly: 4440000 },
      others: [],
      rateDate: "2026-12-30",
    });
  });
});

describe("convertTotals with missing or partial rates", () => {
  it("converts nothing when a needed rate is missing", () => {
    const partial = rates([{ quote: "PEN", rate: "3.75000000" }]);
    const result = convertTotals(
      [
        amounts("PEN", { value: 1000 }),
        amounts("USD", { value: 10000 }),
        amounts("GBP", { value: 5000 }),
      ],
      "PEN",
      partial,
    );
    expect(result).toEqual({
      converted: false,
      currency: "PEN",
      values: { value: 1000 },
      others: [
        { currency: "USD", values: { value: 10000 } },
        { currency: "GBP", values: { value: 5000 } },
      ],
      rateDate: null,
    });
  });

  it("converts nothing when the preferred currency has no USD rate", () => {
    const partial = rates([{ quote: "PEN", rate: "3.75000000" }]);
    const result = convertTotals(
      [amounts("EUR", { value: 5000 }), amounts("PEN", { value: 37500 })],
      "EUR",
      partial,
    );
    expect(result).toEqual({
      converted: false,
      currency: "EUR",
      values: { value: 5000 },
      others: [{ currency: "PEN", values: { value: 37500 } }],
      rateDate: null,
    });
  });

  it("treats a malformed rate as missing", () => {
    const broken = rates([
      { quote: "PEN", rate: "3.75" },
      { quote: "EUR", rate: "not-a-number" },
    ]);
    const result = convertTotals(
      [amounts("USD", { value: 10000 }), amounts("EUR", { value: 5000 })],
      "PEN",
      broken,
    );
    expect(result.converted).toBe(false);
    expect(result.currency).toBe("USD");
    expect(result.values).toEqual({ value: 10000 });
    expect(result.others).toEqual([{ currency: "EUR", values: { value: 5000 } }]);
  });

  it("ignores a zero amount of another currency without a rate", () => {
    const result = convertTotals(
      [
        amounts("PEN", { value: 1000 }),
        amounts("USD", { value: 10000 }),
        amounts("GBP", { value: 0 }),
      ],
      "PEN",
      rates([{ quote: "PEN", rate: "3.75000000" }]),
    );
    expect(result.converted).toBe(true);
    expect(result.values).toEqual({ value: 38500 });
  });
});
