import { createServerFn } from "@tanstack/react-start";
import { eq, sql, desc } from "drizzle-orm";
import { createDatabaseClient } from "@raiko/infra-db/client";
import {
  groupTable,
  groupMemberTable,
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
  settlementTable,
  userTable,
} from "@raiko/infra-db/schemas";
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
  paidByNames: string[];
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

    // Verify membership
    const [membership] = await db
      .select()
      .from(groupMemberTable)
      .where(
        sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.userId} = ${userId} AND ${groupMemberTable.leftAt} IS NULL`,
      )
      .limit(1);

    if (!membership) {
      return { data: null, error: { message: "Not found" } };
    }

    // Get group
    const [group] = await db.select().from(groupTable).where(eq(groupTable.id, groupId)).limit(1);
    if (!group) {
      return { data: null, error: { message: "Not found" } };
    }

    // Aggregate stats
    const [stats] = await db
      .select({
        totalExpenses: sql<number>`COALESCE(sum(${expenseTable.amount}), 0)::int`,
        expenseCount: sql<number>`count(*)::int`,
      })
      .from(expenseTable)
      .where(eq(expenseTable.groupId, groupId));

    const [memberCountResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);

    // User balance
    const [paidResult] = await db
      .select({ total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int` })
      .from(expensePayerTable)
      .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
      .where(sql`${expenseTable.groupId} = ${groupId} AND ${expensePayerTable.userId} = ${userId}`);

    const [owedResult] = await db
      .select({ total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int` })
      .from(expenseSplitTable)
      .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
      .where(sql`${expenseTable.groupId} = ${groupId} AND ${expenseSplitTable.userId} = ${userId}`);

    const [sentResult] = await db
      .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
      .from(settlementTable)
      .where(
        sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.fromUserId} = ${userId}`,
      );

    const [receivedResult] = await db
      .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
      .from(settlementTable)
      .where(
        sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.toUserId} = ${userId}`,
      );

    const userBalance =
      (paidResult?.total ?? 0) -
      (owedResult?.total ?? 0) -
      (sentResult?.total ?? 0) +
      (receivedResult?.total ?? 0);

    // Members with balances
    const activeMembers = await db
      .select({
        id: groupMemberTable.id,
        userId: groupMemberTable.userId,
        name: userTable.name,
        email: userTable.email,
        role: groupMemberTable.role,
      })
      .from(groupMemberTable)
      .innerJoin(userTable, eq(groupMemberTable.userId, userTable.id))
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);

    const members: GroupMember[] = [];
    for (const member of activeMembers) {
      const [mPaid] = await db
        .select({ total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int` })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${groupId} AND ${expensePayerTable.userId} = ${member.userId}`,
        );

      const [mOwed] = await db
        .select({ total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int` })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${groupId} AND ${expenseSplitTable.userId} = ${member.userId}`,
        );

      const [mSent] = await db
        .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.fromUserId} = ${member.userId}`,
        );

      const [mReceived] = await db
        .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.toUserId} = ${member.userId}`,
        );

      members.push({
        ...member,
        balance:
          (mPaid?.total ?? 0) - (mOwed?.total ?? 0) - (mSent?.total ?? 0) + (mReceived?.total ?? 0),
      });
    }

    // Recent expenses (last 10)
    const recentExpensesRaw = await db
      .select({
        id: expenseTable.id,
        description: expenseTable.description,
        amount: expenseTable.amount,
        currencyCode: expenseTable.currencyCode,
        createdAt: expenseTable.createdAt,
      })
      .from(expenseTable)
      .where(eq(expenseTable.groupId, groupId))
      .orderBy(desc(expenseTable.createdAt))
      .limit(10);

    const recentExpenses: RecentExpense[] = [];
    for (const expense of recentExpensesRaw) {
      const payers = await db
        .select({ name: userTable.name })
        .from(expensePayerTable)
        .innerJoin(userTable, eq(expensePayerTable.userId, userTable.id))
        .where(eq(expensePayerTable.expenseId, expense.id));

      recentExpenses.push({
        ...expense,
        paidByNames: payers.map((p) => p.name),
      });
    }

    const detail: GroupDetail = {
      id: group.id,
      name: group.name,
      description: group.description,
      currencyCode: group.currencyCode,
      inviteCode: group.inviteCode,
      totalExpenses: stats?.totalExpenses ?? 0,
      expenseCount: stats?.expenseCount ?? 0,
      memberCount: memberCountResult?.count ?? 0,
      userBalance,
    };

    return {
      data: { group: detail, members, recentExpenses },
      error: null,
    };
  });
