import { describe, expect, it } from "vitest";
import { MAX_MINOR_AMOUNT } from "@rakoi/domain/money";
import { groupsContract } from "../groups.contract";
import { paymentsContract } from "../payments.contract";
import { walletContract } from "../wallet.contract";
import { recurringContract } from "../recurring.contract";
import { shareSnapshotSchema } from "../sharing.contract";

const summary = {
  id: "g1",
  name: "Viaje",
  description: null,
  currencyCode: "PEN",
  category: "trip",
  memberCount: 2,
  totalExpenses: 1000,
  expenseCount: 1,
  userBalance: 500,
  pinnedAt: null,
  importantAt: null,
  archivedAt: null,
  memberPreviews: [],
};

const detail = {
  id: "g1",
  name: "Viaje",
  description: null,
  currencyCode: "PEN",
  inviteCode: null,
  inviteMaxUses: null,
  inviteUseCount: 0,
  inviteExpiresAt: null,
  totalExpenses: 1000,
  expenseCount: 1,
  memberCount: 2,
  userBalance: 500,
  type: "standard",
  category: "trip",
  userPinnedAt: null,
};

describe("group list and detail per-currency fields", () => {
  const listOutput = groupsContract.listGroups["~orpc"].outputSchema!;
  const detailOutput = groupsContract.getGroupDetail["~orpc"].outputSchema!;
  const perCurrency = {
    balancesByCurrency: [
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 1000 },
    ],
    totalExpensesByCurrency: [
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 2000 },
    ],
  };
  const listPerCurrency = {
    userBalancesByCurrency: perCurrency.balancesByCurrency,
    totalExpensesByCurrency: perCurrency.totalExpensesByCurrency,
  };

  it("parses a group list response with both per-currency rows", () => {
    const result = listOutput.safeParse({
      data: [{ ...summary, ...listPerCurrency }],
      error: null,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.data?.[0]?.userBalancesByCurrency).toEqual(perCurrency.balancesByCurrency);
      expect(result.data.data?.[0]?.totalExpensesByCurrency).toEqual(
        perCurrency.totalExpensesByCurrency,
      );
    }
  });

  it("requires the per-currency rows in a group list response", () => {
    const result = listOutput.safeParse({ data: [summary], error: null });
    expect(result.success).toBe(false);
  });

  it("parses an old group detail response without the new fields", () => {
    const result = detailOutput.safeParse({
      data: { group: detail, members: [], currentMemberId: "m1" },
      error: null,
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.data?.group.balancesByCurrency).toBeUndefined();
  });

  it("parses a group detail response with both per-currency rows", () => {
    const result = detailOutput.safeParse({
      data: { group: { ...detail, ...perCurrency }, members: [], currentMemberId: "m1" },
      error: null,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.data?.group.balancesByCurrency).toEqual(perCurrency.balancesByCurrency);
      expect(result.data.data?.group.totalExpensesByCurrency).toEqual(
        perCurrency.totalExpensesByCurrency,
      );
    }
  });
});

describe("share snapshot schema", () => {
  const oldSnapshot = {
    group_name: "Viaje",
    currency: "PEN",
    total_expenses: 1000,
    members: [
      {
        member_id: "m1",
        display_name: "Ana",
        is_offline: false,
        total_paid: 1000,
        total_owed: 500,
        balance: 500,
      },
    ],
    settlements: [
      {
        from_member_id: "m2",
        from_name: "Beto",
        to_member_id: "m1",
        to_name: "Ana",
        amount: 500,
      },
    ],
    generated_at: "2027-01-01T00:00:00.000Z",
  };

  it("still parses a snapshot stored before the per-currency fields existed", () => {
    const parsed = shareSnapshotSchema.parse(oldSnapshot);
    expect(parsed.total_expenses).toBe(1000);
    expect(parsed.total_expenses_by_currency).toBeUndefined();
    expect(parsed.balances_by_currency).toBeUndefined();
    expect(parsed.simplified_debts_by_currency).toBeUndefined();
  });

  it("parses a snapshot with totals, member balances and debts per currency", () => {
    const parsed = shareSnapshotSchema.parse({
      ...oldSnapshot,
      total_expenses_by_currency: [
        { currency: "PEN", amountMinor: 1000 },
        { currency: "USD", amountMinor: 2000 },
      ],
      balances_by_currency: [
        { member_id: "m1", currency: "PEN", amountMinor: 500 },
        { member_id: "m1", currency: "USD", amountMinor: 1000 },
      ],
      simplified_debts_by_currency: [
        {
          from_member_id: "m2",
          from_name: "Beto",
          to_member_id: "m1",
          to_name: "Ana",
          currency: "USD",
          amountMinor: 1000,
        },
      ],
    });
    expect(parsed.total_expenses_by_currency).toHaveLength(2);
    expect(parsed.balances_by_currency).toHaveLength(2);
    expect(parsed.simplified_debts_by_currency?.[0]?.currency).toBe("USD");
  });
});

