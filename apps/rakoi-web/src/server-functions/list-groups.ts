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

    const memberships = await memberRepo.getGroupIdsForUser(userId);
    if (memberships.length === 0) {
      return { data: [], error: null };
    }

    const groups = await groupRepo.findByIds(memberships.map((m) => m.groupId));

    // Build a map of groupId → memberId for balance lookups
    const memberIdByGroup = new Map(memberships.map((m) => [m.groupId, m.memberId]));

    const summaries: GroupSummary[] = [];

    for (const group of groups) {
      const memberId = memberIdByGroup.get(group.id)!;
      const [memberCount, stats, memberBalance] = await Promise.all([
        memberRepo.getActiveMemberCount(group.id),
        expenseRepo.getStats(group.id),
        balanceRepo.getMemberBalance(group.id, memberId),
      ]);

      summaries.push({
        id: group.id,
        name: group.name,
        description: group.description,
        currencyCode: group.currencyCode,
        memberCount,
        totalExpenses: stats.totalExpenses,
        userBalance: memberBalance.balance,
      });
    }

    return { data: summaries, error: null };
  },
);
