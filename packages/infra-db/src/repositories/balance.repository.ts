import { eq, sql } from "drizzle-orm";
import { expenseTable, expensePayerTable, expenseSplitTable, settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class BalanceRepository {
  constructor(private db: DatabaseClient) {}

  async getUserBalance(groupId: string, userId: string) {
    const [paidResult, owedResult, sentResult, receivedResult] = await Promise.all([
      this.db
        .select({
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int`,
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${groupId} AND ${expensePayerTable.userId} = ${userId}`,
        ),
      this.db
        .select({
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int`,
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(
          sql`${expenseTable.groupId} = ${groupId} AND ${expenseSplitTable.userId} = ${userId}`,
        ),
      this.db
        .select({
          total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int`,
        })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.fromUserId} = ${userId}`,
        ),
      this.db
        .select({
          total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int`,
        })
        .from(settlementTable)
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${settlementTable.toUserId} = ${userId}`,
        ),
    ]);

    const totalPaid = paidResult[0]?.total ?? 0;
    const totalOwed = owedResult[0]?.total ?? 0;
    const totalSent = sentResult[0]?.total ?? 0;
    const totalReceived = receivedResult[0]?.total ?? 0;

    return {
      totalPaid,
      totalOwed,
      totalSent,
      totalReceived,
      balance: totalPaid - totalOwed - totalSent + totalReceived,
    };
  }

  async getMemberBalances(groupId: string, memberUserIds: string[]) {
    const results: Record<
      string,
      {
        totalPaid: number;
        totalOwed: number;
        totalSent: number;
        totalReceived: number;
        balance: number;
      }
    > = {};

    await Promise.all(
      memberUserIds.map(async (userId) => {
        results[userId] = await this.getUserBalance(groupId, userId);
      }),
    );

    return results;
  }
}
