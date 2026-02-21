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

export type ExpenseRow = {
  id: string;
  description: string;
  amount: number;
  createdAt: Date;
  paidBy: { userId: string; name: string; amount: number }[];
  splits: { userId: string; name: string; amount: number }[];
};

export type MemberBreakdown = {
  userId: string;
  name: string;
  totalPaid: number;
  totalOwed: number;
  balance: number;
};

export type SimplifiedDebt = {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amount: number;
};

export type SettlementRow = {
  id: string;
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  amount: number;
  createdAt: Date;
};

export const getGroupBalances = createServerFn({ method: "GET" })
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

    const [group] = await db.select().from(groupTable).where(eq(groupTable.id, groupId)).limit(1);
    if (!group) {
      return { data: null, error: { message: "Not found" } };
    }

    // All expenses
    const expensesRaw = await db
      .select({
        id: expenseTable.id,
        description: expenseTable.description,
        amount: expenseTable.amount,
        createdAt: expenseTable.createdAt,
      })
      .from(expenseTable)
      .where(eq(expenseTable.groupId, groupId))
      .orderBy(desc(expenseTable.createdAt));

    const expenses: ExpenseRow[] = [];
    for (const expense of expensesRaw) {
      const payers = await db
        .select({
          userId: expensePayerTable.userId,
          name: userTable.name,
          amount: expensePayerTable.amount,
        })
        .from(expensePayerTable)
        .innerJoin(userTable, eq(expensePayerTable.userId, userTable.id))
        .where(eq(expensePayerTable.expenseId, expense.id));

      const splits = await db
        .select({
          userId: expenseSplitTable.userId,
          name: userTable.name,
          amount: expenseSplitTable.amount,
        })
        .from(expenseSplitTable)
        .innerJoin(userTable, eq(expenseSplitTable.userId, userTable.id))
        .where(eq(expenseSplitTable.expenseId, expense.id));

      expenses.push({
        ...expense,
        paidBy: payers,
        splits,
      });
    }

    // Member breakdown
    const activeMembers = await db
      .select({
        userId: groupMemberTable.userId,
        name: userTable.name,
      })
      .from(groupMemberTable)
      .innerJoin(userTable, eq(groupMemberTable.userId, userTable.id))
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);

    const memberBreakdown: MemberBreakdown[] = [];
    const userNameMap: Record<string, string> = {};

    for (const member of activeMembers) {
      userNameMap[member.userId] = member.name;

      const [paidResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int` })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${groupId} AND ${expensePayerTable.userId} = ${member.userId}`,
        );

      const [owedResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int` })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${groupId} AND ${expenseSplitTable.userId} = ${member.userId}`,
        );

      const [sentResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.fromUserId} = ${member.userId}`,
        );

      const [receivedResult] = await db
        .select({ total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int` })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.toUserId} = ${member.userId}`,
        );

      const totalPaid = paidResult?.total ?? 0;
      const totalOwed = owedResult?.total ?? 0;
      const totalSent = sentResult?.total ?? 0;
      const totalReceived = receivedResult?.total ?? 0;

      memberBreakdown.push({
        userId: member.userId,
        name: member.name,
        totalPaid,
        totalOwed,
        balance: totalPaid - totalOwed - totalSent + totalReceived,
      });
    }

    // Simplified debts (minimum transfers algorithm)
    const simplifiedDebts = computeSimplifiedDebts(memberBreakdown, userNameMap);

    // Settlement history
    const settlements = await db
      .select({
        id: settlementTable.id,
        fromUserId: settlementTable.fromUserId,
        toUserId: settlementTable.toUserId,
        amount: settlementTable.amount,
        createdAt: settlementTable.createdAt,
      })
      .from(settlementTable)
      .where(eq(settlementTable.groupId, groupId))
      .orderBy(desc(settlementTable.createdAt));

    const settlementRows: SettlementRow[] = settlements.map((s) => ({
      id: s.id,
      fromUserId: s.fromUserId,
      fromName: userNameMap[s.fromUserId] ?? "Unknown",
      toUserId: s.toUserId,
      toName: userNameMap[s.toUserId] ?? "Unknown",
      amount: s.amount,
      createdAt: s.createdAt,
    }));

    const totalExpenses = expensesRaw.reduce((sum, e) => sum + e.amount, 0);

    return {
      data: {
        currencyCode: group.currencyCode,
        totalExpenses,
        expenses,
        memberBreakdown,
        simplifiedDebts,
        settlements: settlementRows,
      },
      error: null,
    };
  });

function computeSimplifiedDebts(
  members: MemberBreakdown[],
  nameMap: Record<string, string>,
): SimplifiedDebt[] {
  // Separate into debtors (negative balance) and creditors (positive balance)
  const debtors: { userId: string; amount: number }[] = [];
  const creditors: { userId: string; amount: number }[] = [];

  for (const member of members) {
    if (member.balance < 0) {
      debtors.push({ userId: member.userId, amount: Math.abs(member.balance) });
    } else if (member.balance > 0) {
      creditors.push({ userId: member.userId, amount: member.balance });
    }
  }

  // Sort both by amount descending
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const debts: SimplifiedDebt[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
    if (transfer > 0) {
      debts.push({
        fromUserId: debtors[i]!.userId,
        fromName: nameMap[debtors[i]!.userId] ?? "Unknown",
        toUserId: creditors[j]!.userId,
        toName: nameMap[creditors[j]!.userId] ?? "Unknown",
        amount: transfer,
      });
    }
    debtors[i]!.amount -= transfer;
    creditors[j]!.amount -= transfer;
    if (debtors[i]!.amount === 0) i++;
    if (creditors[j]!.amount === 0) j++;
  }

  return debts;
}
