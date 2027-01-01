import { eq, ne, or, and, sql, desc } from "drizzle-orm";
import { FRIENDSHIP_STATUSES } from "@rakoi/domain/constants";
import type { IFriendshipRepository } from "@rakoi/domain/repositories";
import { friendshipTable, userTable } from "../schema";
import type { DatabaseClient } from "../client";

export class FriendshipRepository implements IFriendshipRepository {
  constructor(private db: DatabaseClient) {}

  async create(requesterId: string, addresseeId: string) {
    const [friendship] = await this.db
      .insert(friendshipTable)
      .values({
        requesterId,
        addresseeId,
        status: FRIENDSHIP_STATUSES.PENDING,
      })
      .returning();
    if (!friendship) throw new Error("Failed to create friendship");
    return friendship;
  }

  async findBetweenUsers(userA: string, userB: string) {
    const [friendship] = await this.db
      .select()
      .from(friendshipTable)
      .where(
        or(
          and(eq(friendshipTable.requesterId, userA), eq(friendshipTable.addresseeId, userB)),
          and(eq(friendshipTable.requesterId, userB), eq(friendshipTable.addresseeId, userA)),
        ),
      )
      .limit(1);
    return friendship ?? null;
  }

  async findById(friendshipId: string) {
    const [friendship] = await this.db
      .select()
      .from(friendshipTable)
      .where(eq(friendshipTable.id, friendshipId))
      .limit(1);
    return friendship ?? null;
  }

  async updateStatus(friendshipId: string, status: string) {
    await this.db
      .update(friendshipTable)
      .set({ status })
      .where(eq(friendshipTable.id, friendshipId));
  }

  async delete(friendshipId: string) {
    await this.db.delete(friendshipTable).where(eq(friendshipTable.id, friendshipId));
  }

  async getAcceptedFriends(userId: string) {
    const rows = await this.db
      .select({
        friendshipRequesterId: friendshipTable.requesterId,
        friendshipAddresseeId: friendshipTable.addresseeId,
        userId: userTable.id,
        name: userTable.name,
        email: userTable.email,
        image: userTable.image,
      })
      .from(friendshipTable)
      .innerJoin(
        userTable,
        sql`CASE
          WHEN ${friendshipTable.requesterId} = ${userId} THEN ${friendshipTable.addresseeId} = ${userTable.id}
          ELSE ${friendshipTable.requesterId} = ${userTable.id}
        END`,
      )
      .where(
        and(
          eq(friendshipTable.status, FRIENDSHIP_STATUSES.ACCEPTED),
          or(eq(friendshipTable.requesterId, userId), eq(friendshipTable.addresseeId, userId)),
        ),
      );

    return rows.map((r) => ({
      userId: r.userId,
      name: r.name,
      email: r.email,
      image: r.image,
    }));
  }

  async getPendingReceived(userId: string) {
    return this.db
      .select({
        friendshipId: friendshipTable.id,
        userId: userTable.id,
        name: userTable.name,
        email: userTable.email,
        image: userTable.image,
        createdAt: friendshipTable.createdAt,
      })
      .from(friendshipTable)
      .innerJoin(userTable, eq(friendshipTable.requesterId, userTable.id))
      .where(
        and(
          eq(friendshipTable.addresseeId, userId),
          eq(friendshipTable.status, FRIENDSHIP_STATUSES.PENDING),
        ),
      )
      .orderBy(desc(friendshipTable.createdAt));
  }

  async getPendingSent(userId: string) {
    return this.db
      .select({
        friendshipId: friendshipTable.id,
        userId: userTable.id,
        name: userTable.name,
        createdAt: friendshipTable.createdAt,
      })
      .from(friendshipTable)
      .innerJoin(userTable, eq(friendshipTable.addresseeId, userTable.id))
      .where(
        and(
          eq(friendshipTable.requesterId, userId),
          eq(friendshipTable.status, FRIENDSHIP_STATUSES.PENDING),
        ),
      )
      .orderBy(desc(friendshipTable.createdAt));
  }

  // Equality, never LIKE: only the full email finds a user, and `%` or `_` stay literal.
  async searchUsers(query: string, excludeUserId: string) {
    return this.db
      .select({
        userId: userTable.id,
        name: userTable.name,
        email: userTable.email,
        image: userTable.image,
      })
      .from(userTable)
      .where(
        and(
          ne(userTable.id, excludeUserId),
          eq(sql`lower(${userTable.email})`, query.trim().toLowerCase()),
        ),
      )
      .limit(1);
  }
}
