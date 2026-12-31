import type {
  LedgerEntryRow,
  PendingBillCardRow,
  RecurringBillRow,
  WalletDashboardRow,
} from "@rakoi/api-contract";

const AT = "2026-12-10T00:00:00.000Z";

export function entryRow(overrides: Partial<LedgerEntryRow> = {}): LedgerEntryRow {
  return {
    id: "l-1",
    userId: "u-me",
    type: "expense",
    amount: 1850,
    currency: "PEN",
    category: "transport",
    description: "Taxi",
    date: AT,
    receiptUrl: null,
    note: null,
    source: "manual",
    sourceId: null,
    syncStatus: "synced",
    status: "confirmed",
    confirmedAt: AT,
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  };
}

export function pendingRow(overrides: Partial<PendingBillCardRow> = {}): PendingBillCardRow {
  return {
    entryId: "e-luz",
    billEntryId: "be-luz",
    billId: "b-luz",
    name: "Luz",
    category: "utilities",
    amount: 11240,
    baseAmount: 11240,
    currency: "PEN",
    dueDate: "2026-12-30T00:00:00.000Z",
    note: null,
    status: "pending",
    ...overrides,
  };
}

export function billRow(overrides: Partial<RecurringBillRow> = {}): RecurringBillRow {
  return {
    id: "b-rent",
    userId: "u-me",
    name: "Alquiler",
    amount: 145000,
    currency: "PEN",
    category: "housing",
    dueDayOfMonth: 1,
    active: true,
    createdAt: AT,
    ...overrides,
  };
}

export function dashboard(overrides: Partial<WalletDashboardRow> = {}): WalletDashboardRow {
  return {
    month: "2026-12",
    totalIn: 0,
    totalOut: 0,
    netBalance: 0,
    pendingBills: [],
    recentEntries: [],
    ...overrides,
  };
}
