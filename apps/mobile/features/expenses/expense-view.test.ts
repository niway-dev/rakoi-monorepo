import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import {
  assignedHint,
  debtLabel,
  debtsByCurrency,
  expenseCurrency,
  expenseShares,
  expenseTotalsByCurrency,
  extrasSentence,
  formatCurrencyAmounts,
  memberCurrencyBalances,
  memberPaidAndShare,
  myShare,
  paidBySentence,
  paymentsSentence,
  payableForDebt,
  payerLabel,
  pendingForDebt,
  pendingPayments,
  settleHint,
  settleTitle,
  spendingByExpense,
} from "./expense-view";
import type { BalancesData, ExpenseRow, SettlementRow } from "./types";

const names = { a: "Tú", d: "Diego", l: "Lucía", m: "Mateo" };
const namesEn = { a: "You", d: "Diego", l: "Lucía", m: "Mateo" };
const split = (memberId: string, amount: number, extraAmount = 0) => ({
  memberId,
  displayName: memberId,
  amount,
  extraAmount,
});
const dinner: ExpenseRow = {
  id: "e1",
  description: "Cena en San Blas",
  amount: 21800,
  splitType: "extras",
  createdAt: "2026-12-30T12:00:00.000Z",
  paidBy: [{ memberId: "l", displayName: "Lucía Torres", amount: 21800 }],
  splits: [split("a", 4500), split("d", 8300, 3800), split("l", 4500), split("m", 4500)],
};
const taxi: ExpenseRow = {
  ...dinner,
  id: "e2",
  description: "Taxi",
  amount: 48000,
  splits: [split("a", 13500)],
};
const debt = { fromMemberId: "m", fromName: "Mateo", toMemberId: "a", toName: "A", amount: 32300 };

const balancesLike = (overrides: Partial<BalancesData> = {}): BalancesData => ({
  currentMemberId: "a",
  currencyCode: "PEN",
  totalExpenses: 0,
  expenses: [],
  memberBreakdown: [],
  simplifiedDebts: [],
  settlements: [],
  ...overrides,
});

describe("expense shares", () => {
  it("finds your part, or zero when you are not in the split", () => {
    expect(myShare(dinner, "a")).toBe(4500);
    expect(myShare(dinner, "x")).toBe(0);
  });

  it("puts you first and measures each part against the total", () => {
    const shares = expenseShares(dinner, "l");
    expect(shares.map((s) => s.memberId)).toEqual(["l", "a", "d", "m"]);
    expect(shares[2]).toMatchObject({ amount: 8300, extra: 3800 });
    expect(shares[2]!.ratio).toBeCloseTo(0.381, 3);
  });

  it("names whoever paid", () => {
    expect(payerLabel(dinner, names, es)).toBe("Lucía");
    expect(payerLabel(dinner, namesEn, en)).toBe("Lucía");
  });

  it("says who paid as a sentence, with you first", () => {
    const paidBy = (...ids: string[]) =>
      ids.map((memberId) => ({ memberId, displayName: memberId, amount: 1 }));
    expect(paidBySentence(dinner.paidBy, names, "a", es)).toBe("Pagó Lucía");
    expect(paidBySentence(paidBy("a"), names, "a", es)).toBe("Pagaste tú");
    expect(paidBySentence(paidBy("l", "d"), names, "a", es)).toBe("Pagaron Lucía y Diego");
    expect(paidBySentence(paidBy("l", "a"), names, "a", es)).toBe("Pagaron tú y Lucía");
    expect(paidBySentence(paidBy("l", "a", "d"), names, "a", es)).toBe("Pagaron tú y 2 más");
  });

  it("tells who paid in English by member id, not by the display name", () => {
    const paidBy = (...ids: string[]) =>
      ids.map((memberId) => ({ memberId, displayName: memberId, amount: 1 }));
    expect(paidBySentence(dinner.paidBy, namesEn, "a", en)).toBe("Lucía paid");
    expect(paidBySentence(paidBy("a"), namesEn, "a", en)).toBe("You paid");
    expect(paidBySentence(paidBy("l", "d"), namesEn, "a", en)).toBe("Lucía and Diego paid");
    expect(paidBySentence(paidBy("l", "a"), namesEn, "a", en)).toBe("You and Lucía paid");
    expect(paidBySentence(paidBy("l", "a", "d"), namesEn, "a", en)).toBe("You and 2 more paid");
  });

  it("falls back to the stored name for a member who left", () => {
    expect(payerLabel(dinner, {}, es)).toBe("Lucía Torres");
    expect(payerLabel(dinner, {}, en)).toBe("Lucía Torres");
  });
});