describe("settlement rows", () => {
  const output = groupsContract.getBalances["~orpc"].outputSchema!;
  const baseData = {
    currentMemberId: "m1",
    currencyCode: "PEN",
    totalExpenses: 0,
    expenses: [],
    memberBreakdown: [],
    simplifiedDebts: [],
  };
  const settlement = {
    id: "s1",
    debtorId: "m1",
    debtorName: "Ana",
    creditorId: "m2",
    creditorName: "Luis",
    originalAmount: 10000,
    remainingAmount: 10000,
    status: "pending",
    createdAt: "2027-01-01T00:00:00.000Z",
    payments: [],
  };

  it("parses an old settlement row without the cross-currency fields", () => {
    const parsed = output.safeParse({
      data: { ...baseData, settlements: [settlement] },
      error: null,
    });
    expect(parsed.success).toBe(true);
  });

  it("parses a cross settlement row with toCurrency, rate and toAmount", () => {
    const parsed = output.safeParse({
      data: {
        ...baseData,
        settlements: [
          {
            ...settlement,
            fromCurrency: "USD",
            toCurrency: "PEN",
            rate: "3.75000000",
            toAmount: 37500,
          },
        ],
      },
      error: null,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.data?.settlements[0]).toMatchObject({
        toCurrency: "PEN",
        rate: "3.75000000",
        toAmount: 37500,
      });
    }
  });
});

