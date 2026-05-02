import { eq, and, isNull, inArray } from "drizzle-orm";
import type { Group } from "@rakoi/domain/types";
import type { IGroupRepository } from "@rakoi/domain/repositories";
import { groupTable } from "../schema";
import type { DatabaseClient } from "../client";

export class GroupRepository implements IGroupRepository {
  constructor(private db: DatabaseClient) {}

  async findById(groupId: string) {
    const [group] = await this.db
      .select()
      .from(groupTable)
      .where(and(eq(groupTable.id, groupId), isNull(groupTable.deletedAt)))
      .limit(1);
    return group ?? null;
  }

  async findByIds(groupIds: string[]) {
    if (groupIds.length === 0) return [];
    return this.db
      .select()
      .from(groupTable)
      .where(and(inArray(groupTable.id, groupIds), isNull(groupTable.deletedAt)));
  }

  async create(data: {
    name: string;
    description: string | null;
    currencyCode: string;
    createdById: string;
  }) {
    const [group] = await this.db
      .insert(groupTable)
      .values({
        name: data.name,
        description: data.description,
        currencyCode: data.currencyCode,
        createdById: data.createdById,
      })
      .returning();
    if (!group) throw new Error("Failed to create group");
    return group;
  }

  async update(groupId: string, data: Partial<Omit<Group, "id" | "createdAt">>) {
    await this.db.update(groupTable).set(data).where(eq(groupTable.id, groupId));
  }

  async delete(groupId: string) {
    await this.db
      .update(groupTable)
      .set({ deletedAt: new Date() })
      .where(eq(groupTable.id, groupId));
  }
}
