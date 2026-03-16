import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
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
  inviteCode: string;
  totalExpenses: number;
  expenseCount: number;
  memberCount: number;
  userBalance: number;
};

export type GroupMember = {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  balance: number;
};

export type RecentExpense = {
  id: string;
  description: string;
  amount: number;
  currencyCode: string;
  createdAt: Date;
  paidBy: { userId: string; name: string }[];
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

    const [stats, memberCount, userBalance] = await Promise.all([
      expenseRepo.getStats(groupId),
      memberRepo.getActiveMemberCount(groupId),
      balanceRepo.getUserBalance(groupId, userId),
    ]);

    // Members with balances
    const activeMembers = await memberRepo.getActiveMembersWithUserInfo(groupId);
    const memberUserIds = activeMembers.map((m) => m.userId);
    const memberBalances = await balanceRepo.getMemberBalances(groupId, memberUserIds);

    const members: GroupMember[] = activeMembers.map((member) => ({
      id: member.memberId,
      userId: member.userId,
      name: member.name,
      email: member.email,
      role: member.role,
      balance: memberBalances[member.userId]?.balance ?? 0,
    }));

    // Recent expenses (last 10)
    const recentExpensesRaw = await expenseRepo.findByGroupId(groupId, { limit: 10 });

    const recentExpenses: RecentExpense[] = [];
    for (const expense of recentExpensesRaw) {
      const payers = await expenseRepo.getPayersForExpense(expense.id);
      recentExpenses.push({
        ...expense,
        paidBy: payers.map((p) => ({ userId: p.userId, name: p.name })),
      });
    }

    const detail: GroupDetail = {
      id: group.id,
      name: group.name,
      description: group.description,
      currencyCode: group.currencyCode,
      inviteCode: group.inviteCode,
      totalExpenses: stats.totalExpenses,
      expenseCount: stats.expenseCount,
      memberCount,
      userBalance: userBalance.balance,
    };

    return {
      data: { group: detail, members, recentExpenses },
      error: null,
    };
  });
