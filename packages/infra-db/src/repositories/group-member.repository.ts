import { eq, sql, and, isNull, inArray } from "drizzle-orm";
import { generateInviteCode } from "@rakoi/domain/constants";
import type { IGroupMemberRepository } from "@rakoi/domain/repositories";
import { groupMemberTable, userTable } from "../schema";
import type { DatabaseClient } from "../client";

export class GroupMemberRepository implements IGroupMemberRepository {
  constructor(private db: DatabaseClient) {}

  async verifyActiveMembership(groupId: string, userId: string) {
    const [member] = await this.db
      .select()
      .from(groupMemberTable)
      .where(
        sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.userId} = ${userId} AND ${groupMemberTable.leftAt} IS NULL`,
      )
      .limit(1);
    return member ?? null;
  }

  async getActiveMembers(groupId: string) {
    return this.db
      .select({
        memberId: groupMemberTable.id,
        userId: groupMemberTable.userId,
        displayName: groupMemberTable.displayName,
        isOffline: groupMemberTable.isOffline,
      })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);
  }

  async getActiveMembersWithUserInfo(groupId: string) {
    return this.db
      .select({
        memberId: groupMemberTable.id,
        userId: groupMemberTable.userId,
        displayName: groupMemberTable.displayName,
        email: userTable.email,
        role: groupMemberTable.role,
        isOffline: groupMemberTable.isOffline,
        inviteToken: groupMemberTable.inviteToken,
      })
      .from(groupMemberTable)
      .leftJoin(userTable, eq(groupMemberTable.userId, userTable.id))
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);
  }

  async getActiveMemberCountsByGroupIds(groupIds: string[]) {
    if (groupIds.length === 0) return {};
    const rows = await this.db
      .select({
        groupId: groupMemberTable.groupId,
        count: sql<number>`count(*)::int`,
      })
      .from(groupMemberTable)
      .where(and(inArray(groupMemberTable.groupId, groupIds), isNull(groupMemberTable.leftAt)))
      .groupBy(groupMemberTable.groupId);
    const result: Record<string, number> = {};
    for (const row of rows) result[row.groupId] = row.count;
    return result;
  }

  async getActiveMembersByGroupIds(groupIds: string[]) {
    if (groupIds.length === 0) return {};
    const rows = await this.db
      .select({
        groupId: groupMemberTable.groupId,
        memberId: groupMemberTable.id,
        userId: groupMemberTable.userId,
        displayName: groupMemberTable.displayName,
        isOffline: groupMemberTable.isOffline,
      })
      .from(groupMemberTable)
      .where(and(inArray(groupMemberTable.groupId, groupIds), isNull(groupMemberTable.leftAt)));
    const result: Record<
      string,
      { memberId: string; userId: string | null; displayName: string; isOffline: boolean }[]
    > = {};
    for (const row of rows) {
      const arr = result[row.groupId] ?? (result[row.groupId] = []);
      arr.push({
        memberId: row.memberId,
        userId: row.userId,
        displayName: row.displayName,
        isOffline: row.isOffline,
      });
    }
    return result;
  }

  async getActiveMemberCount(groupId: string) {
    const [result] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);
    return result?.count ?? 0;
  }

  async findById(memberId: string) {
    const [member] = await this.db
      .select()
      .from(groupMemberTable)
      .where(eq(groupMemberTable.id, memberId))
      .limit(1);
    return member ?? null;
  }

  async findByGroupAndUser(groupId: string, userId: string) {
    const [member] = await this.db
      .select()
      .from(groupMemberTable)
      .where(and(eq(groupMemberTable.groupId, groupId), eq(groupMemberTable.userId, userId)))
      .limit(1);
    return member ?? null;
  }

  async addMember(groupId: string, userId: string, displayName: string, role: string) {
    const [member] = await this.db
      .insert(groupMemberTable)
      .values({
        groupId,
        userId,
        displayName,
        role,
        isOffline: false,
      })
      .returning();
    if (!member) throw new Error("Failed to add member");
    return member;
  }

  async addOfflineMember(groupId: string, displayName: string, invitedBy: string) {
    const [member] = await this.db
      .insert(groupMemberTable)
      .values({
        groupId,
        userId: null,
        displayName,
        isOffline: true,
        inviteToken: generateInviteCode(),
        invitedBy,
      })
      .returning();
    if (!member) throw new Error("Failed to add offline member");
    return member;
  }

  async findByInviteToken(token: string) {
    const [member] = await this.db
      .select()
      .from(groupMemberTable)
      .where(eq(groupMemberTable.inviteToken, token))
      .limit(1);
    return member ?? null;
  }

  async claimMember(memberId: string, userId: string) {
    await this.db
      .update(groupMemberTable)
      .set({
        userId,
        isOffline: false,
        claimedAt: new Date(),
        inviteToken: null,
      })
      .where(eq(groupMemberTable.id, memberId));
  }

  async regenerateInviteToken(memberId: string) {
    const newToken = generateInviteCode();
    await this.db
      .update(groupMemberTable)
      .set({ inviteToken: newToken })
      .where(eq(groupMemberTable.id, memberId));
    return newToken;
  }

  async updateRole(memberId: string, role: string) {
    await this.db.update(groupMemberTable).set({ role }).where(eq(groupMemberTable.id, memberId));
  }

  async rejoin(membershipId: string) {
    await this.db
      .update(groupMemberTable)
      .set({ leftAt: null })
      .where(eq(groupMemberTable.id, membershipId));
  }

  async removeMember(memberId: string) {
    await this.db
      .update(groupMemberTable)
      .set({ leftAt: new Date() })
      .where(eq(groupMemberTable.id, memberId));
  }

  async listUnclaimedOfflineMembers(groupId: string) {
    return this.db
      .select({
        id: groupMemberTable.id,
        displayName: groupMemberTable.displayName,
      })
      .from(groupMemberTable)
      .where(
        and(
          eq(groupMemberTable.groupId, groupId),
          eq(groupMemberTable.isOffline, true),
          isNull(groupMemberTable.userId),
          isNull(groupMemberTable.leftAt),
        ),
      );
  }

  async getGroupIdsForUser(userId: string) {
    return this.db
      .select({
        groupId: groupMemberTable.groupId,
        memberId: groupMemberTable.id,
      })
      .from(groupMemberTable)
      .where(and(eq(groupMemberTable.userId, userId), isNull(groupMemberTable.leftAt)));
  }
}
