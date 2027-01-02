import type { LedgerEntryType } from "@rakoi/domain/constants";

/** Wire types mirroring `wallet.contract.ts`, limited to what the app reads. */
export interface PendingBill {
  /** Ledger entry to confirm; null when the bill has none for this month. */
  entryId: string | null;
  billEntryId: string;
  billId: string;
  name: string;
  /** This month's amount: the override when there is one. */
  amount: number;
  /** The bill's usual amount. */
  baseAmount: number;
  currency: string;
  dueDate: string;
  note: string | null;
  /** Ledger entry status: pending or skipped. */
  status: string;
}

export interface LedgerEntry {
  id: string;
  type: LedgerEntryType;
  amount: number;
  currency: string;
  description: string;
  date: string;
}

export interface PaidBill {
  /** Ledger entry to undo; null when the bill has none for this month. */
  entryId: string | null;
  billEntryId: string;
  billId: string;
  name: string;
  amount: number;
  baseAmount: number;
  currency: string;
  dueDate: string;
  note: string | null;
  /** When the bill was marked as paid. */
  paidAt: string;
}

export interface CurrencyTotal {
  currency: string;
  totalIn: number;
  totalOut: number;
}

export interface IncomeCard {
  /** Ledger entry to confirm or undo; null when the income has none for this month. */
  entryId: string | null;
  billEntryId: string;
  billId: string;
  name: string;
  amount: number;
  baseAmount: number;
  currency: string;
  dueDate: string;
  note: string | null;
  status: string;
  /** When the income was confirmed; null while it is still waiting. */
  paidAt: string | null;
}

export interface WalletDashboard {
  month: string;
  totalIn: number;
  totalOut: number;
  netBalance: number;
  pendingBills: PendingBill[];
  paidBills: PaidBill[];
  expectedIncome: IncomeCard[];
  totalsByCurrency: CurrencyTotal[];
  recentEntries: LedgerEntry[];
}

export interface CreateEntryInput {
  type: LedgerEntryType;
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: string;
}

export interface GroupRecurring {
  configId: string;
  groupId: string;
  groupName: string;
  name: string;
  amount: number;
  currency: string;
  frequency: string;
  userShare: number;
}

export interface CreateBillInput {
  name: string;
  amount: number;
  currency: string;
  category: string;
  type: LedgerEntryType;
  dueDayOfMonth: number;
  paidOn: string;
}

export interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  currency: string;
  category: string;
  type?: LedgerEntryType;
  dueDayOfMonth: number;
  active: boolean;
}
