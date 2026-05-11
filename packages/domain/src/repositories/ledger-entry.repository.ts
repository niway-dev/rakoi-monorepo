import type { LedgerEntry } from "../types/entities";

export interface ILedgerEntryRepository {
  create(data: {
    userId: string;
    type: "income" | "expense";
    amount: number;
    currency: string;
    category: string;
    description: string;
    date: Date;
    receiptUrl?: string | null;
    note?: string | null;
    source: string;
    sourceId?: string | null;
    syncStatus: string;
    status: string;
    confirmedAt?: Date | null;
  }): Promise<LedgerEntry>;

  findById(id: string): Promise<LedgerEntry | null>;

  findByUserId(
    userId: string,
    opts?: { month?: string; limit?: number; offset?: number; status?: string },
  ): Promise<LedgerEntry[]>;

  findBySourceId(sourceId: string): Promise<LedgerEntry[]>;

  update(
    id: string,
    data: Partial<{
      amount: number;
      note: string | null;
      receiptUrl: string | null;
      syncStatus: string;
      status: string;
      confirmedAt: Date | null;
    }>,
  ): Promise<LedgerEntry>;

  markOutOfSyncBySourceId(sourceId: string): Promise<void>;

  getMonthlySummary(userId: string, month: string): Promise<{ totalIn: number; totalOut: number }>;

  deleteLedgerEntry(id: string, userId: string): Promise<void>;

  resetLedgerEntryToPending(id: string, userId: string): Promise<void>;

  softDeletePendingEntriesForBillEntries(billEntryIds: string[]): Promise<void>;
}
