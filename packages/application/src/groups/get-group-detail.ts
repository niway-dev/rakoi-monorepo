import type {
  IGroupRepository,
  IGroupMemberRepository,
  IBalanceRepository,
  IExpenseRepository,
  IGroupInviteRepository,
} from "@rakoi/domain/repositories";
import type { Result } from "@rakoi/domain/types";

export type GroupDetail = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  inviteCode: string | null;
  inviteMaxUses: number | null;
  inviteUseCount: number;
  inviteExpiresAt: Date | null;
  totalExpenses: number;
  expenseCount: number;
  memberCount: number;
  userBalance: number;
  type: string;
  privacyMode: string;
};

export type GroupMember = {
  id: string;
  userId: string | null;
  displayName: string;
  email: string | null;
  role: string;
  isOffline: boolean;
  inviteToken: string | null;
  balance: number;
};

export type RecentExpense = {
  id: string;
  description: string;
  amount: number;
  currencyCode: string;
  createdAt: Date;
  paidBy: { memberId: string; displayName: string }[];
};

export type GroupDetailResult = {
  group: GroupDetail;
  members: GroupMember[];
  recentExpenses: RecentExpense[];
  currentMemberId: string;
};

export type GetGroupDetailError =
  | { code: "NOT_MEMBER"; message: string }
  | { code: "GROUP_NOT_FOUND"; message: string }
  | { code: "INTERNAL_ERROR"; message: string };

export async function getGroupDetail(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
    balanceRepo: IBalanceRepository;
    expenseRepo: IExpenseRepository;
    inviteRepo: IGroupInviteRepository;
  },
  groupId: string,
  userId: string,
): Promise<Result<GroupDetailResult, GetGroupDetailError>> {
  try {
    const membership = await repos.memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
    }

    const group = await repos.groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } };
    }

    const [stats, memberCount, userBalance, invite] = await Promise.all([
      repos.expenseRepo.getStats(groupId),
      repos.memberRepo.getActiveMemberCount(groupId),
      repos.balanceRepo.getMemberBalance(groupId, membership.id),
      repos.inviteRepo.findActiveByGroupId(groupId),
    ]);

    // Members with balances
    const activeMembers = await repos.memberRepo.getActiveMembersWithUserInfo(groupId);
    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = await repos.balanceRepo.getAllMemberBalances(groupId, memberIds);

    const members: GroupMember[] = activeMembers.map((member) => ({
      id: member.memberId,
      userId: member.userId,
      displayName: member.displayName,
      email: member.email,
      role: member.role,
      isOffline: member.isOffline,
      inviteToken: member.inviteToken,
      balance: memberBalances[member.memberId]?.balance ?? 0,
    }));

    // Recent expenses (last 10) — batch payer fetch to avoid N+1
    const recentExpensesRaw = await repos.expenseRepo.findByGroupId(groupId, { limit: 10 });
    const recentExpenseIds = recentExpensesRaw.map((e) => e.id);
    const allPayers = await repos.expenseRepo.getPayersForExpenses(recentExpenseIds);

    const payersByExpense = new Map<string, RecentExpense["paidBy"]>();
    for (const p of allPayers) {
      const list = payersByExpense.get(p.expenseId) ?? [];
      list.push({ memberId: p.memberId, displayName: p.displayName });
      payersByExpense.set(p.expenseId, list);
    }

    const recentExpenses: RecentExpense[] = recentExpensesRaw.map((expense) => ({
      ...expense,
      paidBy: payersByExpense.get(expense.id) ?? [],
    }));

    const detail: GroupDetail = {
      id: group.id,
      name: group.name,
      description: group.description,
      currencyCode: group.currencyCode,
      inviteCode: invite?.code ?? null,
      inviteMaxUses: invite?.maxUses ?? null,
      inviteUseCount: invite?.useCount ?? 0,
      inviteExpiresAt: invite?.expiresAt ?? null,
      totalExpenses: stats.totalExpenses,
      expenseCount: stats.expenseCount,
      memberCount,
      userBalance: userBalance.balance,
      type: group.type,
      privacyMode: group.privacyMode,
    };

    // Privacy filtering: in private mode, non-admins see only their own data
    const isOwnerOrAdmin = group.createdById === userId || membership.role === "admin";
    const isPrivate = group.privacyMode === "private";

    let filteredMembers = members;
    let filteredExpenses = recentExpenses;

    if (isPrivate && !isOwnerOrAdmin) {
      // Anonymize other members — show "Miembro" instead of real names
      filteredMembers = members.map((m) =>
        m.id === membership.id
          ? m
          : { ...m, displayName: "Miembro", email: null, inviteToken: null },
      );
      // Hide expenses where current user is not involved
      filteredExpenses = recentExpenses.filter((e) =>
        e.paidBy.some((p) => p.memberId === membership.id),
      );
    }

    return {
      data: {
        group: detail,
        members: filteredMembers,
        recentExpenses: filteredExpenses,
        currentMemberId: membership.id,
      },
      error: null,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:getGroupDetail",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to load group details" },
    };
  }
}
