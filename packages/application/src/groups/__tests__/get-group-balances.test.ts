import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { getGroupBalances } from "../get-group-balances";
import {
  MemberRepo,
  GroupRepo,
  ExpenseRepo,
  BalanceRepo,
  SettlementRepo,
  PaymentRepo,
} from "../../services";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockBalanceRepo,
  mockExpenseRepo,
  mockSettlementRepo,
  mockPaymentRepo,
} from "../../__tests__/mocks/repos";
import { makeGroup, makeMember, makeMemberBalance } from "@rakoi/domain/testing";
import { GroupNotFound, NotMember, InternalError } from "../../errors";

const groupId = "g1";
const userId = "u1";
const membershipId = "m1";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
    balance?: ReturnType<typeof mockBalanceRepo>;
    expense?: ReturnType<typeof mockExpenseRepo>;
    settlement?: ReturnType<typeof mockSettlementRepo>;
    payment?: ReturnType<typeof mockPaymentRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const balance = overrides.balance ?? mockBalanceRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  const settlement = overrides.settlement ?? mockSettlementRepo();
  const payment = overrides.payment ?? mockPaymentRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(BalanceRepo, balance),
      Layer.succeed(ExpenseRepo, expense),
      Layer.succeed(SettlementRepo, settlement),
      Layer.succeed(PaymentRepo, payment),
    ),
    group,
    member,
    balance,
    expense,
    settlement,
    payment,
  };
}

