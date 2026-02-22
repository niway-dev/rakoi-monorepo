import { eq, sql, and } from "drizzle-orm";
import type { IGroupMemberRepository } from "@raiko/domain/repositories";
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
      .select({ userId: groupMemberTable.userId })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);
  }

  async getActiveMembersWithUserInfo(groupId: string) {
    return this.db
      .select({
        memberId: groupMemberTable.id,
        userId: groupMemberTable.userId,
        name: userTable.name,
        email: userTable.email,
        role: groupMemberTable.role,
      })
      .from(groupMemberTable)
      .innerJoin(userTable, eq(groupMemberTable.userId, userTable.id))
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);
  }

  async getActiveMemberCount(groupId: string) {
    const [result] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(groupMemberTable)
      .where(sql`${groupMemberTable.groupId} = ${groupId} AND ${groupMemberTable.leftAt} IS NULL`);
    return result?.count ?? 0;
  }

  async findByGroupAndUser(groupId: string, userId: string) {
    const [member] = await this.db
      .select()
      .from(groupMemberTable)
      .where(and(eq(groupMemberTable.groupId, groupId), eq(groupMemberTable.userId, userId)))
      .limit(1);
    return member ?? null;
  }

  async addMember(groupId: string, userId: string, role: string) {
    await this.db.insert(groupMemberTable).values({
      groupId,
      userId,
      role,
    });
  }

  async rejoin(membershipId: string) {
    await this.db
      .update(groupMemberTable)
      .set({ leftAt: null })
      .where(eq(groupMemberTable.id, membershipId));
  }

  async getGroupIdsForUser(userId: string) {
    const rows = await this.db
      .select({ groupId: groupMemberTable.groupId })
      .from(groupMemberTable)
      .where(eq(groupMemberTable.userId, userId));
    return rows.map((r) => r.groupId);
  }
}
