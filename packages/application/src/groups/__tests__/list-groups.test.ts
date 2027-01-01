import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { listGroups } from "../list-groups";
import { GroupRepo, MemberRepo, BalanceRepo, ExpenseRepo } from "../../services";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockBalanceRepo,
  mockExpenseRepo,
} from "../../__tests__/mocks/repos";
import { makeGroup, makeMemberBalance } from "@rakoi/domain/testing";
import { InternalError } from "../../errors";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
    balance?: ReturnType<typeof mockBalanceRepo>;
    expense?: ReturnType<typeof mockExpenseRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const balance = overrides.balance ?? mockBalanceRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(BalanceRepo, balance),
      Layer.succeed(ExpenseRepo, expense),
    ),
    group,
    member,
    balance,
    expense,
  };
}

function run<T, E>(
  effect: Effect.Effect<T, E, GroupRepo | MemberRepo | BalanceRepo | ExpenseRepo>,
  layer = makeLayer().layer,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

describe("listGroups", () => {
  it("returns empty array when user has no memberships", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.getGroupIdsForUser).mockResolvedValue([]);

    const result = await run(listGroups("user-1"), overrides.layer);

    expect(result).toEqual([]);
    expect(overrides.group.findByIds).not.toHaveBeenCalled();
  });

  it("returns summaries with member previews and balance", async () => {
    const overrides = makeLayer();
    const group = makeGroup({ id: "g1", name: "Viaje" });

    vi.mocked(overrides.member.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: null },
    ]);
    vi.mocked(overrides.group.findByIds).mockResolvedValue([group]);
    vi.mocked(overrides.member.getActiveMemberCountsByGroupIds).mockResolvedValue({ g1: 3 });
    vi.mocked(overrides.expense.getStatsByGroupIds).mockResolvedValue({
      g1: { totalExpenses: 9000, expenseCount: 3, totalsByCurrency: [] },
    });
    vi.mocked(overrides.balance.getBalancesForMembers).mockResolvedValue({
      g1: { ...makeMemberBalance({ balance: -500 }), byCurrency: [] },
    });
    vi.mocked(overrides.member.getActiveMembersByGroupIds).mockResolvedValue({
      g1: [
        { memberId: "m1", displayName: "Alice Paredes", userId: "u1", isOffline: false },
        { memberId: "m2", displayName: "Bob Ruiz", userId: "u2", isOffline: false },
        { memberId: "m3", displayName: "Carol", userId: "u3", isOffline: false },
        { memberId: "m4", displayName: "Ignored Person", userId: "u4", isOffline: false },
      ],
    });

    const result = await run(listGroups("user-1"), overrides.layer);

    expect(result).toHaveLength(1);
    const summary = result[0]!;
    expect(summary.memberCount).toBe(3);
    expect(summary.totalExpenses).toBe(9000);
    expect(summary.expenseCount).toBe(3);
    expect(summary.userBalance).toBe(-500);
    expect(summary.memberPreviews).toHaveLength(3);
    expect(summary.memberPreviews[0]).toEqual({
      memberId: "m1",
      displayName: "Alice Paredes",
      initials: "AP",
    });
    expect(summary.memberPreviews[2]!.initials).toBe("CA");
  });

  it("includes pinnedAt from membership, not from group", async () => {
    const overrides = makeLayer();
    const group = makeGroup({ id: "g1", name: "Viaje", pinnedAt: null });
    const memberPinnedAt = new Date("2026-01-15T10:00:00Z");

    vi.mocked(overrides.member.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: memberPinnedAt },
    ]);
    vi.mocked(overrides.group.findByIds).mockResolvedValue([group]);
    vi.mocked(overrides.member.getActiveMemberCountsByGroupIds).mockResolvedValue({ g1: 1 });
    vi.mocked(overrides.expense.getStatsByGroupIds).mockResolvedValue({
      g1: { totalExpenses: 0, expenseCount: 0, totalsByCurrency: [] },
    });
    vi.mocked(overrides.balance.getBalancesForMembers).mockResolvedValue({
      g1: { ...makeMemberBalance({ balance: 0 }), byCurrency: [] },
    });
    vi.mocked(overrides.member.getActiveMembersByGroupIds).mockResolvedValue({ g1: [] });

    const result = await run(listGroups("user-1"), overrides.layer);

    expect(result[0]!.pinnedAt).toEqual(memberPinnedAt);
  });

  describe("per currency", () => {
    const row = (currency: string | null, paid: number, owed: number, sent = 0) => ({
      currency,
      totalPaid: paid,
      totalOwed: owed,
      totalSent: sent,
      totalReceived: 0,
    });

    async function summaryFor(
      byCurrency: ReturnType<typeof row>[],
      balance: number,
      totalsByCurrency: { currency: string; amountMinor: number }[] = [],
    ) {
      const overrides = makeLayer();
      vi.mocked(overrides.member.getGroupIdsForUser).mockResolvedValue([
        { groupId: "g1", memberId: "m1", pinnedAt: null },
      ]);
      vi.mocked(overrides.group.findByIds).mockResolvedValue([
        makeGroup({ id: "g1", currencyCode: "PEN" }),
      ]);
      vi.mocked(overrides.member.getActiveMemberCountsByGroupIds).mockResolvedValue({ g1: 2 });
      vi.mocked(overrides.expense.getStatsByGroupIds).mockResolvedValue({
        g1: { totalExpenses: 8000, expenseCount: 2, totalsByCurrency },
      });
      vi.mocked(overrides.balance.getBalancesForMembers).mockResolvedValue({
        g1: { ...makeMemberBalance({ balance }), byCurrency },
      });
      vi.mocked(overrides.member.getActiveMembersByGroupIds).mockResolvedValue({ g1: [] });
      const [summary] = await run(listGroups("user-1"), overrides.layer);
      return summary!;
    }

    it("keeps debts that cancel across currencies apart", async () => {
      const summary = await summaryFor([row("PEN", 0, 4000), row("USD", 4000, 0)], 0);

      expect(summary.userBalance).toBe(0);
      expect(summary.userBalancesByCurrency).toEqual([
        { currency: "PEN", amountMinor: -4000 },
        { currency: "USD", amountMinor: 4000 },
      ]);
    });

    it("reads a payment with no currency as the group's", async () => {
      const summary = await summaryFor([row("PEN", 0, 4000), row(null, 0, 0, 4000)], 0);

      expect(summary.userBalancesByCurrency).toEqual([]);
    });

    it("passes on what the group spent in each currency", async () => {
      const totals = [
        { currency: "PEN", amountMinor: 5000 },
        { currency: "USD", amountMinor: 3000 },
      ];
      const summary = await summaryFor([], 0, totals);

      expect(summary.totalExpenses).toBe(8000);
      expect(summary.totalExpensesByCurrency).toEqual(totals);
    });
  });

  it("keeps userBalance in the group currency and exposes every currency in userBalancesByCurrency", async () => {
    const overrides = makeLayer();
    const group = makeGroup({ id: "g1", name: "Viaje", currencyCode: "PEN" });

    vi.mocked(overrides.member.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: null },
    ]);
    vi.mocked(overrides.group.findByIds).mockResolvedValue([group]);
    vi.mocked(overrides.member.getActiveMemberCountsByGroupIds).mockResolvedValue({ g1: 2 });
    vi.mocked(overrides.expense.getStatsByGroupIds).mockResolvedValue({
      g1: {
        totalExpenses: 1000,
        expenseCount: 2,
        totalsByCurrency: [
          { currency: "PEN", amountMinor: 1000 },
          { currency: "USD", amountMinor: 2000 },
        ],
      },
    });
    vi.mocked(overrides.balance.getBalancesForMembers).mockResolvedValue({
      g1: {
        ...makeMemberBalance({ balance: 500 }),
        byCurrency: [
          { currency: "PEN", totalPaid: 500, totalOwed: 0, totalSent: 0, totalReceived: 0 },
          { currency: "USD", totalPaid: 1000, totalOwed: 0, totalSent: 0, totalReceived: 0 },
        ],
      },
    });
    vi.mocked(overrides.member.getActiveMembersByGroupIds).mockResolvedValue({ g1: [] });

    const [summary] = await run(listGroups("user-1"), overrides.layer);

    expect(summary?.userBalance).toBe(500);
    expect(summary?.totalExpenses).toBe(1000);
    expect(summary?.userBalancesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
    expect(summary?.totalExpensesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 2000 },
    ]);
  });

  it("asks for every group's per-currency balances in one call", async () => {
    const overrides = makeLayer();
    const groups = [makeGroup({ id: "g1", name: "Uno" }), makeGroup({ id: "g2", name: "Dos" })];

    vi.mocked(overrides.member.getGroupIdsForUser).mockResolvedValue([
      { groupId: "g1", memberId: "m1", pinnedAt: null },
      { groupId: "g2", memberId: "m2", pinnedAt: null },
    ]);
    vi.mocked(overrides.group.findByIds).mockResolvedValue(groups);
    vi.mocked(overrides.member.getActiveMemberCountsByGroupIds).mockResolvedValue({});
    vi.mocked(overrides.expense.getStatsByGroupIds).mockResolvedValue({});
    vi.mocked(overrides.balance.getBalancesForMembers).mockResolvedValue({});
    vi.mocked(overrides.member.getActiveMembersByGroupIds).mockResolvedValue({});

    await run(listGroups("user-1"), overrides.layer);

    expect(overrides.balance.getBalancesForMembers).toHaveBeenCalledTimes(1);
    expect(overrides.balance.getBalancesForMembers).toHaveBeenCalledWith([
      { groupId: "g1", memberId: "m1" },
      { groupId: "g2", memberId: "m2" },
    ]);
  });

  it("fails with InternalError when getGroupIdsForUser throws", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.getGroupIdsForUser).mockRejectedValue(new Error("db error"));

    await expect(run(listGroups("user-1"), overrides.layer)).rejects.toBeInstanceOf(InternalError);
  });
});