describe("expense currency", () => {
  it("uses the expense currency and falls back to the group currency", () => {
    expect(expenseCurrency({ currencyCode: "USD" }, "PEN")).toBe("USD");
    expect(expenseCurrency({}, "PEN")).toBe("PEN");
  });
});

describe("debtsByCurrency", () => {
  it("returns one debt per currency from the per-currency fields", () => {
    const data = balancesLike({
      simplifiedDebts: [
        {
          fromMemberId: "m",
          fromName: "Mateo",
          toMemberId: "a",
          toName: "A",
          amount: 99999,
        },
      ],
      simplifiedDebtsByCurrency: [
        {
          fromMemberId: "m",
          fromName: "Mateo",
          toMemberId: "a",
          toName: "A",
          currency: "PEN",
          amountMinor: 18540,
        },
        {
          fromMemberId: "m",
          fromName: "Mateo",
          toMemberId: "a",
          toName: "A",
          currency: "USD",
          amountMinor: 2215,
        },
      ],
    });
    expect(debtsByCurrency(data, "PEN")).toEqual([
      {
        fromMemberId: "m",
        fromName: "Mateo",
        toMemberId: "a",
        toName: "A",
        currency: "PEN",
        amount: 18540,
      },
      {
        fromMemberId: "m",
        fromName: "Mateo",
        toMemberId: "a",
        toName: "A",
        currency: "USD",
        amount: 2215,
      },
    ]);
  });

  it("keeps rendering the legacy debts in the group currency when the new field is absent", () => {
    const data = balancesLike({
      simplifiedDebts: [
        { fromMemberId: "m", fromName: "Mateo", toMemberId: "a", toName: "A", amount: 32300 },
      ],
    });
    expect(debtsByCurrency(data, "PEN")).toEqual([
      {
        fromMemberId: "m",
        fromName: "Mateo",
        toMemberId: "a",
        toName: "A",
        currency: "PEN",
        amount: 32300,
      },
    ]);
  });
});

describe("memberCurrencyBalances", () => {
  it("lists each currency of a member, the group currency first, and leaves out zeros", () => {
    const data = {
      memberBreakdown: [
        {
          memberId: "a",
          displayName: "A",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 9999,
        },
      ],
      balancesByCurrency: [
        { memberId: "a", currency: "USD", amountMinor: 1000 },
        { memberId: "a", currency: "PEN", amountMinor: 500 },
        { memberId: "a", currency: "JPY", amountMinor: 0 },
        { memberId: "b", currency: "PEN", amountMinor: 200 },
      ],
    } as unknown as BalancesData;
    expect(memberCurrencyBalances(data, "a", "PEN")).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
  });

  it("falls back to the legacy member balance in the group currency", () => {
    const data = balancesLike({
      memberBreakdown: [
        {
          memberId: "a",
          displayName: "A",
          isOffline: false,
          totalPaid: 0,
          totalOwed: 0,
          balance: 36500,
        },
      ],
    });
    expect(memberCurrencyBalances(data, "a", "PEN")).toEqual([
      { currency: "PEN", amountMinor: 36500 },
    ]);
  });

  it("shows zero in the group currency when every per-currency balance is zero", () => {
    const data = balancesLike({ balancesByCurrency: [] });
    expect(memberCurrencyBalances(data, "a", "PEN")).toEqual([{ currency: "PEN", amountMinor: 0 }]);
  });
});

