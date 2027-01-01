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
    nextDueDate: Date | null;
  }): Promise<RecurringConfig>;
  findById(id: string): Promise<RecurringConfig | null>;
  findByGroupId(groupId: string): Promise<RecurringConfig[]>;
  findActiveByGroupId(groupId: string): Promise<RecurringConfig[]>;
  update(id: string, data: Partial<Omit<RecurringConfig, "id" | "createdAt">>): Promise<void>;
  setActive(id: string, isActive: boolean, nextDueDate: Date | null): Promise<void>;
  /**
   * Active configs of groups that are not deleted whose next due date is `today`
   * or earlier, or that were never given one.
   */
  findDue(today: Date): Promise<{ config: RecurringConfig; groupArchived: boolean }[]>;
  /** Moves the next due date, only while it is still `expected`. */
  advance(id: string, expected: Date | null, next: Date): Promise<void>;
  /** Pauses the config, only while its next due date is still `expected`. */
  pause(id: string, expected: Date | null): Promise<void>;
}
