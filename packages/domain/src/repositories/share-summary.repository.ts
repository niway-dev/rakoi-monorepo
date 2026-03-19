import type { ShareSummary } from "../types/entities";

export interface IShareSummaryRepository {
  create(data: {
    groupId: string;
    createdBy: string;
    slug: string;
    snapshot: string;
  }): Promise<ShareSummary>;
  findBySlug(slug: string): Promise<ShareSummary | null>;
  findActiveByGroupId(groupId: string): Promise<ShareSummary | null>;
  updateSnapshot(summaryId: string, snapshot: string): Promise<void>;
  incrementViewCount(summaryId: string): Promise<void>;
}