describe("memberPaidAndShare", () => {
  const member = {
    memberId: "a",
    displayName: "A",
    isOffline: false,
    totalPaid: 99999,
    totalOwed: 99999,
    balance: 0,
  };

  it("sums what a member paid and their share inside each expense currency", () => {
    const data = balancesLike({
      memberBreakdown: [member],
      expenses: [
        {
          ...dinner,
          currencyCode: "PEN",
          amount: 12000,
          paidBy: [{ memberId: "a", displayName: "A", amount: 12000 }],
          splits: [split("a", 6000), split("l", 6000)],
        },
        {
          ...dinner,
          id: "e5",
          currencyCode: "JPY",
          amount: 1500,
          paidBy: [{ memberId: "l", displayName: "L", amount: 1500 }],
          splits: [split("a", 750), split("l", 750)],
        },
        {
          ...dinner,
          id: "e4",
          currencyCode: "USD",
          amount: 2000,
          paidBy: [{ memberId: "a", displayName: "A", amount: 2000 }],
          splits: [split("a", 1000), split("l", 1000)],
        },
        {
          ...dinner,
          id: "e6",
          currencyCode: "EUR",
          amount: 1000,
          paidBy: [{ memberId: "l", displayName: "L", amount: 1000 }],
          splits: [split("l", 1000)],
        },
      ],
    });
    expect(memberPaidAndShare(data, "a", "PEN")).toEqual([
      { currency: "PEN", paid: 12000, share: 6000 },
      { currency: "JPY", paid: 0, share: 750 },
      { currency: "USD", paid: 2000, share: 1000 },
    ]);
  });

  it("falls back to the legacy member totals when expenses carry no currency", () => {
    const data = balancesLike({
      memberBreakdown: [{ ...member, totalPaid: 6000, totalOwed: 4500 }],
      expenses: [dinner],
    });
    expect(memberPaidAndShare(data, "a", "PEN")).toEqual([
      { currency: "PEN", paid: 6000, share: 4500 },
    ]);
  });

  it("shows zero in the group currency when there are no expenses", () => {
    const data = balancesLike({
      memberBreakdown: [{ ...member, totalPaid: 0, totalOwed: 0 }],
      expenses: [],
    });
    expect(memberPaidAndShare(data, "a", "JPY")).toEqual([{ currency: "JPY", paid: 0, share: 0 }]);
  });
});

describe("expenseTotalsByCurrency", () => {
  it("uses the per-currency totals when present and formats JPY without decimals", () => {
    const totals = expenseTotalsByCurrency(
      [
        { currency: "USD", amountMinor: 2000 },
        { currency: "JPY", amountMinor: 1500 },
        { currency: "PEN", amountMinor: 1000 },
      ],
      "PEN",
      99999,
    );
    expect(totals).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "JPY", amountMinor: 1500 },
      { currency: "USD", amountMinor: 2000 },
    ]);
    expect(formatCurrencyAmounts(totals)).toBe("S/ 10.00 + ¥ 1,500 + US$ 20.00");
  });

  it("falls back to the legacy total in the group currency", () => {
    const totals = expenseTotalsByCurrency(undefined, "PEN", 5000);
    expect(totals).toEqual([{ currency: "PEN", amountMinor: 5000 }]);
    expect(formatCurrencyAmounts(totals)).toBe("S/ 50.00");
  });

  it("shows zero in the group currency when there are no expenses", () => {
    expect(expenseTotalsByCurrency([], "PEN", 9999)).toEqual([{ currency: "PEN", amountMinor: 0 }]);
  });
});

describe("spendingByExpense", () => {
  it("orders your parts from largest to smallest and skips expenses you are not in", () => {
    const rows = spendingByExpense([dinner, taxi, { ...taxi, id: "e3", splits: [] }], "a", "PEN");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.currency).toBe("PEN");
    expect(rows[0]!.total).toBe(18000);
    expect(rows[0]!.items.map((r) => [r.id, r.amount, r.ratio])).toEqual([
      ["e2", 13500, 0.75],
      ["e1", 4500, 0.25],
    ]);
  });

  it("calculates totals and percentages inside one currency", () => {
    const usdDinner = {
      ...dinner,
      id: "e4",
      amount: 1000,
      currencyCode: "USD",
      splits: [split("a", 1000)],
    };
    const yenTaxi = {
      ...taxi,
      id: "e5",
      amount: 1500,
      currencyCode: "JPY",
      splits: [split("a", 1500)],
    };
    const rows = spendingByExpense([dinner, usdDinner, yenTaxi], "a", "PEN");
    expect(rows.map((r) => [r.currency, r.total])).toEqual([
      ["PEN", 4500],
      ["JPY", 1500],
      ["USD", 1000],
    ]);
    expect(rows.map((r) => r.items.map((i) => [i.id, i.ratio]))).toEqual([
      [["e1", 1]],
      [["e5", 1]],
      [["e4", 1]],
    ]);
    expect(
      formatCurrencyAmounts(rows.map((r) => ({ currency: r.currency, amountMinor: r.total }))),
    ).toBe("S/ 45.00 + ¥ 1,500 + US$ 10.00");
  });
});

