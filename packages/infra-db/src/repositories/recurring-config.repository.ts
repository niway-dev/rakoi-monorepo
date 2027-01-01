import { eq, desc, and, isNull, lte, or, getTableColumns } from "drizzle-orm";
import type { RecurringConfig } from "@rakoi/domain/types";
import type { IRecurringConfigRepository } from "@rakoi/domain/repositories";
import { groupTable, recurringConfigTable } from "../schema";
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
    nextDueDate: Date | null;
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
        nextDueDate: data.nextDueDate,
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

  async setActive(id: string, isActive: boolean, nextDueDate: Date | null) {
    await this.db
      .update(recurringConfigTable)
      .set({ isActive, nextDueDate })
      .where(eq(recurringConfigTable.id, id));
  }

  async findDue(today: Date) {
    const rows = await this.db
      .select({
        config: getTableColumns(recurringConfigTable),
        groupArchivedAt: groupTable.archivedAt,
      })
      .from(recurringConfigTable)
      .innerJoin(groupTable, eq(recurringConfigTable.groupId, groupTable.id))
      .where(
        and(
          eq(recurringConfigTable.isActive, true),
          isNull(groupTable.deletedAt),
          or(
            isNull(recurringConfigTable.nextDueDate),
            lte(recurringConfigTable.nextDueDate, today),
          ),
        ),
      )
      .orderBy(recurringConfigTable.createdAt);
    return rows.map(({ config, groupArchivedAt }) => ({
      config,
      groupArchived: groupArchivedAt !== null,
    }));
  }

  async advance(id: string, expected: Date | null, next: Date) {
    await this.db
      .update(recurringConfigTable)
      .set({ nextDueDate: next })
      .where(stillAt(id, expected));
  }

  async pause(id: string, expected: Date | null) {
    await this.db
      .update(recurringConfigTable)
      .set({ isActive: false, nextDueDate: null })
      .where(stillAt(id, expected));
  }
}

/** The config is active and its next due date has not moved since it was read. */
export const stillAt = (id: string, nextDueDate: Date | null) =>
  and(
    eq(recurringConfigTable.id, id),
    eq(recurringConfigTable.isActive, true),
    nextDueDate === null
      ? isNull(recurringConfigTable.nextDueDate)
      : eq(recurringConfigTable.nextDueDate, nextDueDate),
  );
