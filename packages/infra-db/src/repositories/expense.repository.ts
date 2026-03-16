import { eq, sql, desc } from "drizzle-orm";
import type { IExpenseRepository } from "@rakoi/domain/repositories";
import { expenseTable, expensePayerTable, expenseSplitTable, userTable } from "../schema";
import type { DatabaseClient } from "../client";

export class ExpenseRepository implements IExpenseRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    groupId: string;
    description: string;
    amount: number;
    currencyCode: string;
    imageUrl: string | null;
    createdById: string;
    payers: { userId: string; amount: number }[];
    splits: { userId: string; amount: number }[];
  }) {
    const [expense] = await this.db
      .insert(expenseTable)
      .values({
        groupId: data.groupId,
        description: data.description,
        amount: data.amount,
        currencyCode: data.currencyCode,
        imageUrl: data.imageUrl,
        createdById: data.createdById,
      })
      .returning();

    if (!expense) throw new Error("Failed to create expense");

    await this.db.insert(expensePayerTable).values(
      data.payers.map((p) => ({
        expenseId: expense.id,
        userId: p.userId,
        amount: p.amount,
      })),
    );

    await this.db.insert(expenseSplitTable).values(
      data.splits.map((s) => ({
        expenseId: expense.id,
        userId: s.userId,
        amount: s.amount,
      })),
    );

    return expense;
  }

  async update(data: {
    expenseId: string;
    description: string;
    amount: number;
    payers: { userId: string; amount: number }[];
    splits: { userId: string; amount: number }[];
  }) {
    const [updatedExpense] = await this.db
      .update(expenseTable)
      .set({ description: data.description, amount: data.amount })
      .where(eq(expenseTable.id, data.expenseId))
      .returning();

    await this.db.delete(expensePayerTable).where(eq(expensePayerTable.expenseId, data.expenseId));
    await this.db.insert(expensePayerTable).values(
      data.payers.map((p) => ({
        expenseId: data.expenseId,
        userId: p.userId,
        amount: p.amount,
      })),
    );

    await this.db.delete(expenseSplitTable).where(eq(expenseSplitTable.expenseId, data.expenseId));
    await this.db.insert(expenseSplitTable).values(
      data.splits.map((s) => ({
        expenseId: data.expenseId,
        userId: s.userId,
        amount: s.amount,
      })),
    );

    if (!updatedExpense) throw new Error("Failed to update expense");
    return updatedExpense;
  }

  async findByIdAndGroup(expenseId: string, groupId: string) {
    const [expense] = await this.db
      .select()
      .from(expenseTable)
      .where(sql`${expenseTable.id} = ${expenseId} AND ${expenseTable.groupId} = ${groupId}`)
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
        createdAt: expenseTable.createdAt,
      })
      .from(expenseTable)
      .where(eq(expenseTable.groupId, groupId))
      .orderBy(desc(expenseTable.createdAt));

    if (opts?.limit) {
      query = query.limit(opts.limit) as typeof query;
    }

    return query;
  }

  async getPayersForExpense(expenseId: string) {
    return this.db
      .select({
        userId: expensePayerTable.userId,
        name: userTable.name,
        amount: expensePayerTable.amount,
      })
      .from(expensePayerTable)
      .innerJoin(userTable, eq(expensePayerTable.userId, userTable.id))
      .where(eq(expensePayerTable.expenseId, expenseId));
  }

  async getSplitsForExpense(expenseId: string) {
    return this.db
      .select({
        userId: expenseSplitTable.userId,
        name: userTable.name,
        amount: expenseSplitTable.amount,
      })
      .from(expenseSplitTable)
      .innerJoin(userTable, eq(expenseSplitTable.userId, userTable.id))
      .where(eq(expenseSplitTable.expenseId, expenseId));
  }

  async getPayerNamesForExpense(expenseId: string) {
    const payers = await this.db
      .select({ name: userTable.name })
      .from(expensePayerTable)
      .innerJoin(userTable, eq(expensePayerTable.userId, userTable.id))
      .where(eq(expensePayerTable.expenseId, expenseId));
    return payers.map((p) => p.name);
  }

  async getStats(groupId: string) {
    const [stats] = await this.db
      .select({
        totalExpenses: sql<number>`COALESCE(sum(${expenseTable.amount}), 0)::int`,
        expenseCount: sql<number>`count(*)::int`,
      })
      .from(expenseTable)
      .where(eq(expenseTable.groupId, groupId));
    return {
      totalExpenses: stats?.totalExpenses ?? 0,
      expenseCount: stats?.expenseCount ?? 0,
    };
  }
}
