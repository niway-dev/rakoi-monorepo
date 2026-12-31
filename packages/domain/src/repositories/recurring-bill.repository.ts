import type {
  RecurringBill,
  RecurringBillEntry,
  PendingBillCard,
  PaidBillCard,
} from "../types/entities";

export interface IRecurringBillRepository {
  createBill(data: {
    userId: string;
    name: string;
    amount: number;
    currency: string;
    category: string;
    dueDayOfMonth: number;
    active?: boolean;
  }): Promise<RecurringBill>;

  findBillById(id: string): Promise<RecurringBill | null>;

  findActiveBillsByUserId(userId: string): Promise<RecurringBill[]>;

  findPendingBillCardsForMonth(userId: string, month: string): Promise<PendingBillCard[]>;

  findPaidBillCardsForMonth(userId: string, month: string): Promise<PaidBillCard[]>;

  findAllBillsByUserId(userId: string): Promise<RecurringBill[]>;

  deleteBill(id: string, userId: string): Promise<void>;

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

  updateBillEntryOverride(
    billEntryId: string,
    userId: string,
    amountOverride: number | null,
    note: string | null,
  ): Promise<RecurringBillEntry>;

  unconfirmBillEntry(billEntryId: string, userId: string): Promise<void>;

  softDeleteBill(billId: string, userId: string): Promise<void>;

  softDeleteBillEntries(billId: string): Promise<{ ids: string[] }>;

  findAllActiveUserIds(): Promise<string[]>;
}
