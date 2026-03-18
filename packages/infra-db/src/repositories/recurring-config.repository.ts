import { eq, desc, and } from "drizzle-orm";
import type { RecurringConfig } from "@rakoi/domain/types";
import type { IRecurringConfigRepository } from "@rakoi/domain/repositories";
import { recurringConfigTable } from "../schema";
import type { DatabaseClient } from "../client";

export class RecurringConfigRepository implements IRecurringConfigRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    groupId: string;
    name: string;
    amount: number;
    frequency: string;
    billingDay: number;
    splitMode: string;
    customSplits?: string | null;
    payerId: string;
    memberIds?: string | null;
    startDate: Date;
  }) {
    const [config] = await this.db
      .insert(recurringConfigTable)
      .values({
        groupId: data.groupId,
        name: data.name,
        amount: data.amount,
        frequency: data.frequency,
        billingDay: data.billingDay,
        splitMode: data.splitMode,
        customSplits: data.customSplits ?? null,
        payerId: data.payerId,
        memberIds: data.memberIds ?? null,
        startDate: data.startDate,
      })
      .returning();
    if (!config) throw new Error("Failed to create recurring config");
    return config;
  }

  async findById(id: string) {
    const [config] = await this.db
      .select()
      .from(recurringConfigTable)
      .where(eq(recurringConfigTable.id, id));
    return config ?? null;
  }

  async findByGroupId(groupId: string) {
    return this.db
      .select()
      .from(recurringConfigTable)
      .where(eq(recurringConfigTable.groupId, groupId))
      .orderBy(desc(recurringConfigTable.createdAt));
  }

  async findActiveByGroupId(groupId: string) {
    return this.db
      .select()
      .from(recurringConfigTable)
      .where(
        and(eq(recurringConfigTable.groupId, groupId), eq(recurringConfigTable.isActive, true)),
      )
      .orderBy(desc(recurringConfigTable.createdAt));
  }

  async update(id: string, data: Partial<Omit<RecurringConfig, "id" | "createdAt">>) {
    await this.db.update(recurringConfigTable).set(data).where(eq(recurringConfigTable.id, id));
  }

  async setActive(id: string, isActive: boolean) {
    await this.db
      .update(recurringConfigTable)
      .set({ isActive })
      .where(eq(recurringConfigTable.id, id));
  }
}