describe("amount input limit", () => {
  const tooLarge = MAX_MINOR_AMOUNT + 1;
  const groupId = "g1";
  const member = { memberId: "m1", amount: MAX_MINOR_AMOUNT };
  const expense = {
    groupId,
    description: "Cena",
    amount: MAX_MINOR_AMOUNT,
    payers: [member],
  };
  const settlement = {
    groupId,
    debtorId: "m1",
    creditorId: "m2",
    amount: MAX_MINOR_AMOUNT,
  };
  const payment = { groupId, settlementId: "s1", amount: MAX_MINOR_AMOUNT, method: "cash" };
  const reminder = { groupId, debtorMemberId: "m1", amount: MAX_MINOR_AMOUNT };
  const entry = {
    type: "expense",
    amount: MAX_MINOR_AMOUNT,
    currency: "PEN",
    category: "food",
    description: "Cena",
    date: "2026-01-01",
  };
  const bill = {
    name: "Luz",
    amount: MAX_MINOR_AMOUNT,
    currency: "PEN",
    category: "services",
    dueDayOfMonth: 5,
  };
  const recurringConfig = {
    groupId,
    name: "Alquiler",
    amount: MAX_MINOR_AMOUNT,
    frequency: "monthly",
    billingDay: 1,
    splitMode: "even",
    payerId: "m1",
    startDate: "2026-01-01",
  };

  const cases: [
    string,
    { safeParse: (v: unknown) => { success: boolean } },
    Record<string, unknown>,
    string,
  ][] = [
    ["createExpense.amount", groupsContract.createExpense["~orpc"].inputSchema!, expense, "amount"],
    [
      "createExpense.payers[].amount",
      groupsContract.createExpense["~orpc"].inputSchema!,
      expense,
      "payerAmount",
    ],
    [
      "createExpense.splits[].amount",
      groupsContract.createExpense["~orpc"].inputSchema!,
      expense,
      "splitAmount",
    ],
    [
      "createExpense.splits[].extraAmount",
      groupsContract.createExpense["~orpc"].inputSchema!,
      expense,
      "extraAmount",
    ],
    [
      "updateExpense.amount",
      groupsContract.updateExpense["~orpc"].inputSchema!,
      { ...expense, expenseId: "e1" },
      "amount",
    ],
    [
      "createSettlement.amount",
      groupsContract.createSettlement["~orpc"].inputSchema!,
      settlement,
      "amount",
    ],
    [
      "createSettlement.amountToMinor",
      groupsContract.createSettlement["~orpc"].inputSchema!,
      settlement,
      "amountToMinor",
    ],
    ["createPayment.amount", groupsContract.createPayment["~orpc"].inputSchema!, payment, "amount"],
    [
      "sendReminder.amount",
      paymentsContract.sendReminder["~orpc"].inputSchema!,
      reminder,
      "amount",
    ],
    ["createEntry.amount", walletContract.createEntry["~orpc"].inputSchema!, entry, "amount"],
    [
      "confirmEntry.amount",
      walletContract.confirmEntry["~orpc"].inputSchema!,
      { id: "e1", amount: MAX_MINOR_AMOUNT },
      "amount",
    ],
    [
      "updateEntry.amount",
      walletContract.updateEntry["~orpc"].inputSchema!,
      { id: "e1", amount: MAX_MINOR_AMOUNT },
      "amount",
    ],
    ["createBill.amount", walletContract.createBill["~orpc"].inputSchema!, bill, "amount"],
    [
      "updateBill.amount",
      walletContract.updateBill["~orpc"].inputSchema!,
      { id: "b1", amount: MAX_MINOR_AMOUNT },
      "amount",
    ],
    [
      "updateBillEntryOverride.amountOverride",
      walletContract.updateBillEntryOverride["~orpc"].inputSchema!,
      { id: "be1", amountOverride: MAX_MINOR_AMOUNT, note: null },
      "amountOverride",
    ],
    [
      "createRecurringConfig.amount",
      recurringContract.createRecurringConfig["~orpc"].inputSchema!,
      recurringConfig,
      "amount",
    ],
    [
      "updateRecurringConfig.amount",
      recurringContract.updateRecurringConfig["~orpc"].inputSchema!,
      { groupId, configId: "c1", amount: MAX_MINOR_AMOUNT },
      "amount",
    ],
  ];

  function withAmount(base: Record<string, unknown>, field: string, value: number) {
    if (field === "amount") return { ...base, amount: value };
    if (field === "payerAmount") return { ...base, payers: [{ memberId: "m1", amount: value }] };
    if (field === "splitAmount") {
      return { ...base, splitType: "amounts", splits: [{ memberId: "m1", amount: value }] };
    }
    if (field === "extraAmount") {
      return {
        ...base,
        splitType: "extras",
        splits: [{ memberId: "m1", amount: MAX_MINOR_AMOUNT, extraAmount: value }],
      };
    }
    return { ...base, [field]: value };
  }

  it("is the largest 32-bit integer", () => {
    expect(MAX_MINOR_AMOUNT).toBe(2_147_483_647);
  });

  it.each(cases)("%s accepts the limit and rejects one unit more", (_name, schema, base, field) => {
    expect(schema.safeParse(withAmount(base, field, MAX_MINOR_AMOUNT)).success).toBe(true);
    expect(schema.safeParse(withAmount(base, field, tooLarge)).success).toBe(false);
  });

  it.each(["splitAmount", "extraAmount"] as const)(
    "%s accepts zero and rejects negative values",
    (field) => {
      const schema = groupsContract.createExpense["~orpc"].inputSchema!;
      expect(schema.safeParse(withAmount(expense, field, 0)).success).toBe(true);
      expect(schema.safeParse(withAmount(expense, field, -1)).success).toBe(false);
    },
  );
});
