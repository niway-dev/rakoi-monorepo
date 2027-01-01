import { eq, and, isNull, isNotNull, asc, sql } from "drizzle-orm";
import type { IRecurringBillRepository } from "@rakoi/domain/repositories";
import { recurringBillTable, recurringBillEntryTable, ledgerEntryTable } from "../schema";
import type { PendingBillCard, PaidBillCard, IncomeCard } from "@rakoi/domain/types";
import type { LedgerEntryType } from "@rakoi/domain/constants";
import type { DatabaseClient } from "../client";

export class RecurringBillRepository implements IRecurringBillRepository {
  constructor(private db: DatabaseClient) {}

  async createBill(data: Parameters<IRecurringBillRepository["createBill"]>[0]) {
    const [bill] = await this.db
      .insert(recurringBillTable)
      .values({
        userId: data.userId,
        name: data.name,
        amount: data.amount,
        currency: data.currency,
        category: data.category,
        ...(data.type !== undefined && { type: data.type }),
        dueDayOfMonth: data.dueDayOfMonth,
        ...(data.active !== undefined && { active: data.active }),
      })
      .returning();
    if (!bill) throw new Error("Failed to create recurring bill");
    return bill;
  }

  async findBillById(id: string) {
    const [bill] = await this.db
      .select()
      .from(recurringBillTable)
      .where(and(eq(recurringBillTable.id, id), isNull(recurringBillTable.deletedAt)))
      .limit(1);
    return bill ?? null;
  }

  async findActiveBillsByUserId(userId: string, opts?: { type?: LedgerEntryType }) {
    const conditions = [
      eq(recurringBillTable.userId, userId),
      eq(recurringBillTable.active, true),
      isNull(recurringBillTable.deletedAt),
    ];
    if (opts?.type) conditions.push(eq(recurringBillTable.type, opts.type));
    return this.db
      .select()
      .from(recurringBillTable)
      .where(and(...conditions));
  }

  async findAllBillsByUserId(userId: string, opts?: { type?: LedgerEntryType }) {
    const conditions = [
      eq(recurringBillTable.userId, userId),
      isNull(recurringBillTable.deletedAt),
    ];
    if (opts?.type) conditions.push(eq(recurringBillTable.type, opts.type));
    return this.db
      .select()
      .from(recurringBillTable)
      .where(and(...conditions))
      .orderBy(asc(recurringBillTable.createdAt));
  }

  async findPendingBillCardsForMonth(
    userId: string,
    month: string,
    opts?: { type?: LedgerEntryType },
  ): Promise<PendingBillCard[]> {
    const conditions = [
      eq(recurringBillEntryTable.userId, userId),
      eq(recurringBillEntryTable.month, month),
      isNull(recurringBillEntryTable.paidAt),
      isNull(recurringBillEntryTable.deletedAt),
      isNull(recurringBillTable.deletedAt),
    ];
    if (opts?.type) conditions.push(eq(recurringBillTable.type, opts.type));
    const rows = await this.db
      .select({
        entryId: ledgerEntryTable.id,
        billEntryId: recurringBillEntryTable.id,
        billId: recurringBillTable.id,
        name: recurringBillTable.name,
        category: recurringBillTable.category,
        amount: sql<number>`COALESCE(${recurringBillEntryTable.amountOverride}, ${recurringBillTable.amount})`,
        baseAmount: recurringBillTable.amount,
        currency: sql<string>`COALESCE(${ledgerEntryTable.currency}, ${recurringBillTable.currency})`,
        dueDate: recurringBillEntryTable.dueDate,
        note: recurringBillEntryTable.note,
        status: sql<string>`COALESCE(${ledgerEntryTable.status}, 'pending')`,
      })
      .from(recurringBillEntryTable)
      .innerJoin(
        recurringBillTable,
        eq(recurringBillEntryTable.recurringBillId, recurringBillTable.id),
      )
      .leftJoin(ledgerEntryTable, eq(ledgerEntryTable.sourceId, recurringBillEntryTable.id))
      .where(and(...conditions))
      .orderBy(asc(recurringBillEntryTable.dueDate));
    return rows;
  }

