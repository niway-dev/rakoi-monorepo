import { describe, expect, it } from "vitest";

import type { RatesSnapshot } from "@/features/rates/convert-totals";
import { netByCurrency } from "@/features/groups/net-summary";
import type { CurrencyNet } from "@/features/groups/net-summary";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { buildHomeSummary } from "./summary";

const rates = (rows: { quote: string; rate: string; rateDate?: string }[]): RatesSnapshot => ({
  base: "USD",
  rates: rows.map((row) => ({
    quote: row.quote,
    rate: row.rate,
    rateDate: row.rateDate ?? "2026-12-29",
    source: "test",
  })),
  fetchedAt: "2026-12-30T12:00:00.000Z",
});

const net = (currency: string, owed: number, owes: number): CurrencyNet => ({
  currency,
  net: owed - owes,
  owed,
  owes,
});

const build = (overrides: Partial<Parameters<typeof buildHomeSummary>[0]> = {}) =>
  buildHomeSummary({
    nets: [],
    preferredCurrency: "PEN",
    rates: null,
    locale: "es",
    t: es,
    ...overrides,
  });

describe("buildHomeSummary", () => {
  it("puts the preferred currency on the card and lists the others apart, never adding them", () => {
    const view = build({
      preferredCurrency: "EUR",
      nets: [net("USD", 1200, 0), net("PEN", 0, 500), net("EUR", 300, 0)],
    });
    expect(view).toEqual({
      currency: "EUR",
      net: 300,
      label: "A tu favor",
      owedLabel: "Te deben € 3.00",
      owesLabel: "Debes € 0.00",
      rateNote: null,
      others: [
        { currency: "USD", net: 1200, label: "A tu favor en otra moneda: US$ 12.00" },
        { currency: "PEN", net: -500, label: "En contra en otra moneda: S/ 5.00" },
      ],
    });
  });

  it("shows zero in the preferred currency when there are no groups", () => {
    const view = build({
      preferredCurrency: "USD",
      nets: netByCurrency([]),
    });
    expect(view).toEqual({
      currency: "USD",
      net: 0,
      label: "Estás a mano",
      owedLabel: "Te deben US$ 0.00",
      owesLabel: "Debes US$ 0.00",
      rateNote: null,
      others: [],
    });
  });

  it("skips a settled preferred currency for the first currency with an amount", () => {
    const view = build({
      preferredCurrency: "PEN",
      nets: netByCurrency([
        { currencyCode: "PEN", userBalance: 0 },
        { currencyCode: "USD", userBalance: 10000 },
      ]),
    });
    expect(view).toEqual({
      currency: "USD",
      net: 10000,
      label: "A tu favor",
      owedLabel: "Te deben US$ 100.00",
      owesLabel: "Debes US$ 0.00",
      rateNote: null,
      others: [],
    });
  });

  it("falls back to the first currency with an amount in list order when the preferred one has none", () => {
    const view = build({
      preferredCurrency: "EUR",
      nets: [net("USD", 1200, 0), net("PEN", 0, 500)],
    });
    expect(view?.currency).toBe("USD");
    expect(view?.others.map((other) => other.currency)).toEqual(["PEN"]);
  });

  it("picks the currency with the most groups, not the largest amount, on Inicio", () => {
    const view = build({
      preferredCurrency: "EUR",
      nets: netByCurrency([
        { currencyCode: "PEN", userBalance: 100 },
        { currencyCode: "PEN", userBalance: 100 },
        { currencyCode: "USD", userBalance: 10000 },
      ]),
    });
    expect(view?.currency).toBe("PEN");
    expect(view?.others.map((other) => other.currency)).toEqual(["USD"]);
  });

  it("leaves out other currencies whose net is zero", () => {
    const view = build({
      nets: [net("PEN", 1000, 0), net("USD", 500, 500)],
    });
    expect(view?.currency).toBe("PEN");
    expect(view?.others).toEqual([]);
  });

  it("converts every currency to the preferred one when the rates are complete", () => {
    const view = build({
      preferredCurrency: "USD",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      nets: [net("PEN", 37500, 0), net("USD", 0, 2500)],
    });
    expect(view).toEqual({
      currency: "USD",
      net: 7500,
      label: "A tu favor",
      owedLabel: "Te deben US$ 100.00",
      owesLabel: "Debes US$ 25.00",
      rateNote: "Convertido con el cambio del 29 dic.",
      others: [],
    });
  });

  it("keeps the original currencies when a needed rate is missing", () => {
    const view = build({
      preferredCurrency: "PEN",
      rates: rates([{ quote: "PEN", rate: "3.75000000" }]),
      nets: [net("PEN", 1000, 0), net("USD", 1200, 0), net("EUR", 300, 0)],
    });
    expect(view?.currency).toBe("PEN");
    expect(view?.rateNote).toBeNull();
    expect(view?.others.map((other) => other.currency)).toEqual(["USD", "EUR"]);
  });

  it("speaks English", () => {
    const view = build({
      preferredCurrency: "USD",
      locale: "en",
      t: en,
      rates: rates([{ quote: "PEN", rate: "3.75000000", rateDate: "2026-12-30" }]),
      nets: [net("PEN", 37500, 0), net("USD", 0, 2500)],
    });
    expect(view).toMatchObject({
      currency: "USD",
      label: "In your favor",
      owedLabel: "Owed US$ 100.00",
      owesLabel: "You owe US$ 25.00",
      rateNote: "Converted at the 30 Dec rate",
    });
  });

  it("returns null without group balances", () => {
    expect(build({ nets: null })).toBeNull();
  });
});
