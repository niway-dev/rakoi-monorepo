import { describe, expect, it } from "vitest";
import { computeCurrencyBalances, type ExpenseContribution } from "../currency-balances";

const expense = (
  currencyCode: string,
  paidBy: [string, number][],
  splits: [string, number][],
): ExpenseContribution => ({
  currencyCode,
  paidBy: paidBy.map(([memberId, amount]) => ({ memberId, amount })),
  splits: splits.map(([memberId, amount]) => ({ memberId, amount })),
});

describe("computeCurrencyBalances", () => {
  it("mono-currency: matches paid − owed and nets to zero", () => {
    const out = computeCurrencyBalances(
      [
        expense(
          "PEN",
          [["a", 1000]],
          [
            ["a", 334],
            ["b", 333],
            ["c", 333],
          ],
        ),
      ],
      [],
    );
    expect(out).toContainEqual({ memberId: "a", currency: "PEN", amountMinor: 666 });
    expect(out).toContainEqual({ memberId: "b", currency: "PEN", amountMinor: -333 });
    expect(out).toContainEqual({ memberId: "c", currency: "PEN", amountMinor: -333 });
    expect(out.reduce((s, b) => s + b.amountMinor, 0)).toBe(0);
  });

  it("omits members who net to zero", () => {
    const out = computeCurrencyBalances([expense("PEN", [["a", 500]], [["a", 500]])], []);
    expect(out).toEqual([]);
  });

  it("isolates currencies — never mixes PEN and JPY", () => {
    const out = computeCurrencyBalances(
      [
        expense(
          "PEN",
          [["a", 1000]],
          [
            ["a", 500],
            ["b", 500],
          ],
        ),
        expense(
          "JPY",
          [["b", 900]],
          [
            ["a", 300],
            ["b", 600],
          ],
        ),
      ],
      [],
    );
    const pen = out.filter((b) => b.currency === "PEN");
    const jpy = out.filter((b) => b.currency === "JPY");
    expect(pen).toContainEqual({ memberId: "a", currency: "PEN", amountMinor: 500 });
    expect(pen).toContainEqual({ memberId: "b", currency: "PEN", amountMinor: -500 });
    expect(jpy).toContainEqual({ memberId: "a", currency: "JPY", amountMinor: -300 });
    expect(jpy).toContainEqual({ memberId: "b", currency: "JPY", amountMinor: 300 });
    // per-currency invariant: each currency sums to zero
    expect(pen.reduce((s, b) => s + b.amountMinor, 0)).toBe(0);
    expect(jpy.reduce((s, b) => s + b.amountMinor, 0)).toBe(0);
  });

  it("counts only confirmed settlement payments", () => {
    const expenses = [
      expense(
        "PEN",
        [["a", 1000]],
        [
          ["a", 0],
          ["b", 1000],
        ],
      ),
    ];
    // b owes a 1000. A confirmed payment of 400 + a pending 600.
    const out = computeCurrencyBalances(expenses, [
      {
        debtorId: "b",
        creditorId: "a",
        currency: "PEN",
        payments: [
          { amount: 400, status: "confirmed" },
          { amount: 600, status: "pending" },
        ],
      },
    ]);
    // a: +1000 (paid) − 400 (received) = 600 ; b: −1000 (owed) + 400 (sent) = −600
    expect(out).toContainEqual({ memberId: "a", currency: "PEN", amountMinor: 600 });
    expect(out).toContainEqual({ memberId: "b", currency: "PEN", amountMinor: -600 });
  });

  it("cross-currency settlement (single-entry): clears only the fromCurrency debt", () => {
    // b owes a ¥10,000. b pays it in soles, but the settlement's currency is the
    // DEBT currency (JPY) and payment.amount is the JPY amount cleared
    // (amountFromMinor). The soles transferred are audit metadata — they must NOT
    // create any PEN balance (no phantom debt). Doc 05, decision 2026-08-04.
    const expenses = [expense("JPY", [["a", 10000]], [["b", 10000]])];
    const out = computeCurrencyBalances(expenses, [
      {
        debtorId: "b",
        creditorId: "a",
        currency: "JPY", // fromCurrency, not the PEN that was handed over
        payments: [{ amount: 10000, status: "confirmed" }],
      },
    ]);
    // JPY debt fully cleared → no residual balances at all, and zero PEN entries.
    expect(out).toEqual([]);
    expect(out.filter((b) => b.currency === "PEN")).toEqual([]);
  });

  it("100 USD paid as 375 PEN erases 100 USD and creates no PEN balance", () => {
    const expenses = [expense("USD", [["a", 10000]], [["b", 10000]])];
    const out = computeCurrencyBalances(expenses, [
      {
        debtorId: "b",
        creditorId: "a",
        currency: "USD",
        payments: [{ amount: 10000, status: "confirmed" }],
      },
    ]);
    expect(out).toEqual([]);
    expect(out.filter((b) => b.currency === "PEN")).toEqual([]);
  });

  it("partial cross settlement reduces the fromCurrency debt by the confirmed amount only", () => {
    // b owes a ¥10,000; confirms paying ¥4,000-worth. Remaining ¥ debt = 6,000.
    // The reduction is the confirmed fromCurrency amount — never derived from S/.
    const expenses = [expense("JPY", [["a", 10000]], [["b", 10000]])];
    const out = computeCurrencyBalances(expenses, [
      {
        debtorId: "b",
        creditorId: "a",
        currency: "JPY",
        payments: [{ amount: 4000, status: "confirmed" }],
      },
    ]);
    expect(out).toContainEqual({ memberId: "a", currency: "JPY", amountMinor: 6000 });
    expect(out).toContainEqual({ memberId: "b", currency: "JPY", amountMinor: -6000 });
    expect(out.filter((b) => b.currency === "PEN")).toEqual([]);
    // per-currency invariant holds
    expect(out.reduce((s, b) => s + b.amountMinor, 0)).toBe(0);
  });

  it("empty ledger → no balances", () => {
    expect(computeCurrencyBalances([], [])).toEqual([]);
  });
});
