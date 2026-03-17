import { eq, sql } from "drizzle-orm";
import type { MemberBalance } from "@rakoi/domain/types";
import type { IBalanceRepository } from "@rakoi/domain/repositories";
import { expenseTable, expensePayerTable, expenseSplitTable, settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class BalanceRepository implements IBalanceRepository {
  constructor(private db: DatabaseClient) {}

  async getMemberBalance(groupId: string, memberId: string): Promise<MemberBalance> {
    const all = await this.getAllMemberBalances(groupId, [memberId]);
    return all[memberId]!;
  }

  async getAllMemberBalances(
    groupId: string,
    memberIds: string[],
  ): Promise<Record<string, MemberBalance>> {
    if (memberIds.length === 0) return {};

    const [paidRows, owedRows, sentRows, receivedRows] = await Promise.all([
      this.db
        .select({
          memberId: expensePayerTable.memberId,
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int`,
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(sql`${expenseTable.groupId} = ${groupId} AND ${expenseTable.deletedAt} IS NULL`)
        .groupBy(expensePayerTable.memberId),
      this.db
        .select({
          memberId: expenseSplitTable.memberId,
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int`,
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(sql`${expenseTable.groupId} = ${groupId} AND ${expenseTable.deletedAt} IS NULL`)
        .groupBy(expenseSplitTable.memberId),
      this.db
        .select({
          memberId: settlementTable.fromMemberId,
          total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int`,
        })
        .from(settlementTable)
        .where(sql`${settlementTable.groupId} = ${groupId}`)
        .groupBy(settlementTable.fromMemberId),
      this.db
        .select({
          memberId: settlementTable.toMemberId,
          total: sql<number>`COALESCE(sum(${settlementTable.amount}), 0)::int`,
        })
        .from(settlementTable)
        .where(sql`${settlementTable.groupId} = ${groupId}`)
        .groupBy(settlementTable.toMemberId),
    ]);

    const toMap = (rows: { memberId: string; total: number }[]) =>
      new Map(rows.map((r) => [r.memberId, r.total]));

    const paidMap = toMap(paidRows);
    const owedMap = toMap(owedRows);
    const sentMap = toMap(sentRows);
    const receivedMap = toMap(receivedRows);

    const results: Record<string, MemberBalance> = {};
    for (const memberId of memberIds) {
      const totalPaid = paidMap.get(memberId) ?? 0;
      const totalOwed = owedMap.get(memberId) ?? 0;
      const totalSent = sentMap.get(memberId) ?? 0;
      const totalReceived = receivedMap.get(memberId) ?? 0;
      results[memberId] = {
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
