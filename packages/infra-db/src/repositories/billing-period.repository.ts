import { eq, desc, and } from "drizzle-orm";
import type { IBillingPeriodRepository } from "@rakoi/domain/repositories";
import { billingPeriodTable } from "../schema";
import type { DatabaseClient } from "../client";

export class BillingPeriodRepository implements IBillingPeriodRepository {
  constructor(private db: DatabaseClient) {}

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

  async findLatestByConfigId(configId: string) {
    const [period] = await this.db
      .select()
      .from(billingPeriodTable)
      .where(eq(billingPeriodTable.recurringConfigId, configId))
      .orderBy(desc(billingPeriodTable.periodStart))
      .limit(1);
    return period ?? null;
  }

  async updateStatus(id: string, status: string) {
    await this.db.update(billingPeriodTable).set({ status }).where(eq(billingPeriodTable.id, id));
  }
}
