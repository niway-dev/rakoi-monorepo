import type { ShareSummary } from "../types/entities";

export interface IShareSummaryRepository {
  create(data: {
    groupId: string;
    createdBy: string;
    slug: string;
    snapshot: string;
  }): Promise<ShareSummary>;
  findBySlug(slug: string): Promise<ShareSummary | null>;
  incrementViewCount(summaryId: string): Promise<void>;
}
