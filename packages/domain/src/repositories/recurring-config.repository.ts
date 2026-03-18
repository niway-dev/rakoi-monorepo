import type { RecurringConfig } from "../types/entities";

export interface IRecurringConfigRepository {
  create(data: {
    groupId: string;
    name: string;
    amount: number;
    frequency: string;
    billingDay: number;
    splitMode: string;
    customSplits?: string | null;
    payerId: string;
    memberIds?: string | null;
    startDate: Date;
  }): Promise<RecurringConfig>;
  findById(id: string): Promise<RecurringConfig | null>;
  findByGroupId(groupId: string): Promise<RecurringConfig[]>;
  findActiveByGroupId(groupId: string): Promise<RecurringConfig[]>;
  update(id: string, data: Partial<Omit<RecurringConfig, "id" | "createdAt">>): Promise<void>;
  setActive(id: string, isActive: boolean): Promise<void>;
}
