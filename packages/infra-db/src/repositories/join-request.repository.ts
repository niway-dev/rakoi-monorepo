import { eq, and } from "drizzle-orm";
import type { JoinRequestStatus } from "@rakoi/domain/constants";
import { joinRequestTable, userTable } from "../schema";
import type { DatabaseClient } from "../client";

export class JoinRequestRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: { groupId: string; userId: string; message?: string | null }) {
    const [request] = await this.db.insert(joinRequestTable).values(data).returning();
    if (!request) throw new Error("Failed to create join request");
    return request;
  }

  async findPendingByGroupAndUser(groupId: string, userId: string) {
    const [request] = await this.db
      .select()
      .from(joinRequestTable)
      .where(
        and(
          eq(joinRequestTable.groupId, groupId),
          eq(joinRequestTable.userId, userId),
          eq(joinRequestTable.status, "pending"),
        ),
      )
      .limit(1);
    return request ?? null;
  }

  async findAllPendingByGroup(groupId: string) {
    return this.db
      .select({
        id: joinRequestTable.id,
        groupId: joinRequestTable.groupId,
        userId: joinRequestTable.userId,
        message: joinRequestTable.message,
        status: joinRequestTable.status,
        createdAt: joinRequestTable.createdAt,
        userName: userTable.name,
        userEmail: userTable.email,
      })
      .from(joinRequestTable)
      .leftJoin(userTable, eq(joinRequestTable.userId, userTable.id))
      .where(and(eq(joinRequestTable.groupId, groupId), eq(joinRequestTable.status, "pending")))
      .orderBy(joinRequestTable.createdAt);
  }

  async findByIdWithUser(requestId: string) {
    const [request] = await this.db
      .select({
        id: joinRequestTable.id,
        groupId: joinRequestTable.groupId,
        userId: joinRequestTable.userId,
        message: joinRequestTable.message,
        status: joinRequestTable.status,
        createdAt: joinRequestTable.createdAt,
        userName: userTable.name,
        userEmail: userTable.email,
      })
      .from(joinRequestTable)
      .leftJoin(userTable, eq(joinRequestTable.userId, userTable.id))
      .where(eq(joinRequestTable.id, requestId))
      .limit(1);
    return request ?? null;
  }

  async updateStatus(requestId: string, status: JoinRequestStatus, resolvedBy: string) {
    await this.db
      .update(joinRequestTable)
      .set({ status, resolvedBy, resolvedAt: new Date() })
      .where(eq(joinRequestTable.id, requestId));
  }

  async deleteByGroupAndUser(groupId: string, userId: string) {
    await this.db
      .delete(joinRequestTable)
      .where(
        and(
          eq(joinRequestTable.groupId, groupId),
          eq(joinRequestTable.userId, userId),
          eq(joinRequestTable.status, "pending"),
        ),
      );
  }
}
