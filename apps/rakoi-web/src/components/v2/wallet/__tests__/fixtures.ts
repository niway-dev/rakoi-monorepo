import type {
  GroupRecurringRow,
  LedgerEntryRow,
  PaidBillCardRow,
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

export function paidRow(overrides: Partial<PaidBillCardRow> = {}): PaidBillCardRow {
  return {
    ...pendingRow({ status: "confirmed" }),
    paidAt: "2026-12-12T17:00:00.000Z",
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

export function shareRow(overrides: Partial<GroupRecurringRow> = {}): GroupRecurringRow {
  return {
    configId: "c-net",
    groupId: "g-depa",
    groupName: "Depa en Miraflores",
    name: "Internet",
    amount: 8990,
    currency: "PEN",
    frequency: "monthly",
    userShare: 2997,
    ...overrides,
  };
}

/** As the server adds them up: the month's confirmed entries, by currency. */
function serverTotals(entries: LedgerEntryRow[]): WalletDashboardRow["totalsByCurrency"] {
  const totals = new Map<string, WalletDashboardRow["totalsByCurrency"][number]>();
  for (const { currency, type, amount } of entries) {
    const row = totals.get(currency) ?? { currency, totalIn: 0, totalOut: 0 };
    if (type === "income") row.totalIn += amount;
    else row.totalOut += amount;
    totals.set(currency, row);
  }
  return [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export function dashboard(overrides: Partial<WalletDashboardRow> = {}): WalletDashboardRow {
  return {
    month: "2026-12",
    totalIn: 0,
    totalOut: 0,
    netBalance: 0,
    pendingBills: [],
    paidBills: [],
    expectedIncome: [],
    recentEntries: [],
    totalsByCurrency: serverTotals(overrides.recentEntries ?? []),
    ...overrides,
  };
}
