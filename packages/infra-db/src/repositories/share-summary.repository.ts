import { eq, sql, and, isNull, or, gte } from "drizzle-orm";
import type { IShareSummaryRepository } from "@rakoi/domain/repositories";
import { shareSummaryTable } from "../schema";
import type { DatabaseClient } from "../client";

export class ShareSummaryRepository implements IShareSummaryRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: { groupId: string; createdBy: string; slug: string; snapshot: string }) {
    const [summary] = await this.db.insert(shareSummaryTable).values(data).returning();
    if (!summary) throw new Error("Failed to create share summary");
    return summary;
  }

  async findBySlug(slug: string) {
    const [summary] = await this.db
      .select()
      .from(shareSummaryTable)
      .where(
        and(
          eq(shareSummaryTable.slug, slug),
          isNull(shareSummaryTable.deactivatedAt),
          or(isNull(shareSummaryTable.expiresAt), gte(shareSummaryTable.expiresAt, new Date())),
        ),
      )
      .limit(1);
    return summary ?? null;
  }

  async findActiveByGroupId(groupId: string) {
    const [summary] = await this.db
      .select()
      .from(shareSummaryTable)
      .where(
        and(
          eq(shareSummaryTable.groupId, groupId),
          isNull(shareSummaryTable.deactivatedAt),
          or(isNull(shareSummaryTable.expiresAt), gte(shareSummaryTable.expiresAt, new Date())),
        ),
      )
      .orderBy(sql`${shareSummaryTable.createdAt} desc`)
      .limit(1);
    return summary ?? null;
  }

  async updateSnapshot(summaryId: string, snapshot: string) {
    await this.db
      .update(shareSummaryTable)
      .set({ snapshot })
      .where(eq(shareSummaryTable.id, summaryId));
  }

  async incrementViewCount(summaryId: string) {
    await this.db
      .update(shareSummaryTable)
      .set({
        viewCount: sql`${shareSummaryTable.viewCount} + 1`,
      })
      .where(eq(shareSummaryTable.id, summaryId));
  }
}
