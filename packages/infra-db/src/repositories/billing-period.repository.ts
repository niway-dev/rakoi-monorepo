import { eq, desc, and } from "drizzle-orm";
import type { IBillingPeriodRepository } from "@rakoi/domain/repositories";
import { billingPeriodTable } from "../schema";
import type { DatabaseClient } from "../client";

export class BillingPeriodRepository implements IBillingPeriodRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    groupId: string;
    periodStart: Date;
    periodEnd: Date;
    totalAmount: number;
    expenseId?: string | null;
    status?: string;
  }) {
    const [period] = await this.db
      .insert(billingPeriodTable)
      .values({
        groupId: data.groupId,
        periodStart: data.periodStart,
        periodEnd: data.periodEnd,
        totalAmount: data.totalAmount,
        expenseId: data.expenseId ?? null,
        status: data.status ?? "active",
      })
      .returning();
    if (!period) throw new Error("Failed to create billing period");
    return period;
  }

  async findById(id: string) {
    const [period] = await this.db
      .select()
      .from(billingPeriodTable)
      .where(eq(billingPeriodTable.id, id));
    return period ?? null;
  }

  async findByGroupId(groupId: string) {
    return this.db
      .select()
      .from(billingPeriodTable)
      .where(eq(billingPeriodTable.groupId, groupId))
      .orderBy(desc(billingPeriodTable.periodStart));
  }

  async findActiveByGroupId(groupId: string) {
    return this.db
      .select()
      .from(billingPeriodTable)
      .where(and(eq(billingPeriodTable.groupId, groupId), eq(billingPeriodTable.status, "active")))
      .orderBy(desc(billingPeriodTable.periodStart));
  }

  async updateStatus(id: string, status: string) {
    await this.db.update(billingPeriodTable).set({ status }).where(eq(billingPeriodTable.id, id));
  }

  async updateExpenseId(id: string, expenseId: string) {
    await this.db
      .update(billingPeriodTable)
      .set({ expenseId })
      .where(eq(billingPeriodTable.id, id));
  }
}
