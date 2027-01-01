import { describe, expect, it } from "vitest";
import { buildSettleUp } from "../settle-model";
import { balances, debt, expense, payment, settlement } from "./fixtures";

const build = (overrides: Parameters<typeof balances>[0]) =>
  buildSettleUp(balances(overrides), { currentMemberId: "me", groupCurrency: "PEN" });

describe("buildSettleUp debts", () => {
  it("puts my debts first and the group currency before the others", () => {
    const { debts } = build({
      simplifiedDebtsByCurrency: [
        debt("lucia", "diego", 8000, "USD"),
        debt("mateo", "me", 4000, "USD"),
        debt("lucia", "diego", 1000),
        debt("me", "diego", 2000),
      ],
    });

    expect(debts!.map((d) => [d.fromId, d.toId, d.currency, d.role])).toEqual([
      ["me", "diego", "PEN", "debtor"],
      ["mateo", "me", "USD", "creditor"],
      ["lucia", "diego", "PEN", null],
      ["lucia", "diego", "USD", null],
    ]);
  });

  // The legacy list adds currencies together.
  it("uses the legacy debts only when everything is in the group currency", () => {
    const legacy = [{ ...debt("mateo", "me", 0), amount: 32300 }];
    const same = build({ simplifiedDebtsByCurrency: undefined, simplifiedDebts: legacy });
    expect(same.debts!.map((d) => [d.currency, d.amountMinor])).toEqual([["PEN", 32300]]);

    const mixed = build({
      simplifiedDebtsByCurrency: undefined,
      simplifiedDebts: legacy,
      expenses: [expense({ currencyCode: "USD" })],
    });
    expect(mixed.debts).toBeNull();
  });
});

describe("buildSettleUp what can be recorded", () => {
  const owedToMe = [debt("mateo", "me", 32300)];

  it("is the whole debt when nothing is open", () => {
    const [row] = build({ simplifiedDebtsByCurrency: owedToMe }).debts!;
    expect(row).toMatchObject({ recordableMinor: 32300, pendingMinor: 0, limited: false });
  });

  it("leaves out what is waiting to be confirmed", () => {
    const [row] = build({
      simplifiedDebtsByCurrency: owedToMe,
      settlements: [settlement("s1", "mateo", "me", { payments: [payment("p1")] })],
    }).debts!;
    expect(row).toMatchObject({ recordableMinor: 27300, pendingMinor: 5000 });
  });

  // The server books a payment on the open record of the pair and refuses more
  // than what is left on it.
  it("is capped by an older open record that is smaller than the debt", () => {
    const [row] = build({
      simplifiedDebtsByCurrency: owedToMe,
      settlements: [
        settlement("s1", "mateo", "me", {
          originalAmount: 10000,
          remainingAmount: 4000,
          status: "partially_paid",
        }),
      ],
    }).debts!;
    expect(row).toMatchObject({ recordableMinor: 4000, limited: true });
  });

  it("ignores records of another currency, pair or direction, and closed ones", () => {
    const [row] = build({
      simplifiedDebtsByCurrency: owedToMe,
      settlements: [
        settlement("usd", "mateo", "me", { fromCurrency: "USD", payments: [payment("p1")] }),
        settlement("other", "diego", "me", { remainingAmount: 1 }),
        settlement("reverse", "me", "mateo", { remainingAmount: 1 }),
        settlement("closed", "mateo", "me", { remainingAmount: 0, status: "settled" }),
      ],
    }).debts!;
    expect(row).toMatchObject({ recordableMinor: 32300, pendingMinor: 0, limited: false });
  });

  // Records made before currencies existed are in the group's.
  it("counts a record without a currency as the group's", () => {
    const [row] = build({
      simplifiedDebtsByCurrency: owedToMe,
      settlements: [
        settlement("s1", "mateo", "me", { fromCurrency: null, payments: [payment("p1")] }),
      ],
    }).debts!;
    expect(row).toMatchObject({ pendingMinor: 5000 });
  });

  it("is nothing while my own payment is waiting to be confirmed", () => {
    const [row] = build({
      simplifiedDebtsByCurrency: [debt("me", "diego", 9000)],
      settlements: [
        settlement("s1", "me", "diego", { payments: [payment("p1", { submittedBy: "me" })] }),
      ],
    }).debts!;
    expect(row).toMatchObject({ recordableMinor: 0, pendingMinor: 5000 });
  });

  it("is nothing on a debt between two other people", () => {
    const [row] = build({ simplifiedDebtsByCurrency: [debt("lucia", "diego", 9000)] }).debts!;
    expect(row).toMatchObject({ role: null, recordableMinor: 0 });
  });
});

describe("buildSettleUp payments", () => {
  const settlements = [
    settlement("s1", "mateo", "me", {
      fromCurrency: "USD",
      payments: [
        payment("old", { status: "confirmed", createdAt: "2026-12-01T17:00:00.000Z" }),
        payment("new"),
      ],
    }),
    settlement("s2", "me", "diego", {
      fromCurrency: null,
      payments: [payment("mine", { submittedBy: "me", createdAt: "2026-12-15T17:00:00.000Z" })],
    }),
  ];

  it("asks me to confirm only what was paid to me, in its own currency", () => {
    const { awaitingMe } = build({ settlements });
    expect(awaitingMe.map((p) => [p.id, p.currency, p.debtorId])).toEqual([
      ["new", "USD", "mateo"],
    ]);
  });

  it("lists every payment, newest first, each in its currency", () => {
    const { history } = build({ settlements });
    expect(history.map((p) => [p.id, p.currency])).toEqual([
      ["new", "USD"],
      ["mine", "PEN"],
      ["old", "USD"],
    ]);
  });
});
