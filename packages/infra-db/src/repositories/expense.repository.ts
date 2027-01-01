import { eq, sql, desc, isNull, and, inArray, gte, notExists } from "drizzle-orm";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import type { IExpenseRepository } from "@rakoi/domain/repositories";
import {
  expenseTable,
  expensePayerTable,
  expenseSplitTable,
  groupMemberTable,
  groupTable,
  paymentTable,
  settlementTable,
} from "../schema";
import type { DatabaseClient } from "../client";

export class ExpenseRepository implements IExpenseRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    groupId: string;
    description: string;
    amount: number;
    currencyCode: string;
    splitType: string;
    imageUrl: string | null;
    createdById: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number; extraAmount?: number }[];
  }) {
    const [expense] = await this.db
      .insert(expenseTable)
      .values({
        groupId: data.groupId,
        description: data.description,
        amount: data.amount,
        currencyCode: data.currencyCode,
        splitType: data.splitType,
        imageUrl: data.imageUrl,
        createdById: data.createdById,
      })
      .returning();

    if (!expense) throw new Error("Failed to create expense");

    await this.db.insert(expensePayerTable).values(
      data.payers.map((p) => ({
        expenseId: expense.id,
        memberId: p.memberId,
        amount: p.amount,
      })),
    );

    await this.db.insert(expenseSplitTable).values(
      data.splits.map((s) => ({
        expenseId: expense.id,
        memberId: s.memberId,
        amount: s.amount,
        extraAmount: s.extraAmount ?? 0,
      })),
    );

    return expense;
  }

  async update(data: {
    expenseId: string;
    description: string;
    amount: number;
    currencyCode: string;
    splitType: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number; extraAmount?: number }[];
    expectedCurrencyCode: string;
    currencyChangeGuard?: {
      groupId: string;
      createdAfter: Date;
    };
  }): Promise<
    | { status: "updated"; expense: typeof expenseTable.$inferSelect }
    | { status: "notFound" }
    | { status: "currencyLocked" }
    | { status: "currencyConflict" }
  > {
    const conditions = [
      eq(expenseTable.id, data.expenseId),
      eq(expenseTable.currencyCode, data.expectedCurrencyCode),
    ];
    if (data.currencyChangeGuard) {
      const guard = data.currencyChangeGuard;
      const blockingPayment = this.db
        .select({ id: paymentTable.id })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
        .where(
          this.blockingPaymentConditions({
            groupId: guard.groupId,
            currencyCode: data.expectedCurrencyCode,
            createdAfter: guard.createdAfter,
          }),
        );
      conditions.push(notExists(blockingPayment));
    }

    try {
      // One batch = one transaction. The update stamps updatedAt with the
      // transaction timestamp; the assertion then divides by zero (SQLSTATE
      // 22012) when no row carries that stamp, rolling back the whole batch.
      const [updateResult] = await this.db.batch([
        this.db
          .update(expenseTable)
          .set({
            description: data.description,
            amount: data.amount,
            currencyCode: data.currencyCode,
            splitType: data.splitType,
            updatedAt: sql`now()`,
          })
          .where(and(...conditions))
          .returning(),
        this.db
          .select({ ok: sql`1 / count(*)` })
          .from(expenseTable)
          .where(and(eq(expenseTable.id, data.expenseId), sql`${expenseTable.updatedAt} = now()`)),
        this.db.delete(expensePayerTable).where(eq(expensePayerTable.expenseId, data.expenseId)),
        this.db.insert(expensePayerTable).values(
          data.payers.map((p) => ({
            expenseId: data.expenseId,
            memberId: p.memberId,
            amount: p.amount,
          })),
        ),
        this.db.delete(expenseSplitTable).where(eq(expenseSplitTable.expenseId, data.expenseId)),
        this.db.insert(expenseSplitTable).values(
          data.splits.map((s) => ({
            expenseId: data.expenseId,
            memberId: s.memberId,
            amount: s.amount,
            extraAmount: s.extraAmount ?? 0,
          })),
        ),
      ]);

      const updatedExpense = updateResult[0];
      if (!updatedExpense) {
        return this.classifyFailedUpdate(data.expenseId, data.expectedCurrencyCode);
      }
      return { status: "updated", expense: updatedExpense };
    } catch (error) {
      if (!isDivisionByZero(error)) throw error;
      return this.classifyFailedUpdate(data.expenseId, data.expectedCurrencyCode);
    }
  }

  private async classifyFailedUpdate(
    expenseId: string,
    expectedCurrencyCode: string,
  ): Promise<
    { status: "notFound" } | { status: "currencyLocked" } | { status: "currencyConflict" }
  > {
    const [current] = await this.db
      .select({ currencyCode: expenseTable.currencyCode })
      .from(expenseTable)
      .where(and(eq(expenseTable.id, expenseId), isNull(expenseTable.deletedAt)))
      .limit(1);
    if (!current) return { status: "notFound" };
    if (current.currencyCode !== expectedCurrencyCode) return { status: "currencyConflict" };
    return { status: "currencyLocked" };
  }

  private blockingPaymentConditions(data: {
    groupId: string;
    currencyCode: string;
    createdAfter: Date;
  }) {
    return and(
      eq(settlementTable.groupId, data.groupId),
      inArray(paymentTable.status, [
        PAYMENT_STATUSES.CONFIRMED,
        PAYMENT_STATUSES.PAYMENT_SUBMITTED,
      ]),
      isNull(paymentTable.deletedAt),
      isNull(settlementTable.deletedAt),
      sql`coalesce(${settlementTable.fromCurrency}, ${groupTable.currencyCode}) = ${data.currencyCode}`,
      gte(paymentTable.createdAt, data.createdAfter),
    );
  }

  async findByIdAndGroup(expenseId: string, groupId: string) {
    const [expense] = await this.db
      .select()
      .from(expenseTable)
      .where(
        and(
          eq(expenseTable.id, expenseId),
          eq(expenseTable.groupId, groupId),
          isNull(expenseTable.deletedAt),
        ),
      )
      .limit(1);
    return expense ?? null;
  }

  async findByGroupId(groupId: string, opts?: { limit?: number; orderDesc?: boolean }) {
    let query = this.db
      .select({
        id: expenseTable.id,
        description: expenseTable.description,
        amount: expenseTable.amount,
        currencyCode: expenseTable.currencyCode,
        splitType: expenseTable.splitType,
        createdAt: expenseTable.createdAt,
      })
      .from(expenseTable)
      .where(and(eq(expenseTable.groupId, groupId), isNull(expenseTable.deletedAt)))
      .orderBy(desc(expenseTable.createdAt));

    if (opts?.limit) {
      query = query.limit(opts.limit) as typeof query;
    }

    return query;
  }

  async getPayersForExpense(expenseId: string) {
    return this.db
      .select({
        memberId: expensePayerTable.memberId,
        displayName: groupMemberTable.displayName,
        amount: expensePayerTable.amount,
      })
      .from(expensePayerTable)
      .innerJoin(groupMemberTable, eq(expensePayerTable.memberId, groupMemberTable.id))
      .where(eq(expensePayerTable.expenseId, expenseId));
  }

  async getSplitsForExpense(expenseId: string) {
    return this.db
      .select({
        memberId: expenseSplitTable.memberId,
        displayName: groupMemberTable.displayName,
        amount: expenseSplitTable.amount,
        extraAmount: expenseSplitTable.extraAmount,
      })
      .from(expenseSplitTable)
      .innerJoin(groupMemberTable, eq(expenseSplitTable.memberId, groupMemberTable.id))
      .where(eq(expenseSplitTable.expenseId, expenseId));
  }

  async getPayersForExpenses(expenseIds: string[]) {
    if (expenseIds.length === 0) return [];
    return this.db
      .select({
        expenseId: expensePayerTable.expenseId,
        memberId: expensePayerTable.memberId,
        displayName: groupMemberTable.displayName,
        amount: expensePayerTable.amount,
      })
      .from(expensePayerTable)
      .innerJoin(groupMemberTable, eq(expensePayerTable.memberId, groupMemberTable.id))
      .where(inArray(expensePayerTable.expenseId, expenseIds));
  }

  async getSplitsForExpenses(expenseIds: string[]) {
    if (expenseIds.length === 0) return [];
    return this.db
      .select({
        expenseId: expenseSplitTable.expenseId,
        memberId: expenseSplitTable.memberId,
        displayName: groupMemberTable.displayName,
        amount: expenseSplitTable.amount,
        extraAmount: expenseSplitTable.extraAmount,
      })
      .from(expenseSplitTable)
      .innerJoin(groupMemberTable, eq(expenseSplitTable.memberId, groupMemberTable.id))
      .where(inArray(expenseSplitTable.expenseId, expenseIds));
  }

  async getPayerNamesForExpense(expenseId: string) {
    const payers = await this.db
      .select({ displayName: groupMemberTable.displayName })
      .from(expensePayerTable)
      .innerJoin(groupMemberTable, eq(expensePayerTable.memberId, groupMemberTable.id))
      .where(eq(expensePayerTable.expenseId, expenseId));
    return payers.map((p) => p.displayName);
  }

  async getStats(groupId: string) {
    const rows = await this.db
      .select({
        currency: expenseTable.currencyCode,
        groupCurrency: groupTable.currencyCode,
        total: sql<number>`COALESCE(sum(${expenseTable.amount}), 0)`.mapWith(Number),
        expenseCount: sql<number>`count(*)::int`,
      })
      .from(expenseTable)
      .innerJoin(groupTable, eq(expenseTable.groupId, groupTable.id))
      .where(and(eq(expenseTable.groupId, groupId), isNull(expenseTable.deletedAt)))
      .groupBy(expenseTable.currencyCode, groupTable.currencyCode);

    let totalExpenses = 0;
    let expenseCount = 0;
    const totalsByCurrency: { currency: string; amountMinor: number }[] = [];
    for (const row of rows) {
      totalsByCurrency.push({ currency: row.currency, amountMinor: row.total });
      expenseCount += row.expenseCount;
      if (row.currency === row.groupCurrency) totalExpenses += row.total;
    }
    totalsByCurrency.sort((a, b) => a.currency.localeCompare(b.currency));
    return { totalExpenses, expenseCount, totalsByCurrency };
  }

  async getStatsByGroupIds(groupIds: string[]) {
    if (groupIds.length === 0) return {};
    const rows = await this.db
      .select({
        groupId: expenseTable.groupId,
        currency: expenseTable.currencyCode,
        groupCurrency: groupTable.currencyCode,
        total: sql<number>`COALESCE(sum(${expenseTable.amount}), 0)`.mapWith(Number),
        expenseCount: sql<number>`count(*)::int`,
      })
      .from(expenseTable)
      .innerJoin(groupTable, eq(expenseTable.groupId, groupTable.id))
      .where(and(inArray(expenseTable.groupId, groupIds), isNull(expenseTable.deletedAt)))
      .groupBy(expenseTable.groupId, expenseTable.currencyCode, groupTable.currencyCode);
    const result: Record<
      string,
      {
        totalExpenses: number;
        expenseCount: number;
        totalsByCurrency: { currency: string; amountMinor: number }[];
      }
    > = {};
    for (const row of rows) {
      const entry = result[row.groupId] ?? {
        totalExpenses: 0,
        expenseCount: 0,
        totalsByCurrency: [],
      };
      entry.expenseCount += row.expenseCount;
      entry.totalsByCurrency.push({ currency: row.currency, amountMinor: row.total });
      if (row.currency === row.groupCurrency) entry.totalExpenses += row.total;
      result[row.groupId] = entry;
    }
    for (const entry of Object.values(result)) {
      entry.totalsByCurrency.sort((a, b) => a.currency.localeCompare(b.currency));
    }
    return result;
  }

  async hasBlockingPaymentForCurrencyChange(data: {
    groupId: string;
    currencyCode: string;
    createdAfter: Date;
  }) {
    const [row] = await this.db
      .select({ id: paymentTable.id })
      .from(paymentTable)
      .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
      .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
      .where(this.blockingPaymentConditions(data))
      .limit(1);
    return row !== undefined;
  }

  async delete(expenseId: string) {
    await this.db
      .update(expenseTable)
      .set({ deletedAt: new Date() })
      .where(eq(expenseTable.id, expenseId));
  }
}

function isDivisionByZero(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (candidate.code === "22012") return true;
    current = candidate.cause;
  }
  return false;
}
