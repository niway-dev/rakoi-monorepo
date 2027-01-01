import type { BillingPeriod, Expense } from "../types/entities";

/** Everything one cycle of a recurring item writes. */
export type NewRecurringCycle = {
  configId: string;
  groupId: string;
  /** The config's next due date as it was read. The cycle is refused if it moved since. */
  expectedNextDueDate: Date | null;
  /** Where the config's next due date goes once the cycle is written. */
  nextDueDate: Date;
  periodStart: Date;
  periodEnd: Date;
  createdAt: Date;
  expense: {
    description: string;
    amount: number;
    currencyCode: string;
    splitType: string;
    createdById: string;
    payers: { memberId: string; amount: number }[];
    splits: { memberId: string; amount: number }[];
  };
  settlements: { debtorId: string; creditorId: string; amount: number }[];
  /** `data` gets `billing_period_id` and `expense_id` added when the cycle is written. */
  notifications: {
    userId: string;
    type: string;
    title: string;
    body: string;
    data: Record<string, string>;
  }[];
};

export type RecurringCycleResult =
  | { status: "created"; billingPeriod: BillingPeriod; expense: Expense }
  /** This config already has a period starting that day. Nothing was written. */
  | { status: "already_created" }
  /** The config was paused or moved since it was read. Nothing was written. */
  | { status: "stale" };

export interface IRecurringCycleRepository {
  /** Writes a whole cycle or nothing. */
  createCycle(cycle: NewRecurringCycle): Promise<RecurringCycleResult>;
}
