import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import {
  balanceLabel,
  groupBalanceLines,
  groupCurrencyBalances,
  netByCurrency,
  netLabel,
} from "./net-summary";

const g = (currencyCode: string, userBalance: number) => ({ currencyCode, userBalance });

describe("netByCurrency", () => {
  it("adds what you are owed and what you owe", () => {
    expect(
      netByCurrency([g("PEN", 36500), g("PEN", -18540), g("PEN", 4210), g("PEN", -2475)]),
    ).toEqual([{ currency: "PEN", net: 19695, owed: 40710, owes: 21015 }]);
  });

  it("never adds different currencies together; the most used one goes first", () => {
    expect(netByCurrency([g("USD", 1000), g("PEN", -500), g("USD", 200)])).toEqual([
      { currency: "USD", net: 1200, owed: 1200, owes: 0 },
      { currency: "PEN", net: -500, owed: 0, owes: 500 },
    ]);
    expect(netByCurrency([g("USD", 1000), g("PEN", 500)])[0]!.currency).toBe("PEN");
  });

  it("shows zero soles without groups", () => {
    expect(netByCurrency([])).toEqual([{ currency: "PEN", net: 0, owed: 0, owes: 0 }]);
  });

  it("reads the per-currency balances of each group instead of the legacy single total", () => {
    const group = {
      currencyCode: "PEN",
      userBalance: 99999,
      userBalancesByCurrency: [
        { currency: "PEN", amountMinor: 36500 },
        { currency: "USD", amountMinor: -1250 },
      ],
    };
    expect(netByCurrency([group])).toEqual([
      { currency: "PEN", net: 36500, owed: 36500, owes: 0 },
      { currency: "USD", net: -1250, owed: 0, owes: 1250 },
    ]);
  });

  it("keeps a settled group with an empty per-currency list in its own currency", () => {
    expect(
      netByCurrency([
        { currencyCode: "PEN", userBalance: 0, userBalancesByCurrency: [] },
        { currencyCode: "PEN", userBalance: 500 },
      ]),
    ).toEqual([{ currency: "PEN", net: 500, owed: 500, owes: 0 }]);
    expect(
      netByCurrency([{ currencyCode: "USD", userBalance: 0, userBalancesByCurrency: [] }]),
    ).toEqual([{ currency: "USD", net: 0, owed: 0, owes: 0 }]);
  });
});

describe("group currency balances", () => {
  it("keeps the group currency first and the rest alphabetical", () => {
    const group = {
      currencyCode: "PEN",
      userBalance: 0,
      userBalancesByCurrency: [
        { currency: "USD", amountMinor: 1000 },
        { currency: "JPY", amountMinor: 1500 },
        { currency: "PEN", amountMinor: 500 },
      ],
    };
    expect(groupCurrencyBalances(group)).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "JPY", amountMinor: 1500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
    expect(groupBalanceLines(group)).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "JPY", amountMinor: 1500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
  });

  it("falls back to the legacy balance and shows a settled line for zero balances", () => {
    expect(groupBalanceLines(g("PEN", 1250))).toEqual([{ currency: "PEN", amountMinor: 1250 }]);
    expect(groupBalanceLines(g("PEN", 0))).toEqual([{ currency: "PEN", amountMinor: 0 }]);
    expect(
      groupBalanceLines({ currencyCode: "PEN", userBalance: 0, userBalancesByCurrency: [] }),
    ).toEqual([{ currency: "PEN", amountMinor: 0 }]);
  });
});

describe("labels", () => {
  it("names the side of the balance", () => {
    expect([netLabel(1, es), netLabel(-1, es), netLabel(0, es)]).toEqual([
      "A tu favor",
      "En contra",
      "Estás a mano",
    ]);
    expect([balanceLabel(1, es), balanceLabel(-1, es), balanceLabel(0, es)]).toEqual([
      "Te deben",
      "Debes",
      "A mano",
    ]);
    expect([netLabel(1, en), netLabel(-1, en), netLabel(0, en)]).toEqual([
      "In your favor",
      "Against you",
      "All settled",
    ]);
    expect([balanceLabel(1, en), balanceLabel(-1, en), balanceLabel(0, en)]).toEqual([
      "Owed",
      "You owe",
      "Settled",
    ]);
  });
});
