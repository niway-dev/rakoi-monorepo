import { eq, desc } from "drizzle-orm";
import type { ISettlementRepository } from "@rakoi/domain/repositories";
import { settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class SettlementRepository implements ISettlementRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    groupId: string;
    fromMemberId: string;
    toMemberId: string;
    amount: number;
    status?: string;
    method?: string;
  }) {
    const [settlement] = await this.db
      .insert(settlementTable)
      .values({
        groupId: data.groupId,
        fromMemberId: data.fromMemberId,
        toMemberId: data.toMemberId,
        amount: data.amount,
        status: data.status ?? "pending",
        method: data.method ?? null,
      })
      .returning();
    if (!settlement) throw new Error("Failed to create settlement");
    return settlement;
  }

  async findByGroupId(groupId: string) {
    return this.db
      .select({
        id: settlementTable.id,
        fromMemberId: settlementTable.fromMemberId,
        toMemberId: settlementTable.toMemberId,
        amount: settlementTable.amount,
        status: settlementTable.status,
        method: settlementTable.method,
        createdAt: settlementTable.createdAt,
      })
      .from(settlementTable)
      .where(eq(settlementTable.groupId, groupId))
      .orderBy(desc(settlementTable.createdAt));
  }

  async updateStatus(settlementId: string, status: string) {
    await this.db
      .update(settlementTable)
      .set({ status })
      .where(eq(settlementTable.id, settlementId));
  }
}
