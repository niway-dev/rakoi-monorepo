import { describe, expect, it } from "vitest";
import { computeCurrencyBalances, netByCurrency } from "../currency-balances";

describe("netByCurrency", () => {
  it("nets what was paid, owed, sent and received in each currency on its own", () => {
    const net = netByCurrency(
      [
        { currency: "PEN", totalPaid: 0, totalOwed: 5000, totalSent: 1000, totalReceived: 0 },
        { currency: "USD", totalPaid: 9000, totalOwed: 3000, totalSent: 0, totalReceived: 2000 },
      ],
      "PEN",
    );

    expect(net).toEqual([
      { currency: "PEN", amountMinor: -4000 },
      { currency: "USD", amountMinor: 4000 },
    ]);
  });

  it("counts a payment with no currency of its own in the group's", () => {
    const net = netByCurrency(
      [
        { currency: "USD", totalPaid: 0, totalOwed: 5000, totalSent: 0, totalReceived: 0 },
        { currency: null, totalPaid: 0, totalOwed: 0, totalSent: 5000, totalReceived: 0 },
      ],
      "USD",
    );

    expect(net).toEqual([]);
  });

  it("omits a currency that comes to zero", () => {
    const net = netByCurrency(
      [
        { currency: "PEN", totalPaid: 100, totalOwed: 100, totalSent: 0, totalReceived: 0 },
        { currency: "USD", totalPaid: 100, totalOwed: 0, totalSent: 0, totalReceived: 0 },
      ],
      "PEN",
    );

    expect(net).toEqual([{ currency: "USD", amountMinor: 100 }]);
  });

  // The group list adds sums, the group screen walks the ledger: same answer.
  it("agrees with computeCurrencyBalances on the same ledger", () => {
    const ledger = computeCurrencyBalances(
      [
        {
          currencyCode: "PEN",
          paidBy: [{ memberId: "me", amount: 9000 }],
          splits: [
            { memberId: "me", amount: 3000 },
            { memberId: "you", amount: 6000 },
          ],
        },
        {
          currencyCode: "USD",
          paidBy: [{ memberId: "you", amount: 4000 }],
          splits: [{ memberId: "me", amount: 4000 }],
        },
      ],
      [
        {
          debtorId: "you",
          creditorId: "me",
          currency: "PEN",
          payments: [
            { amount: 2000, status: "confirmed" },
            { amount: 500, status: "payment_submitted" },
          ],
        },
      ],
    );

    const net = netByCurrency(
      [
        { currency: "PEN", totalPaid: 9000, totalOwed: 3000, totalSent: 0, totalReceived: 2000 },
        { currency: "USD", totalPaid: 0, totalOwed: 4000, totalSent: 0, totalReceived: 0 },
      ],
      "PEN",
    );

    expect(net).toEqual(
      ledger
        .filter((row) => row.memberId === "me")
        .map(({ currency, amountMinor }) => ({ currency, amountMinor })),
    );
  });
});
