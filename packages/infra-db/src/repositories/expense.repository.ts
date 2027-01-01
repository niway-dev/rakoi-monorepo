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
    currencyGuard?: {
      expectedCurrencyCode: string;
      groupId: string;
      createdAfter: Date;
    };
  }): Promise<
    | { status: "updated"; expense: typeof expenseTable.$inferSelect }
    | { status: "currencyLocked" }
    | { status: "currencyConflict" }
  > {
    const setFields = {
      description: data.description,
      amount: data.amount,
      currencyCode: data.currencyCode,
      splitType: data.splitType,
    };

    if (data.currencyGuard) {
      const guard = data.currencyGuard;
      const blockingPayment = this.db
        .select({ id: paymentTable.id })
        .from(paymentTable)
        .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
        .innerJoin(groupTable, eq(settlementTable.groupId, groupTable.id))
        .where(
          this.blockingPaymentConditions({
            groupId: guard.groupId,
            currencyCode: guard.expectedCurrencyCode,
            createdAfter: guard.createdAfter,
          }),
        );

      // One conditional statement: only write if the stored row still has the
      // old currency and no blocking payment exists for it.
      const [updatedExpense] = await this.db
        .update(expenseTable)
        .set(setFields)
        .where(
          and(
            eq(expenseTable.id, data.expenseId),
            eq(expenseTable.currencyCode, guard.expectedCurrencyCode),
            notExists(blockingPayment),
          ),
        )
        .returning();

      if (!updatedExpense) {
        const [current] = await this.db
          .select({ currencyCode: expenseTable.currencyCode })
          .from(expenseTable)
          .where(eq(expenseTable.id, data.expenseId))
          .limit(1);
        if (current && current.currencyCode !== guard.expectedCurrencyCode) {
          return { status: "currencyConflict" };
        }
        return { status: "currencyLocked" };
      }

      // Nothing above this point was written when the guard refused the
      // change; now replace payers and splits.
      await this.replacePayersAndSplits(data);
      return { status: "updated", expense: updatedExpense };
    }

    const [updateResult] = await this.db.batch([
      this.db
        .update(expenseTable)
        .set(setFields)
        .where(eq(expenseTable.id, data.expenseId))
        .returning(),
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
    if (!updatedExpense) throw new Error("Failed to update expense");
    return { status: "updated", expense: updatedExpense };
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

  private async replacePayersAndSplits(data: {
    expenseId: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number; extraAmount?: number }[];
  }) {
    await this.db.batch([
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