describe("extrasSentence", () => {
  it("explains the extras and the shared rest", () => {
    expect(
      extrasSentence({
        total: 21800,
        extras: { d: 3800 },
        count: 4,
        names,
        currentMemberId: "a",
        currency: "PEN",
        t: es,
      }),
    ).toBe("Diego pidió S/ 38.00 más. Los otros S/ 180.00 van entre 4.");
    expect(
      extrasSentence({
        total: 21800,
        extras: { a: 3800 },
        count: 4,
        names,
        currentMemberId: "a",
        currency: "PEN",
        t: es,
      }),
    ).toBe("Pediste S/ 38.00 más. Los otros S/ 180.00 van entre 4.");
    expect(
      extrasSentence({
        total: 20000,
        extras: { d: 3000, m: 1000 },
        count: 4,
        names,
        currentMemberId: "a",
        currency: "PEN",
        t: es,
      }),
    ).toBe("Hay S/ 40.00 en extras. Los otros S/ 160.00 van entre 4.");
  });

  it("explains the extras in English by member id", () => {
    expect(
      extrasSentence({
        total: 21800,
        extras: { d: 3800 },
        count: 4,
        names: namesEn,
        currentMemberId: "a",
        currency: "PEN",
        t: en,
      }),
    ).toBe("Diego added S/ 38.00 extra. The other S/ 180.00 is split between 4.");
    expect(
      extrasSentence({
        total: 21800,
        extras: { a: 3800 },
        count: 4,
        names: namesEn,
        currentMemberId: "a",
        currency: "PEN",
        t: en,
      }),
    ).toBe("You added S/ 38.00 extra. The other S/ 180.00 is split between 4.");
    expect(
      extrasSentence({
        total: 20000,
        extras: { d: 3000, m: 1000 },
        count: 4,
        names: namesEn,
        currentMemberId: "a",
        currency: "PEN",
        t: en,
      }),
    ).toBe("There is S/ 40.00 in extras. The other S/ 160.00 is split between 4.");
  });

  it("asks for the total instead of showing a negative rest", () => {
    expect(
      extrasSentence({
        total: 0,
        extras: { d: 3800 },
        count: 4,
        names,
        currentMemberId: "a",
        currency: "PEN",
        t: es,
      }),
    ).toBe("Diego pidió S/ 38.00 más. Falta el total del gasto.");
    expect(
      extrasSentence({
        total: 0,
        extras: { d: 3800 },
        count: 4,
        names: namesEn,
        currentMemberId: "a",
        currency: "PEN",
        t: en,
      }),
    ).toBe("Diego added S/ 38.00 extra. The expense total is missing.");
  });

  it("invites to add one when there are none", () => {
    expect(
      extrasSentence({
        total: 1000,
        extras: {},
        count: 4,
        names,
        currentMemberId: "a",
        currency: "PEN",
        t: es,
      }),
    ).toBe("Suma lo que alguien pidió de más. El resto se divide entre 4.");
    expect(
      extrasSentence({
        total: 1000,
        extras: {},
        count: 4,
        names: namesEn,
        currentMemberId: "a",
        currency: "PEN",
        t: en,
      }),
    ).toBe("Add what someone ordered extra. The rest is split between 4.");
  });
});

