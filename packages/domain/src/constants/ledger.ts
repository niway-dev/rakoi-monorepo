export const LEDGER_CATEGORY = {
  SALARY: "salary",
  FREELANCE: "freelance",
  INCOME_OTHER: "income_other",
  FOOD: "food",
  TRANSPORT: "transport",
  ENTERTAINMENT: "entertainment",
  HEALTH: "health",
  HOUSING: "housing",
  UTILITIES: "utilities",
  SERVICES: "services",
  GROUP_EXPENSE: "group_expense",
  EXPENSE_OTHER: "expense_other",
} as const;

export type LedgerCategory = (typeof LEDGER_CATEGORY)[keyof typeof LEDGER_CATEGORY];

export const LEDGER_ENTRY_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
} as const;

export type LedgerEntryStatus = (typeof LEDGER_ENTRY_STATUS)[keyof typeof LEDGER_ENTRY_STATUS];

export const LEDGER_ENTRY_SOURCE = {
  MANUAL: "manual",
  GROUP_EXPENSE: "group_expense",
  RECURRING_BILL: "recurring_bill",
} as const;

export type LedgerEntrySource = (typeof LEDGER_ENTRY_SOURCE)[keyof typeof LEDGER_ENTRY_SOURCE];

export const LEDGER_SYNC_STATUS = {
  SYNCED: "synced",
  OUT_OF_SYNC: "out_of_sync",
  DETACHED: "detached",
} as const;

export type LedgerSyncStatus = (typeof LEDGER_SYNC_STATUS)[keyof typeof LEDGER_SYNC_STATUS];

export const INCOME_CATEGORIES: LedgerCategory[] = [
  LEDGER_CATEGORY.SALARY,
  LEDGER_CATEGORY.FREELANCE,
  LEDGER_CATEGORY.INCOME_OTHER,
];

export const EXPENSE_CATEGORIES: LedgerCategory[] = [
  LEDGER_CATEGORY.FOOD,
  LEDGER_CATEGORY.TRANSPORT,
  LEDGER_CATEGORY.ENTERTAINMENT,
  LEDGER_CATEGORY.HEALTH,
  LEDGER_CATEGORY.HOUSING,
  LEDGER_CATEGORY.UTILITIES,
  LEDGER_CATEGORY.SERVICES,
  LEDGER_CATEGORY.GROUP_EXPENSE,
  LEDGER_CATEGORY.EXPENSE_OTHER,
];
