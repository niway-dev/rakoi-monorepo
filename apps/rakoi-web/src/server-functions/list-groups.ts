import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  BalanceRepository,
  ExpenseRepository,
} from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export type GroupSummary = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  memberCount: number;
  totalExpenses: number;
  userBalance: number;
};

export const listGroups = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ data: GroupSummary[] | null; error: { message: string } | null }> => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);
    const balanceRepo = new BalanceRepository(db);
    const expenseRepo = new ExpenseRepository(db);

    const groupIds = await memberRepo.getGroupIdsForUser(userId);
    if (groupIds.length === 0) {
      return { data: [], error: null };
    }

    const groups = await groupRepo.findByIds(groupIds);

    const summaries: GroupSummary[] = [];

    for (const group of groups) {
      const [memberCount, stats, userBalance] = await Promise.all([
        memberRepo.getActiveMemberCount(group.id),
        expenseRepo.getStats(group.id),
        balanceRepo.getUserBalance(group.id, userId),
      ]);

      summaries.push({
        id: group.id,
        name: group.name,
        description: group.description,
        currencyCode: group.currencyCode,
        memberCount,
        totalExpenses: stats.totalExpenses,
        userBalance: userBalance.balance,
      });
    }

    return { data: summaries, error: null };
  },
);