describe("assignedHint", () => {
  it("says how far the typed amounts are from the total", () => {
    expect(assignedHint(0, 0, "PEN", es)).toBe("Escribe cuánto le toca a cada uno.");
    expect(assignedHint(1, 10000, "PEN", es)).toBe("Faltan S/ 0.01 por asignar.");
    expect(assignedHint(-1000, 10000, "PEN", es)).toBe("Te pasaste por S/ 10.00.");
    expect(assignedHint(0, 10000, "PEN", es)).toBe("Cuadra exacto.");
  });

  it("says it in English", () => {
    expect(assignedHint(0, 0, "PEN", en)).toBe("Enter how much each person gets.");
    expect(assignedHint(1, 10000, "PEN", en)).toBe("S/ 0.01 is left to assign.");
    expect(assignedHint(-1000, 10000, "PEN", en)).toBe("You are over by S/ 10.00.");
    expect(assignedHint(0, 10000, "PEN", en)).toBe("Matches exactly.");
  });
});

describe("debts", () => {
  it("speaks from your side", () => {
    expect(debtLabel(debt, names, "a", es)).toBe("Mateo a ti");
    expect(debtLabel({ ...debt, fromMemberId: "a", toMemberId: "d" }, names, "a", es)).toBe(
      "Tú a Diego",
    );
    expect(debtLabel({ ...debt, fromMemberId: "l", toMemberId: "d" }, names, "a", es)).toBe(
      "Lucía a Diego",
    );
    expect(settleTitle(debt, names, "a", es)).toBe("Mateo te paga");
    expect(settleTitle({ ...debt, fromMemberId: "a", toMemberId: "d" }, names, "a", es)).toBe(
      "Le pagas a Diego",
    );
  });

  it("speaks from your side in English by member id", () => {
    expect(debtLabel(debt, namesEn, "a", en)).toBe("Mateo to you");
    expect(debtLabel({ ...debt, fromMemberId: "a", toMemberId: "d" }, namesEn, "a", en)).toBe(
      "You to Diego",
    );
    expect(debtLabel({ ...debt, fromMemberId: "l", toMemberId: "d" }, namesEn, "a", en)).toBe(
      "Lucía to Diego",
    );
    expect(settleTitle(debt, namesEn, "a", en)).toBe("Mateo pays you");
    expect(settleTitle({ ...debt, fromMemberId: "a", toMemberId: "d" }, namesEn, "a", en)).toBe(
      "You pay Diego",
    );
  });

  it("explains why less than the debt can be registered", () => {
    const base = {
      debt,
      pending: 0,
      payable: 32300,
      creditorIsOffline: false,
      names,
      currency: "PEN",
      t: es,
    };
    const hint = (over: Partial<typeof base>) => settleHint({ ...base, ...over });
    expect(hint({})).toBeNull();
    expect(hint({ pending: 5000, payable: 27300 })).toBe("S/ 50.00 ya esperan confirmación.");
    expect(hint({ payable: 10000 })).toBe(
      "La deuda creció después del último pago. Registra primero hasta S/ 100.00 y luego el resto.",
    );
  });

  it("explains it in English", () => {
    const base = {
      debt,
      pending: 0,
      payable: 32300,
      creditorIsOffline: false,
      names: namesEn,
      currency: "PEN",
      t: en,
    };
    const hint = (over: Partial<typeof base>) => settleHint({ ...base, ...over });
    expect(hint({})).toBeNull();
    expect(hint({ pending: 5000, payable: 27300 })).toBe(
      "S/ 50.00 is already waiting for confirmation.",
    );
    expect(hint({ payable: 10000 })).toBe(
      "The debt grew after the last payment. Record up to S/ 100.00 first, then the rest.",
    );
  });

  it("warns that someone without an account cannot confirm your payment", () => {
    const toDiego = { ...debt, fromMemberId: "a", toMemberId: "d" };
    expect(
      settleHint({
        debt: toDiego,
        pending: 0,
        payable: 32300,
        creditorIsOffline: true,
        names,
        currency: "PEN",
        t: es,
      }),
    ).toBe(
      "Diego todavía no tiene cuenta. El pago quedará por confirmar hasta que entre al grupo.",
    );
    expect(
      settleHint({
        debt: toDiego,
        pending: 0,
        payable: 32300,
        creditorIsOffline: true,
        names: namesEn,
        currency: "PEN",
        t: en,
      }),
    ).toBe(
      "Diego does not have an account yet. The payment will wait for confirmation until they join the group.",
    );
  });

  it("counts the payments left", () => {
    expect(paymentsSentence(0, es)).toBe("Todos están a mano.");
    expect(paymentsSentence(1, es)).toBe("Un pago y quedan a mano.");
    expect(paymentsSentence(3, es)).toBe("Tres pagos y quedan a mano.");
    expect(paymentsSentence(14, es)).toBe("14 pagos y quedan a mano.");
  });

  it("counts the payments left in English", () => {
    expect(paymentsSentence(0, en)).toBe("Everyone is settled.");
    expect(paymentsSentence(1, en)).toBe("One payment and everyone is settled.");
    expect(paymentsSentence(3, en)).toBe("Three payments and everyone is settled.");
    expect(paymentsSentence(14, en)).toBe("14 payments and everyone is settled.");
  });
});

