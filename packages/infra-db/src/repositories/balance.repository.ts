import { eq, sql } from "drizzle-orm";
import type { MemberBalance } from "@rakoi/domain/types";
import type { IBalanceRepository } from "@rakoi/domain/repositories";
import { expenseTable, expensePayerTable, expenseSplitTable, settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class BalanceRepository implements IBalanceRepository {
  constructor(private db: DatabaseClient) {}

  async getUserBalance(groupId: string, userId: string): Promise<MemberBalance> {
    const all = await this.getMemberBalances(groupId, [userId]);
    return all[userId]!;
  }

  async getMemberBalances(
    groupId: string,
    memberUserIds: string[],
  ): Promise<Record<string, MemberBalance>> {
    if (memberUserIds.length === 0) return {};

    const [paidRows, owedRows, sentRows, receivedRows] = await Promise.all([
      this.db
        .select({
          userId: expensePayerTable.userId,
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int`,
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(sql`${expenseTable.groupId} = ${groupId}`)
        .groupBy(expensePayerTable.userId),
      this.db
        .select({
          userId: expenseSplitTable.userId,
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int`,
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(sql`${expenseTable.groupId} = ${groupId}`)
        .groupBy(expenseSplitTable.userId),
      this.db
        .select({
          userId: settlementTable.fromUserId,
          total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int`,
        })
        .from(settlementTable)
        .where(sql`${settlementTable.groupId} = ${groupId}`)
        .groupBy(settlementTable.fromUserId),
      this.db
        .select({
          userId: settlementTable.toUserId,
          total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int`,
        })
        .from(settlementTable)
        .where(sql`${settlementTable.groupId} = ${groupId}`)
        .groupBy(settlementTable.toUserId),
    ]);

    const toMap = (rows: { userId: string; total: number }[]) =>
      new Map(rows.map((r) => [r.userId, r.total]));

    const paidMap = toMap(paidRows);
    const owedMap = toMap(owedRows);
    const sentMap = toMap(sentRows);
    const receivedMap = toMap(receivedRows);

    const results: Record<string, MemberBalance> = {};
    for (const userId of memberUserIds) {
      const totalPaid = paidMap.get(userId) ?? 0;
      const totalOwed = owedMap.get(userId) ?? 0;
      const totalSent = sentMap.get(userId) ?? 0;
      const totalReceived = receivedMap.get(userId) ?? 0;
      results[userId] = {
        totalPaid,
        totalOwed,
        totalSent,
        totalReceived,
        balance: totalPaid - totalOwed - totalSent + totalReceived,
      };
    }

    return results;
  }
}
