import type { RecurringBill, RecurringBillEntry } from "../types/entities";

export interface IRecurringBillRepository {
  createBill(data: {
    userId: string;
    name: string;
    amount: number;
    currency: string;
    category: string;
    dueDayOfMonth: number;
  }): Promise<RecurringBill>;

  findBillById(id: string): Promise<RecurringBill | null>;

  findActiveBillsByUserId(userId: string): Promise<RecurringBill[]>;

  updateBill(
    id: string,
    data: Partial<{
      name: string;
      amount: number;
      currency: string;
      category: string;
      dueDayOfMonth: number;
      active: boolean;
    }>,
  ): Promise<RecurringBill>;

  createEntry(data: {
    recurringBillId: string;
    userId: string;
    month: string;
    dueDate: Date;
  }): Promise<RecurringBillEntry>;

  findEntryByBillAndMonth(
    recurringBillId: string,
    month: string,
  ): Promise<RecurringBillEntry | null>;

  findPendingEntriesByUserId(userId: string, month: string): Promise<RecurringBillEntry[]>;

  markEntryPaid(
    id: string,
    data: { paidAt: Date; ledgerEntryId: string },
  ): Promise<RecurringBillEntry>;
}