describe("payments waiting for confirmation", () => {
  const payment = (id: string, status: string, submittedBy: string, amount = 5000) => ({
    id,
    amount,
    method: "yape",
    status,
    submittedBy,
    submitterName: "Lucía Torres",
    note: null,
    createdAt: "2026-12-30T12:00:00.000Z",
  });
  const settlement: SettlementRow = {
    id: "s1",
    debtorId: "l",
    debtorName: "Lucía Torres",
    creditorId: "a",
    creditorName: "Andrea",
    originalAmount: 9200,
    remainingAmount: 9200,
    status: "pending",
    fromCurrency: null,
    payments: [
      payment("p1", "payment_submitted", "l"),
      payment("p2", "confirmed", "l"),
      payment("p3", "disputed", "l"),
    ],
  };
  const balances = {
    currentMemberId: "a",
    currencyCode: "PEN",
    settlements: [
      settlement,
      {
        ...settlement,
        id: "s2",
        debtorId: "a",
        creditorId: "d",
        payments: [payment("p4", "payment_submitted", "a")],
      },
    ],
  } as unknown as BalancesData;

  it("lists only what someone says they paid you", () => {
    expect(pendingPayments(balances, { id: "g1", name: "Viaje a Cusco" })).toEqual([
      {
        id: "p1",
        groupId: "g1",
        groupName: "Viaje a Cusco",
        from: "Lucía Torres",
        amount: 5000,
        currency: "PEN",
        method: "yape",
        createdAt: "2026-12-30T12:00:00.000Z",
      },
    ]);
  });

  const lucia = { ...debt, fromMemberId: "l" };

  it("adds up what a debt already has in transit", () => {
    expect(pendingForDebt(lucia, [settlement], "PEN")).toBe(5000);
    expect(pendingForDebt(debt, [settlement], "PEN")).toBe(0);
  });

  it("leaves out payments in another currency", () => {
    const dollars = { ...settlement, id: "s3", fromCurrency: "USD" };
    expect(pendingForDebt(lucia, [settlement, dollars], "PEN")).toBe(5000);
    expect(payableForDebt({ ...lucia, amount: 9200 }, [dollars], "PEN")).toBe(9200);
  });

  it("does not treat a legacy null-currency payment as a foreign debt's payment", () => {
    const legacyPesos = { ...settlement, id: "s1", fromCurrency: null };
    const dollars = { ...settlement, id: "s2", fromCurrency: "USD" };
    expect(pendingForDebt(lucia, [legacyPesos, dollars], "USD", "PEN")).toBe(5000);
    expect(pendingForDebt(lucia, [legacyPesos], "USD", "PEN")).toBe(0);
    expect(payableForDebt({ ...lucia, amount: 9200 }, [legacyPesos], "USD", "PEN")).toBe(9200);
  });

  it("lets you pay a debt minus what waits for confirmation", () => {
    expect(payableForDebt({ ...lucia, amount: 9200 }, [settlement], "PEN")).toBe(4200);
    expect(payableForDebt({ ...lucia, amount: 5000 }, [settlement], "PEN")).toBe(0);
    expect(payableForDebt({ ...lucia, amount: 9200 }, [], "PEN")).toBe(9200);
  });

  it("stops at the open settlement when the debt grew after it", () => {
    // The API takes payments against the open settlement until it is settled.
    expect(payableForDebt({ ...lucia, amount: 15000 }, [settlement], "PEN")).toBe(4200);
    const settled = { ...settlement, status: "settled", remainingAmount: 0, payments: [] };
    expect(payableForDebt({ ...lucia, amount: 15000 }, [settled], "PEN")).toBe(15000);
  });
});
