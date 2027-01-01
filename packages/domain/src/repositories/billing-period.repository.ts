import type { BillingPeriod } from "../types/entities";

export interface IBillingPeriodRepository {
  findById(id: string): Promise<BillingPeriod | null>;
  findByGroupId(groupId: string): Promise<BillingPeriod[]>;
  findActiveByGroupId(groupId: string): Promise<BillingPeriod[]>;
  /** The config's period with the latest start, or null if it never had one. */
  findLatestByConfigId(configId: string): Promise<BillingPeriod | null>;
  updateStatus(id: string, status: string): Promise<void>;
}