  async findPaidBillCardsForMonth(
    userId: string,
    month: string,
    opts?: { type?: LedgerEntryType },
  ): Promise<PaidBillCard[]> {
    const conditions = [
      eq(recurringBillEntryTable.userId, userId),
      eq(recurringBillEntryTable.month, month),
      isNotNull(recurringBillEntryTable.paidAt),
      isNull(recurringBillEntryTable.deletedAt),
      isNull(recurringBillTable.deletedAt),
    ];
    if (opts?.type) conditions.push(eq(recurringBillTable.type, opts.type));
    const rows = await this.db
      .select({
        entryId: ledgerEntryTable.id,
        billEntryId: recurringBillEntryTable.id,
        billId: recurringBillTable.id,
        name: recurringBillTable.name,
        category: recurringBillTable.category,
        amount: sql<number>`COALESCE(${ledgerEntryTable.amount}, ${recurringBillEntryTable.amountOverride}, ${recurringBillTable.amount})`,
        baseAmount: recurringBillTable.amount,
        currency: sql<string>`COALESCE(${ledgerEntryTable.currency}, ${recurringBillTable.currency})`,
        dueDate: recurringBillEntryTable.dueDate,
        note: sql<
          string | null
        >`COALESCE(${ledgerEntryTable.note}, ${recurringBillEntryTable.note})`,
        status: sql<string>`COALESCE(${ledgerEntryTable.status}, 'confirmed')`,
        paidAt: recurringBillEntryTable.paidAt,
      })
      .from(recurringBillEntryTable)
      .innerJoin(
        recurringBillTable,
        eq(recurringBillEntryTable.recurringBillId, recurringBillTable.id),
      )
      .leftJoin(ledgerEntryTable, eq(ledgerEntryTable.sourceId, recurringBillEntryTable.id))
      .where(and(...conditions))
      .orderBy(asc(recurringBillEntryTable.paidAt));

    return rows.map((row) => ({ ...row, paidAt: row.paidAt! }));
  }

  async findBillCardsForMonth(
    userId: string,
    month: string,
    opts?: { type?: LedgerEntryType },
  ): Promise<IncomeCard[]> {
    const conditions = [
      eq(recurringBillEntryTable.userId, userId),
      eq(recurringBillEntryTable.month, month),
      isNull(recurringBillEntryTable.deletedAt),
      isNull(recurringBillTable.deletedAt),
    ];
    if (opts?.type) conditions.push(eq(recurringBillTable.type, opts.type));

    return this.db
      .select({
        entryId: ledgerEntryTable.id,
        billEntryId: recurringBillEntryTable.id,
        billId: recurringBillTable.id,
        name: recurringBillTable.name,
        category: recurringBillTable.category,
        amount: sql<number>`CASE WHEN ${recurringBillEntryTable.paidAt} IS NULL THEN COALESCE(${recurringBillEntryTable.amountOverride}, ${recurringBillTable.amount}) ELSE COALESCE(${ledgerEntryTable.amount}, ${recurringBillEntryTable.amountOverride}, ${recurringBillTable.amount}) END`,
        baseAmount: recurringBillTable.amount,
        currency: sql<string>`COALESCE(${ledgerEntryTable.currency}, ${recurringBillTable.currency})`,
        dueDate: recurringBillEntryTable.dueDate,
        note: sql<
          string | null
        >`CASE WHEN ${recurringBillEntryTable.paidAt} IS NULL THEN ${recurringBillEntryTable.note} ELSE COALESCE(${ledgerEntryTable.note}, ${recurringBillEntryTable.note}) END`,
        status: sql<string>`COALESCE(${ledgerEntryTable.status}, 'pending')`,
        paidAt: recurringBillEntryTable.paidAt,
      })
      .from(recurringBillEntryTable)
      .innerJoin(
        recurringBillTable,
        eq(recurringBillEntryTable.recurringBillId, recurringBillTable.id),
      )
      .leftJoin(ledgerEntryTable, eq(ledgerEntryTable.sourceId, recurringBillEntryTable.id))
      .where(and(...conditions))
      .orderBy(asc(recurringBillEntryTable.dueDate));
  }

