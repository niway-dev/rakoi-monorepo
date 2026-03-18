import { eq, and } from "drizzle-orm";
import { joinRequestTable } from "../schema";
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
}
