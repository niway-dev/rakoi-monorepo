import { eq, sql, and, isNull, inArray } from "drizzle-orm";
import { generateInviteCode } from "@rakoi/domain/constants";
import type { IGroupMemberRepository } from "@rakoi/domain/repositories";
import {
  groupMemberTable,
  userTable,
  expensePayerTable,
  expenseSplitTable,
  settlementTable,
} from "../schema";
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

  /**
   * Atomically claim an offline member: assign userId, clear isOffline, set claimedAt.
   *
   * Race-prevention strategy (no explicit transaction because the neon-http driver
   * does not support transactions): a single conditional UPDATE with `.returning()`.
   * The WHERE clause asserts the row is still claimable (offline, no userId, not left,
   * belongs to the expected group). Postgres locks the row for the duration of the
   * UPDATE, so concurrent claimers see at most one success; the loser gets an empty
   * `returning()` array and we throw. The DB-level unique index on (groupId, userId)
   * additionally prevents a user from ending up with two active rows in the same group.
   *
   * To produce a precise error message (vs. a generic "could not claim"), we read the
   * member row first, validate state, and only then attempt the conditional UPDATE.
   * If the UPDATE returns 0 rows after passing pre-checks, another claimer raced us.
   */
  async claimOfflineMember(input: { groupId: string; memberId: string; userId: string }) {
    const [locked] = await this.db
      .select()
      .from(groupMemberTable)
      .where(eq(groupMemberTable.id, input.memberId))
      .limit(1);

    if (!locked) throw new Error("Member not found");
    if (locked.groupId !== input.groupId) {
      throw new Error("Member belongs to a different group");
    }
    if (!locked.isOffline) throw new Error("Member already claimed");
    if (locked.userId !== null) throw new Error("Member already claimed");
    if (locked.leftAt !== null) throw new Error("Member already left the group");

    const [conflict] = await this.db
      .select({ id: groupMemberTable.id })
      .from(groupMemberTable)
      .where(
        and(
          eq(groupMemberTable.groupId, input.groupId),
          eq(groupMemberTable.userId, input.userId),
          isNull(groupMemberTable.leftAt),
        ),
      )
      .limit(1);
    if (conflict) throw new Error("You are already a member of this group");

    const updated = await this.db
      .update(groupMemberTable)
      .set({
        userId: input.userId,
        isOffline: false,
        claimedAt: new Date(),
      })
      .where(
        and(
          eq(groupMemberTable.id, input.memberId),
          eq(groupMemberTable.groupId, input.groupId),
          eq(groupMemberTable.isOffline, true),
          isNull(groupMemberTable.userId),
          isNull(groupMemberTable.leftAt),
        ),
      )
      .returning({ id: groupMemberTable.id });

    if (updated.length === 0) {
      // Lost a race against another concurrent claimer.
      throw new Error("Member already claimed");
    }

    return { memberId: input.memberId, groupId: input.groupId };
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

  async hasExpenseHistory(memberId: string): Promise<boolean> {
    const [splitsRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(expenseSplitTable)
      .where(eq(expenseSplitTable.memberId, memberId));
    if ((splitsRow?.count ?? 0) > 0) return true;

    const [payerRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(expensePayerTable)
      .where(eq(expensePayerTable.memberId, memberId));
    if ((payerRow?.count ?? 0) > 0) return true;

    const [settlementRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(settlementTable)
      .where(
        sql`(${settlementTable.debtorId} = ${memberId} OR ${settlementTable.creditorId} = ${memberId}) AND ${settlementTable.deletedAt} IS NULL`,
      );
    return (settlementRow?.count ?? 0) > 0;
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
