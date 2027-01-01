import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { getGroupDetail } from "../get-group-detail";
import { GroupRepo, MemberRepo, BalanceRepo, ExpenseRepo, GroupInviteRepo } from "../../services";
import {
  mockGroupRepo,
  mockMemberRepo,
  mockBalanceRepo,
  mockExpenseRepo,
  mockInviteRepo,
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
    invite?: ReturnType<typeof mockInviteRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const balance = overrides.balance ?? mockBalanceRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  const invite = overrides.invite ?? mockInviteRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(BalanceRepo, balance),
      Layer.succeed(ExpenseRepo, expense),
      Layer.succeed(GroupInviteRepo, invite),
    ),
    group,
    member,
    balance,
    expense,
    invite,
  };
}

function run<T, E>(
  effect: Effect.Effect<T, E, GroupRepo | MemberRepo | BalanceRepo | ExpenseRepo | GroupInviteRepo>,
  layer = makeLayer().layer,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

const defaultMembership = makeMember({ id: membershipId, groupId, userId });
const defaultGroup = makeGroup({ id: groupId });

function setupDefaults(overrides: ReturnType<typeof makeLayer>) {
  const { member, group, balance, expense, invite } = overrides;
  vi.mocked(member.verifyActiveMembership).mockResolvedValue(defaultMembership);
  vi.mocked(group.findById).mockResolvedValue(defaultGroup);
  vi.mocked(expense.getStats).mockResolvedValue({
    totalExpenses: 0,
    expenseCount: 0,
    totalsByCurrency: [],
  });
  vi.mocked(member.getActiveMemberCount).mockResolvedValue(1);
  vi.mocked(balance.getMemberBalance).mockResolvedValue(makeMemberBalance({ balance: 0 }));
  vi.mocked(balance.getBalancesByCurrencyForMembers).mockResolvedValue([]);
  vi.mocked(invite.findActiveByGroupId).mockResolvedValue(null);
  vi.mocked(member.getActiveMembersWithUserInfo).mockResolvedValue([]);
  vi.mocked(balance.getAllMemberBalances).mockResolvedValue({});
}

describe("getGroupDetail", () => {
  it("fails with NotMember when user has no active membership", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(getGroupDetail(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      NotMember,
    );
  });

  it("fails with GroupNotFound when group does not exist", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockResolvedValue(defaultMembership);
    vi.mocked(overrides.group.findById).mockResolvedValue(null);

    await expect(run(getGroupDetail(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      GroupNotFound,
    );
  });

  it("fails with InternalError when verifyActiveMembership throws", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockRejectedValue(new Error("db error"));

    await expect(run(getGroupDetail(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });

  it("fails with InternalError when findById throws", async () => {
    const overrides = makeLayer();
    vi.mocked(overrides.member.verifyActiveMembership).mockResolvedValue(defaultMembership);
    vi.mocked(overrides.group.findById).mockRejectedValue(new Error("db error"));

    await expect(run(getGroupDetail(groupId, userId), overrides.layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });

  it("returns GroupDetailResult on success", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);

    const result = await run(getGroupDetail(groupId, userId), overrides.layer);

    expect(result.currentMemberId).toBe(membershipId);
    expect(result.group.id).toBe(groupId);
    expect(result.members).toEqual([]);
  });

  it("returns correct group metadata", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);

    vi.mocked(overrides.expense.getStats).mockResolvedValue({
      totalExpenses: 5000,
      expenseCount: 3,
      totalsByCurrency: [{ currency: "PEN", amountMinor: 5000 }],
    });
    vi.mocked(overrides.member.getActiveMemberCount).mockResolvedValue(4);
    vi.mocked(overrides.balance.getMemberBalance).mockResolvedValue(
      makeMemberBalance({ balance: 1200 }),
    );
    vi.mocked(overrides.invite.findActiveByGroupId).mockResolvedValue({
      id: "i1",
      code: "INV123",
      maxUses: 10,
      useCount: 2,
      expiresAt: null,
      groupId,
      createdBy: userId,
      deactivatedAt: null,
      createdAt: new Date(),
    });

    const result = await run(getGroupDetail(groupId, userId), overrides.layer);

    expect(result.group.totalExpenses).toBe(5000);
    expect(result.group.expenseCount).toBe(3);
    expect(result.group.memberCount).toBe(4);
    expect(result.group.userBalance).toBe(1200);
    expect(result.group.inviteCode).toBe("INV123");
    expect(result.group.inviteMaxUses).toBe(10);
    expect(result.group.inviteUseCount).toBe(2);
  });

  it("keeps totalExpenses and userBalance in the group currency and exposes every currency", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);
    vi.mocked(overrides.expense.getStats).mockResolvedValue({
      totalExpenses: 1000,
      expenseCount: 2,
      totalsByCurrency: [
        { currency: "PEN", amountMinor: 1000 },
        { currency: "USD", amountMinor: 2000 },
      ],
    });
    vi.mocked(overrides.balance.getMemberBalance).mockResolvedValue(
      makeMemberBalance({ balance: 500 }),
    );
    vi.mocked(overrides.balance.getBalancesByCurrencyForMembers).mockResolvedValue([
      { groupId, memberId: membershipId, currency: "PEN", amountMinor: 500 },
      { groupId, memberId: membershipId, currency: "USD", amountMinor: 1000 },
    ]);

    const result = await run(getGroupDetail(groupId, userId), overrides.layer);

    expect(result.group.totalExpenses).toBe(1000);
    expect(result.group.userBalance).toBe(500);
    expect(result.group.balancesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
    expect(result.group.totalExpensesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 2000 },
    ]);
    expect(overrides.balance.getBalancesByCurrencyForMembers).toHaveBeenCalledWith([
      { groupId, memberId: membershipId },
    ]);
  });

  it("returns members with their balances", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);

    vi.mocked(overrides.member.getActiveMembersWithUserInfo).mockResolvedValue([
      {
        memberId: "m1",
        userId: "u1",
        displayName: "Alice",
        email: "alice@test.com",
        role: "admin",
        isOffline: false,
      },
      {
        memberId: "m2",
        userId: "u2",
        displayName: "Bob",
        email: null,
        role: "member",
        isOffline: false,
      },
    ]);
    vi.mocked(overrides.balance.getAllMemberBalances).mockResolvedValue({
      m1: makeMemberBalance({ balance: 500 }),
      m2: makeMemberBalance({ balance: -500 }),
    });

    const result = await run(getGroupDetail(groupId, userId), overrides.layer);

    expect(result.members).toHaveLength(2);
    expect(result.members[0]).toMatchObject({
      id: "m1",
      userId: "u1",
      displayName: "Alice",
      balance: 500,
    });
    expect(result.members[1]).toMatchObject({ id: "m2", balance: -500 });
  });

  it("fetches stats, memberCount, balance, and invite concurrently", async () => {
    const overrides = makeLayer();
    setupDefaults(overrides);

    await run(getGroupDetail(groupId, userId), overrides.layer);

    expect(overrides.expense.getStats).toHaveBeenCalledWith(groupId);
    expect(overrides.member.getActiveMemberCount).toHaveBeenCalledWith(groupId);
    expect(overrides.balance.getMemberBalance).toHaveBeenCalledWith(groupId, membershipId);
    expect(overrides.invite.findActiveByGroupId).toHaveBeenCalledWith(groupId);
  });
});
