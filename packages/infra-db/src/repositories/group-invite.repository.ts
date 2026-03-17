import { eq, sql, and, isNull, or, gte } from "drizzle-orm";
import type { IGroupInviteRepository } from "@rakoi/domain/repositories";
import { groupInviteTable } from "../schema";
import type { DatabaseClient } from "../client";

export class GroupInviteRepository implements IGroupInviteRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: { groupId: string; code: string; createdBy: string }) {
    const [invite] = await this.db.insert(groupInviteTable).values(data).returning();
    if (!invite) throw new Error("Failed to create group invite");
    return invite;
  }

  async findActiveByGroupId(groupId: string) {
    const [invite] = await this.db
      .select()
      .from(groupInviteTable)
      .where(and(eq(groupInviteTable.groupId, groupId), isNull(groupInviteTable.deactivatedAt)))
      .limit(1);
    return invite ?? null;
  }

  async findActiveByCode(code: string) {
    const [invite] = await this.db
      .select()
      .from(groupInviteTable)
      .where(
        and(
          eq(groupInviteTable.code, code),
          isNull(groupInviteTable.deactivatedAt),
          or(isNull(groupInviteTable.expiresAt), gte(groupInviteTable.expiresAt, new Date())),
          or(
            isNull(groupInviteTable.maxUses),
            sql`${groupInviteTable.useCount} < ${groupInviteTable.maxUses}`,
          ),
        ),
      )
      .limit(1);
    return invite ?? null;
  }

  async incrementUseCount(inviteId: string) {
    await this.db
      .update(groupInviteTable)
      .set({
        useCount: sql`${groupInviteTable.useCount} + 1`,
      })
      .where(eq(groupInviteTable.id, inviteId));
  }

  async deactivate(inviteId: string) {
    await this.db
      .update(groupInviteTable)
      .set({ deactivatedAt: new Date() })
      .where(eq(groupInviteTable.id, inviteId));
  }

  async updateSettings(
    inviteId: string,
    settings: { maxUses?: number | null; expiresAt?: Date | null },
  ) {
    await this.db.update(groupInviteTable).set(settings).where(eq(groupInviteTable.id, inviteId));
  }
}
