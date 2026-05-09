import { eq, and, isNull } from "drizzle-orm";
import type { IRecurringBillRepository } from "@rakoi/domain/repositories";
import { recurringBillTable, recurringBillEntryTable } from "../schema";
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
        dueDayOfMonth: data.dueDayOfMonth,
      })
      .returning();
    if (!bill) throw new Error("Failed to create recurring bill");
    return bill;
  }

  async findBillById(id: string) {
    const [bill] = await this.db
      .select()
      .from(recurringBillTable)
      .where(eq(recurringBillTable.id, id))
      .limit(1);
    return bill ?? null;
  }

  async findActiveBillsByUserId(userId: string) {
    return this.db
      .select()
      .from(recurringBillTable)
      .where(and(eq(recurringBillTable.userId, userId), eq(recurringBillTable.active, true)));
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

  async findEntryByBillAndMonth(recurringBillId: string, month: string) {
    const [entry] = await this.db
      .select()
      .from(recurringBillEntryTable)
      .where(
        and(
          eq(recurringBillEntryTable.recurringBillId, recurringBillId),
          eq(recurringBillEntryTable.month, month),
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
}
