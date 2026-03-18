import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  ExpenseRepository,
  BalanceRepository,
} from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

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
  // Recurring group fields
  type: string;
  recurringAmount: number | null;
  recurringFrequency: string | null;
  recurringBillingDay: number | null;
  recurringSplitMode: string | null;
  recurringPayerId: string | null;
  recurringIsActive: boolean | null;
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

export const getGroup = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const { groupId } = ctx.data;
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const inviteRepo = new GroupInviteRepository(db);
    const expenseRepo = new ExpenseRepository(db);
    const balanceRepo = new BalanceRepository(db);

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { message: "Not found" } };
    }

    const group = await groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { message: "Not found" } };
    }

    const [stats, memberCount, userBalance, invite] = await Promise.all([
      expenseRepo.getStats(groupId),
      memberRepo.getActiveMemberCount(groupId),
      balanceRepo.getMemberBalance(groupId, membership.id),
      inviteRepo.findActiveByGroupId(groupId),
    ]);

    // Members with balances
    const activeMembers = await memberRepo.getActiveMembersWithUserInfo(groupId);
    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = await balanceRepo.getAllMemberBalances(groupId, memberIds);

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
    const recentExpensesRaw = await expenseRepo.findByGroupId(groupId, { limit: 10 });
    const recentExpenseIds = recentExpensesRaw.map((e) => e.id);
    const allPayers = await expenseRepo.getPayersForExpenses(recentExpenseIds);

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
      recurringAmount: group.recurringAmount,
      recurringFrequency: group.recurringFrequency,
      recurringBillingDay: group.recurringBillingDay,
      recurringSplitMode: group.recurringSplitMode,
      recurringPayerId: group.recurringPayerId,
      recurringIsActive: group.recurringIsActive,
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
  });
