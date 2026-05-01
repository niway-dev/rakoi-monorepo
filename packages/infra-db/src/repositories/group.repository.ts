import { eq, sql } from "drizzle-orm";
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
      .where(eq(groupTable.id, groupId))
      .limit(1);
    return group ?? null;
  }

  async findByIds(groupIds: string[]) {
    if (groupIds.length === 0) return [];
    return this.db.select().from(groupTable).where(sql`${groupTable.id} IN ${groupIds}`);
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
    await this.db.delete(groupTable).where(eq(groupTable.id, groupId));
  }
}
