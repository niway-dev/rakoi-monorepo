import type { BillingPeriod } from "../types/entities";

export interface IBillingPeriodRepository {
  create(data: {
    groupId: string;
    periodStart: Date;
    periodEnd: Date;
    totalAmount: number;
    expenseId?: string | null;
    status?: string;
  }): Promise<BillingPeriod>;
  findById(id: string): Promise<BillingPeriod | null>;
  findByGroupId(groupId: string): Promise<BillingPeriod[]>;
  findActiveByGroupId(groupId: string): Promise<BillingPeriod[]>;
  updateStatus(id: string, status: string): Promise<void>;
  updateExpenseId(id: string, expenseId: string): Promise<void>;
}