function run<T, E>(
  effect: Effect.Effect<
    T,
    E,
    MemberRepo | GroupRepo | ExpenseRepo | BalanceRepo | SettlementRepo | PaymentRepo
  >,
  layer = makeLayer().layer,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

const defaultMembership = makeMember({ id: membershipId, groupId, userId });
const defaultGroup = makeGroup({ id: groupId, currencyCode: "PEN" });
const defaultMembers = [
  { memberId: "m1", userId: null, displayName: "Alice", isOffline: false },
  { memberId: "m2", userId: null, displayName: "Bob", isOffline: false },
];
const defaultBalances = {
  m1: makeMemberBalance({ totalPaid: 1000, totalOwed: 500, balance: 500 }),
  m2: makeMemberBalance({ totalPaid: 0, totalOwed: 500, balance: -500 }),
};

function setupDefaults(overrides: ReturnType<typeof makeLayer>) {
  vi.mocked(overrides.member.verifyActiveMembership).mockResolvedValue(defaultMembership);
  vi.mocked(overrides.group.findById).mockResolvedValue(defaultGroup);
  vi.mocked(overrides.expense.findByGroupId).mockResolvedValue([]);
  vi.mocked(overrides.expense.getPayersForExpenses).mockResolvedValue([]);
  vi.mocked(overrides.expense.getSplitsForExpenses).mockResolvedValue([]);
  vi.mocked(overrides.member.getActiveMembers).mockResolvedValue(defaultMembers);
  vi.mocked(overrides.balance.getAllMemberBalances).mockResolvedValue(defaultBalances);
  vi.mocked(overrides.settlement.findByGroupId).mockResolvedValue([]);
}

describe("getGroupBalances", () => {
  it("fails with NotMember when user has no active membership", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(getGroupBalances(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      NotMember,
    );
  });

  it("fails with GroupNotFound when group does not exist", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockResolvedValue(defaultMembership);
    vi.mocked(overrides.group.findById).mockResolvedValue(null);

    await expect(run(getGroupBalances(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      GroupNotFound,
    );
  });

  it("fails with InternalError when verifyActiveMembership throws", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockRejectedValue(new Error("db error"));

    await expect(run(getGroupBalances(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });

  it("returns empty expenses and settlements for a group with no data", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    vi.mocked(overrides.balance.getAllMemberBalances).mockResolvedValue({
      m1: makeMemberBalance({ balance: 0 }),
      m2: makeMemberBalance({ balance: 0 }),
    });

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    expect(result.expenses).toEqual([]);
    expect(result.settlements).toEqual([]);
    expect(result.totalExpenses).toBe(0);
    expect(result.currentMemberId).toBe(membershipId);
    expect(result.currencyCode).toBe("PEN");
  });

  it("returns expenses with payers and splits", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    const expense = {
      id: "e1",
      description: "Dinner",
      amount: 1000,
      splitType: "even",
      createdAt: new Date("2024-01-01"),
    };
    vi.mocked(overrides.expense.findByGroupId).mockResolvedValue([expense as any]);
    vi.mocked(overrides.expense.getPayersForExpenses).mockResolvedValue([
      { expenseId: "e1", memberId: "m1", displayName: "Alice", amount: 1000 },
    ]);
    vi.mocked(overrides.expense.getSplitsForExpenses).mockResolvedValue([
      { expenseId: "e1", memberId: "m1", displayName: "Alice", amount: 500, extraAmount: 0 },
      { expenseId: "e1", memberId: "m2", displayName: "Bob", amount: 500, extraAmount: 0 },
    ]);

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    expect(result.expenses).toHaveLength(1);
    expect(result.expenses[0]).toMatchObject({ id: "e1", description: "Dinner", amount: 1000 });
    expect(result.expenses[0]!.paidBy).toHaveLength(1);
    expect(result.expenses[0]!.splits).toHaveLength(2);
    expect(result.totalExpenses).toBe(1000);
  });

  it("returns member breakdown with balances", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    expect(result.memberBreakdown).toHaveLength(2);
    expect(result.memberBreakdown[0]).toMatchObject({
      memberId: "m1",
      displayName: "Alice",
      totalPaid: 1000,
      balance: 500,
    });
    expect(result.memberBreakdown[1]).toMatchObject({ memberId: "m2", balance: -500 });
  });

  it("returns settlements with payments", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    vi.mocked(overrides.settlement.findByGroupId).mockResolvedValue([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 500,
        remainingAmount: 500,
        status: "pending",
        createdAt: new Date("2024-01-02"),
        deletedAt: null,
        groupId,
        overpaymentAmount: 0,
        billingPeriodId: null,
        fromCurrency: null,
        toCurrency: null,
        rate: null,
        rateSource: null,
        updatedAt: new Date(),
        resolvedAt: null,
      },
    ]);
    vi.mocked(overrides.payment.findBySettlementId).mockResolvedValue([]);

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    expect(result.settlements).toHaveLength(1);
    expect(result.settlements[0]).toMatchObject({
      id: "s1",
      debtorId: "m2",
      debtorName: "Bob",
      creditorId: "m1",
      creditorName: "Alice",
      status: "pending",
    });
  });

  it("excludes soft-deleted settlements", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    vi.mocked(overrides.settlement.findByGroupId).mockResolvedValue([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 500,
        remainingAmount: 500,
        status: "pending",
        createdAt: new Date("2024-01-02"),
        deletedAt: new Date("2024-02-01"),
        groupId,
        overpaymentAmount: 0,
        billingPeriodId: null,
        fromCurrency: null,
        toCurrency: null,
        rate: null,
        rateSource: null,
        updatedAt: new Date(),
        resolvedAt: null,
      },
    ]);

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    expect(result.settlements).toHaveLength(0);
  });

  it("computes simplified debts correctly", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    // m2 has -500 (owes m1 who has +500)

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    expect(result.simplifiedDebts).toHaveLength(1);
    expect(result.simplifiedDebts[0]).toMatchObject({
      fromMemberId: "m2",
      fromName: "Bob",
      toMemberId: "m1",
      toName: "Alice",
      amount: 500,
    });
  });

  it("returns settlements with payment details", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    vi.mocked(overrides.settlement.findByGroupId).mockResolvedValue([
      {
        id: "s1",
        debtorId: "m2",
        creditorId: "m1",
        originalAmount: 500,
        remainingAmount: 300,
        status: "partial",
        createdAt: new Date("2024-01-02"),
        deletedAt: null,
        groupId,
        overpaymentAmount: 0,
        billingPeriodId: null,
        fromCurrency: null,
        toCurrency: null,
        rate: null,
        rateSource: null,
        updatedAt: new Date(),
        resolvedAt: null,
      },
    ]);
    vi.mocked(overrides.payment.findBySettlementId).mockResolvedValue([
      {
        id: "p1",
        settlementId: "s1",
        amount: 200,
        method: "cash",
        status: "confirmed",
        submittedBy: "m2",
        note: null,
        disputeReason: null,
        submittedAt: new Date("2024-01-03"),
        confirmedAt: new Date("2024-01-03"),
        disputedAt: null,
        createdAt: new Date("2024-01-03"),
        updatedAt: new Date("2024-01-03"),
        deletedAt: null,
      },
    ]);

    const result = await run(getGroupBalances(groupId, userId), overrides.layer);

    const settlement = result.settlements[0];
    expect(settlement?.payments).toHaveLength(1);
    expect(settlement?.payments[0]).toMatchObject({
      id: "p1",
      amount: 200,
      method: "cash",
      status: "confirmed",
      submittedBy: "m2",
      submitterName: "Bob",
    });
  });
});
