import { eq, desc } from "drizzle-orm";
import { settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class SettlementRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: { groupId: string; fromUserId: string; toUserId: string; amount: number }) {
    const [settlement] = await this.db.insert(settlementTable).values(data).returning();
    return settlement!;
  }

  async findByGroupId(groupId: string) {
    return this.db
      .select({
        id: settlementTable.id,
        fromUserId: settlementTable.fromUserId,
        toUserId: settlementTable.toUserId,
        amount: settlementTable.amount,
        createdAt: settlementTable.createdAt,
      })
      .from(settlementTable)
      .where(eq(settlementTable.groupId, groupId))
      .orderBy(desc(settlementTable.createdAt));
  }
}
