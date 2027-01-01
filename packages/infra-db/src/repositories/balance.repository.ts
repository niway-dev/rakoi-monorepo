import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { MemberBalance } from "@rakoi/domain/types";
import type { IBalanceRepository } from "@rakoi/domain/repositories";
import type { CurrencySums } from "@rakoi/domain/balances";
import {
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
  groupTable,
  settlementTable,
  paymentTable,
} from "../schema";
import type { DatabaseClient } from "../client";

const sameAsGroupCurrency = sql`COALESCE(${settlementTable.fromCurrency}, ${groupTable.currencyCode}) = ${groupTable.currencyCode}`;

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

    const expenseScope = and(
      eq(expenseTable.groupId, groupId),
      isNull(expenseTable.deletedAt),
      eq(expenseTable.currencyCode, groupTable.currencyCode),
    );
    const paymentScope = and(
      eq(settlementTable.groupId, groupId),
      eq(paymentTable.status, "confirmed"),
      isNull(settlementTable.deletedAt),
      sameAsGroupCurrency,
    );

    const [paidRows, owedRows, sentRows, receivedRows] = await Promise.all([
      this.db
        .select({
          memberId: expensePayerTable.memberId,
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)`.mapWith(Number),
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .innerJoin(groupTable, eq(expenseTable.groupId, groupTable.id))
        .where(expenseScope)
        .groupBy(expensePayerTable.memberId),
      this.db
        .select({
          memberId: expenseSplitTable.memberId,
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)`.mapWith(Number),
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .innerJoin(groupTable, eq(expenseTable.groupId, groupTable.id))
        .where(expenseScope)
        .groupBy(expenseSplitTable.memberId),
      // totalSent: sum of confirmed payments where the member is the debtor
      this.db
        .select({
          memberId: settlementTable.debtorId,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)`.mapWith(Number),
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
        .where(paymentScope)
        .groupBy(settlementTable.debtorId),
      // totalReceived: sum of confirmed payments where the member is the creditor
      this.db
        .select({
          memberId: settlementTable.creditorId,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)`.mapWith(Number),
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
        .where(paymentScope)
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

  async getBalancesForMembers(
    entries: { groupId: string; memberId: string }[],
  ): Promise<Record<string, MemberBalance & { byCurrency: CurrencySums[] }>> {
    if (entries.length === 0) return {};

    const groupIds = [...new Set(entries.map((e) => e.groupId))];

    const expenseScope = and(
      inArray(expenseTable.groupId, groupIds),
      isNull(expenseTable.deletedAt),
    );
    const paymentScope = and(
      inArray(settlementTable.groupId, groupIds),
      eq(paymentTable.status, "confirmed"),
      isNull(settlementTable.deletedAt),
    );

    const [paidRows, owedRows, sentRows, receivedRows, groupRows] = await Promise.all([
      this.db
        .select({
          groupId: expenseTable.groupId,
          memberId: expensePayerTable.memberId,
          currency: expenseTable.currencyCode,
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)`.mapWith(Number),
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(expenseScope)
        .groupBy(expenseTable.groupId, expensePayerTable.memberId, expenseTable.currencyCode),
      this.db
        .select({
          groupId: expenseTable.groupId,
          memberId: expenseSplitTable.memberId,
          currency: expenseTable.currencyCode,
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)`.mapWith(Number),
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(expenseScope)
        .groupBy(expenseTable.groupId, expenseSplitTable.memberId, expenseTable.currencyCode),
      this.db
        .select({
          groupId: settlementTable.groupId,
          memberId: settlementTable.debtorId,
          currency: settlementTable.fromCurrency,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)`.mapWith(Number),
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .where(paymentScope)
        .groupBy(settlementTable.groupId, settlementTable.debtorId, settlementTable.fromCurrency),
      this.db
        .select({
          groupId: settlementTable.groupId,
          memberId: settlementTable.creditorId,
          currency: settlementTable.fromCurrency,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)`.mapWith(Number),
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .where(paymentScope)
        .groupBy(settlementTable.groupId, settlementTable.creditorId, settlementTable.fromCurrency),
      this.db
        .select({ id: groupTable.id, currencyCode: groupTable.currencyCode })
        .from(groupTable)
        .where(inArray(groupTable.id, groupIds)),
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

    const groupCurrencies = new Map(groupRows.map((g) => [g.id, g.currencyCode]));

    const results: Record<string, MemberBalance & { byCurrency: CurrencySums[] }> = {};
    for (const { groupId, memberId } of entries) {
      const byCurrency = [...(sums.get(`${groupId}:${memberId}`)?.values() ?? [])];
      const groupCurrency = groupCurrencies.get(groupId);
      const inGroupCurrency = byCurrency.filter(
        (entry) => (entry.currency ?? groupCurrency) === groupCurrency,
      );
      const total = (field: "totalPaid" | "totalOwed" | "totalSent" | "totalReceived") =>
        inGroupCurrency.reduce((sum, entry) => sum + entry[field], 0);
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

  async getBalancesByCurrencyForMembers(
    entries: { groupId: string; memberId: string }[],
  ): Promise<{ groupId: string; memberId: string; currency: string; amountMinor: number }[]> {
    if (entries.length === 0) return [];

    const groupIds = [...new Set(entries.map((e) => e.groupId))];
    const requested = new Set(entries.map((e) => `${e.groupId}\u0000${e.memberId}`));

    const expenseScope = and(
      inArray(expenseTable.groupId, groupIds),
      isNull(expenseTable.deletedAt),
    );
    const paymentScope = and(
      inArray(settlementTable.groupId, groupIds),
      eq(paymentTable.status, "confirmed"),
      isNull(settlementTable.deletedAt),
    );
    const settlementCurrency = sql<string>`COALESCE(${settlementTable.fromCurrency}, ${groupTable.currencyCode})`;

    const [paidRows, owedRows, sentRows, receivedRows] = await Promise.all([
      this.db
        .select({
          groupId: expenseTable.groupId,
          memberId: expensePayerTable.memberId,
          currency: expenseTable.currencyCode,
          total: sql<number>`COALESCE(sum(${expensePayerTable.amount}), 0)`.mapWith(Number),
        })
        .from(expensePayerTable)
        .innerJoin(expenseTable, eq(expensePayerTable.expenseId, expenseTable.id))
        .where(expenseScope)
        .groupBy(expenseTable.groupId, expenseTable.currencyCode, expensePayerTable.memberId),
      this.db
        .select({
          groupId: expenseTable.groupId,
          memberId: expenseSplitTable.memberId,
          currency: expenseTable.currencyCode,
          total: sql<number>`COALESCE(sum(${expenseSplitTable.amount}), 0)`.mapWith(Number),
        })
        .from(expenseSplitTable)
        .innerJoin(expenseTable, eq(expenseSplitTable.expenseId, expenseTable.id))
        .where(expenseScope)
        .groupBy(expenseTable.groupId, expenseTable.currencyCode, expenseSplitTable.memberId),
      this.db
        .select({
          groupId: settlementTable.groupId,
          memberId: settlementTable.debtorId,
          currency: settlementCurrency,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)`.mapWith(Number),
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
        .where(paymentScope)
        .groupBy(
          settlementTable.groupId,
          settlementTable.debtorId,
          sql`COALESCE(${settlementTable.fromCurrency}, ${groupTable.currencyCode})`,
        ),
      this.db
        .select({
          groupId: settlementTable.groupId,
          memberId: settlementTable.creditorId,
          currency: settlementCurrency,
          total: sql<number>`COALESCE(sum(${paymentTable.amount}), 0)`.mapWith(Number),
        })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
        .where(paymentScope)
        .groupBy(
          settlementTable.groupId,
          settlementTable.creditorId,
          sql`COALESCE(${settlementTable.fromCurrency}, ${groupTable.currencyCode})`,
        ),
    ]);

    const totals = new Map<
      string,
      { groupId: string; memberId: string; currency: string; amountMinor: number }
    >();
    const bump = (groupId: string, memberId: string, currency: string, delta: number) => {
      const key = `${groupId}\u0000${memberId}\u0000${currency}`;
      const existing = totals.get(key);
      if (existing) existing.amountMinor += delta;
      else totals.set(key, { groupId, memberId, currency, amountMinor: delta });
    };

    for (const r of paidRows) bump(r.groupId, r.memberId, r.currency, r.total);
    for (const r of owedRows) bump(r.groupId, r.memberId, r.currency, -r.total);
    for (const r of sentRows) bump(r.groupId, r.memberId, r.currency, r.total);
    for (const r of receivedRows) bump(r.groupId, r.memberId, r.currency, -r.total);

    return [...totals.values()]
      .filter((b) => b.amountMinor !== 0 && requested.has(`${b.groupId}\u0000${b.memberId}`))
      .sort(
        (a, b) =>
          a.groupId.localeCompare(b.groupId) ||
          a.memberId.localeCompare(b.memberId) ||
          a.currency.localeCompare(b.currency),
      );
  }
}