  async deleteBill(id: string, userId: string): Promise<void> {
    await this.db
      .delete(recurringBillTable)
      .where(and(eq(recurringBillTable.id, id), eq(recurringBillTable.userId, userId)));
  }

  async softDeleteBill(billId: string, userId: string): Promise<void> {
    await this.db
      .update(recurringBillTable)
      .set({ deletedAt: new Date() })
      .where(and(eq(recurringBillTable.id, billId), eq(recurringBillTable.userId, userId)));
  }

  async softDeleteBillEntries(billId: string): Promise<{ ids: string[] }> {
    const rows = await this.db
      .update(recurringBillEntryTable)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(recurringBillEntryTable.recurringBillId, billId),
          isNull(recurringBillEntryTable.deletedAt),
        ),
      )
      .returning({ id: recurringBillEntryTable.id });
    return { ids: rows.map((r) => r.id) };
  }

  async updateBill(id: string, data: Parameters<IRecurringBillRepository["updateBill"]>[1]) {
    const [bill] = await this.db
      .update(recurringBillTable)
      .set(data)
      .where(eq(recurringBillTable.id, id))
      .returning();
    if (!bill) throw new Error("Recurring bill not found");
    return bill;
  }

  async createEntry(data: Parameters<IRecurringBillRepository["createEntry"]>[0]) {
    const [entry] = await this.db
      .insert(recurringBillEntryTable)
      .values({
        recurringBillId: data.recurringBillId,
        userId: data.userId,
        month: data.month,
        dueDate: data.dueDate,
      })
      .returning();
    if (!entry) throw new Error("Failed to create bill entry");
    return entry;
  }

  async findEntryById(id: string) {
    const [entry] = await this.db
      .select()
      .from(recurringBillEntryTable)
      .where(and(eq(recurringBillEntryTable.id, id), isNull(recurringBillEntryTable.deletedAt)))
      .limit(1);
    return entry ?? null;
  }

  async findEntryByBillAndMonth(recurringBillId: string, month: string) {
    const [entry] = await this.db
      .select()
      .from(recurringBillEntryTable)
      .where(
        and(
          eq(recurringBillEntryTable.recurringBillId, recurringBillId),
          eq(recurringBillEntryTable.month, month),
          isNull(recurringBillEntryTable.deletedAt),
        ),
      )
      .limit(1);
    return entry ?? null;
  }

  async findPendingEntriesByUserId(userId: string, month: string) {
    return this.db
      .select()
      .from(recurringBillEntryTable)
      .where(
        and(
          eq(recurringBillEntryTable.userId, userId),
          eq(recurringBillEntryTable.month, month),
          isNull(recurringBillEntryTable.paidAt),
          isNull(recurringBillEntryTable.deletedAt),
        ),
      );
  }

  async markEntryPaid(id: string, data: { paidAt: Date; ledgerEntryId: string }) {
    const [entry] = await this.db
      .update(recurringBillEntryTable)
      .set({ paidAt: data.paidAt, ledgerEntryId: data.ledgerEntryId })
      .where(eq(recurringBillEntryTable.id, id))
      .returning();
    if (!entry) throw new Error("Bill entry not found");
    return entry;
  }

  async updateBillEntryOverride(
    billEntryId: string,
    userId: string,
    amountOverride: number | null,
    note: string | null,
  ) {
    const [entry] = await this.db
      .update(recurringBillEntryTable)
      .set({ amountOverride, note })
      .where(
        and(
          eq(recurringBillEntryTable.id, billEntryId),
          eq(recurringBillEntryTable.userId, userId),
        ),
      )
      .returning();
    if (!entry) throw new Error("Bill entry not found");
    return entry;
  }

  async unconfirmBillEntry(billEntryId: string, userId: string): Promise<void> {
    await this.db
      .update(recurringBillEntryTable)
      .set({ paidAt: null })
      .where(
        and(
          eq(recurringBillEntryTable.id, billEntryId),
          eq(recurringBillEntryTable.userId, userId),
        ),
      );
  }

  async findAllActiveUserIds(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ userId: recurringBillTable.userId })
      .from(recurringBillTable)
      .where(and(eq(recurringBillTable.active, true), isNull(recurringBillTable.deletedAt)));
    return rows.map((r) => r.userId);
  }
}
