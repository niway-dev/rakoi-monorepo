import type { LedgerEntry } from "../types/entities";
import type { LedgerEntryType } from "../constants/ledger";
import type { Currency } from "../constants/currency";

export interface ILedgerEntryRepository {
  create(data: {
    userId: string;
    type: LedgerEntryType;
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
      type: LedgerEntryType;
      amount: number;
      currency: Currency;
      category: string;
      description: string;
      date: Date;
      note: string | null;
      receiptUrl: string | null;
      syncStatus: string;
      status: string;
      confirmedAt: Date | null;
    }>,
  ): Promise<LedgerEntry>;

  markOutOfSyncBySourceId(sourceId: string): Promise<void>;

  getMonthlySummary(userId: string, month: string): Promise<{ totalIn: number; totalOut: number }>;

  getMonthlySummaryByCurrency(
    userId: string,
    month: string,
  ): Promise<{ currency: string; totalIn: number; totalOut: number }[]>;

  deleteLedgerEntry(id: string, userId: string): Promise<void>;

  resetLedgerEntryToPending(id: string, userId: string): Promise<void>;

  softDeletePendingEntriesForBillEntries(billEntryIds: string[]): Promise<void>;
}
