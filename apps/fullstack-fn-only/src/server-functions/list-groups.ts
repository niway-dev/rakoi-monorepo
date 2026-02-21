import { createServerFn } from "@tanstack/react-start";
import { eq, sql } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import {
  groupTable,
  groupMemberTable,
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
  settlementTable,
} from "@raiko/infra-db/schemas";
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

    // Get groups where user is an active member
    const userGroups = await db
      .select({ groupId: groupMemberTable.groupId })
      .from(groupMemberTable)
      .where(eq(groupMemberTable.userId, userId))
      .then((rows) => rows.filter((r) => r.groupId));

    if (userGroups.length === 0) {
      return { data: [], error: null };
    }

    const groupIds = userGroups.map((g) => g.groupId);

    // Fetch groups with member counts
    const groups = await db.select().from(groupTable).where(sql`${groupTable.id} IN ${groupIds}`);

    const summaries: GroupSummary[] = [];

    for (const group of groups) {
      // Member count (active only)
      const [memberCountResult] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(groupMemberTable)
        .where(
          sql`${groupMemberTable.groupId} = ${group.id} AND ${groupMemberTable.leftAt} IS NULL`,
        );

      // Total expenses
      const [totalResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${expenseTable.amount}), 0)::int` })
        .from(expenseTable)
        .where(eq(expenseTable.groupId, group.id));

      // User's total paid
      const [paidResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int` })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${group.id} AND ${expensePayerTable.userId} = ${userId}`,
        );

      // User's total owed (splits)
      const [owedResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int` })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${group.id} AND ${expenseSplitTable.userId} = ${userId}`,
        );

      // Settlements sent by user
      const [sentResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${group.id} AND ${settlementTable.fromUserId} = ${userId}`,
        );

      // Settlements received by user
      const [receivedResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${group.id} AND ${settlementTable.toUserId} = ${userId}`,
        );

      const totalPaid = paidResult?.total ?? 0;
      const totalOwed = owedResult?.total ?? 0;
      const totalSent = sentResult?.total ?? 0;
      const totalReceived = receivedResult?.total ?? 0;

      // net = what I paid - what I owe - what I've settled + what others settled to me
      const userBalance = totalPaid - totalOwed - totalSent + totalReceived;

      summaries.push({
        id: group.id,
        name: group.name,
        description: group.description,
        currencyCode: group.currencyCode,
        memberCount: memberCountResult?.count ?? 0,
        totalExpenses: totalResult?.total ?? 0,
        userBalance,
      });
    }

    return { data: summaries, error: null };
  },
);
