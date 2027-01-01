import { eq, sql } from "drizzle-orm";
import type { MemberBalance } from "@rakoi/domain/types";
import type { IBalanceRepository } from "@rakoi/domain/repositories";
import type { CurrencySums } from "@rakoi/domain/balances";
import {
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
  settlementTable,
  paymentTable,
} from "../schema";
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
      // totalSent: sum of confirmed payments where the member is the debtor
      this.db
        .select({
          memberId: settlementTable.debtorId,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)::int`,
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${paymentTable.status} = 'confirmed' AND ${settlementTable.deletedAt} IS NULL`,
        )
        .groupBy(settlementTable.debtorId),
      // totalReceived: sum of confirmed payments where the member is the creditor
      this.db
        .select({
          memberId: settlementTable.creditorId,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)::int`,
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .where(
          sql`${settlementTable.groupId} = ${groupId} AND ${paymentTable.status} = 'confirmed' AND ${settlementTable.deletedAt} IS NULL`,
        )
        .groupBy(settlementTable.creditorId),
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
        balance: totalPaid - totalOwed + totalSent - totalReceived,
      };
    }

    return results;
  }

  async getBalancesForMembers(entries: { groupId: string; memberId: string }[]) {
    if (entries.length === 0) return {};

    const groupIds = [...new Set(entries.map((e) => e.groupId))];
    const confirmed = sql`${settlementTable.groupId} IN ${groupIds} AND ${paymentTable.status} = 'confirmed' AND ${settlementTable.deletedAt} IS NULL`;
    const spent = sql`${expenseTable.groupId} IN ${groupIds} AND ${expenseTable.deletedAt} IS NULL`;

    const [paidRows, owedRows, sentRows, receivedRows] = await Promise.all([
      this.db
        .select({
          groupId: expenseTable.groupId,
          memberId: expensePayerTable.memberId,
          currency: expenseTable.currencyCode,
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)::int`,
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(spent)
        .groupBy(expenseTable.groupId, expensePayerTable.memberId, expenseTable.currencyCode),
      this.db
        .select({
          groupId: expenseTable.groupId,
          memberId: expenseSplitTable.memberId,
          currency: expenseTable.currencyCode,
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)::int`,
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(spent)
        .groupBy(expenseTable.groupId, expenseSplitTable.memberId, expenseTable.currencyCode),
      this.db
        .select({
          groupId: settlementTable.groupId,
          memberId: settlementTable.debtorId,
          currency: settlementTable.fromCurrency,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)::int`,
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .where(confirmed)
        .groupBy(settlementTable.groupId, settlementTable.debtorId, settlementTable.fromCurrency),
      this.db
        .select({
          groupId: settlementTable.groupId,
          memberId: settlementTable.creditorId,
          currency: settlementTable.fromCurrency,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)::int`,
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .where(confirmed)
        .groupBy(settlementTable.groupId, settlementTable.creditorId, settlementTable.fromCurrency),
    ]);

    const sums = new Map<string, Map<string | null, CurrencySums>>();
    const add = (
      field: "totalPaid" | "totalOwed" | "totalSent" | "totalReceived",
      rows: { groupId: string; memberId: string; currency: string | null; total: number }[],
    ) => {
      for (const row of rows) {
        const key = `${row.groupId}:${row.memberId}`;
        const byCurrency = sums.get(key) ?? new Map<string | null, CurrencySums>();
        sums.set(key, byCurrency);
        const entry = byCurrency.get(row.currency) ?? {
          currency: row.currency,
          totalPaid: 0,
          totalOwed: 0,
          totalSent: 0,
          totalReceived: 0,
        };
        byCurrency.set(row.currency, entry);
        entry[field] += row.total;
      }
    };
    add("totalPaid", paidRows);
    add("totalOwed", owedRows);
    add("totalSent", sentRows);
    add("totalReceived", receivedRows);

    const results: Awaited<ReturnType<IBalanceRepository["getBalancesForMembers"]>> = {};
    for (const { groupId, memberId } of entries) {
      const byCurrency = [...(sums.get(`${groupId}:${memberId}`)?.values() ?? [])];
      const total = (field: "totalPaid" | "totalOwed" | "totalSent" | "totalReceived") =>
        byCurrency.reduce((sum, entry) => sum + entry[field], 0);
      const totalPaid = total("totalPaid");
      const totalOwed = total("totalOwed");
      const totalSent = total("totalSent");
      const totalReceived = total("totalReceived");
      results[groupId] = {
        totalPaid,
        totalOwed,
        totalSent,
        totalReceived,
        balance: totalPaid - totalOwed + totalSent - totalReceived,
        byCurrency,
      };
    }

    return results;
  }
}
