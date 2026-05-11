import type { ObjectProperties } from "../types";

export const LEDGER_ENTRY_TYPE = {
  INCOME: "income",
  EXPENSE: "expense",
} as const;

export type LedgerEntryType = ObjectProperties<typeof LEDGER_ENTRY_TYPE>;

export const LEDGER_ENTRY_TYPE_VALUES = [
  LEDGER_ENTRY_TYPE.INCOME,
  LEDGER_ENTRY_TYPE.EXPENSE,
] as const;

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

export type LedgerCategory = ObjectProperties<typeof LEDGER_CATEGORY>;

export const LEDGER_ENTRY_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  SKIPPED: "skipped",
} as const;

export type LedgerEntryStatus = ObjectProperties<typeof LEDGER_ENTRY_STATUS>;

export const LEDGER_ENTRY_SOURCE = {
  MANUAL: "manual",
  GROUP_EXPENSE: "group_expense",
  RECURRING_BILL: "recurring_bill",
} as const;

export type LedgerEntrySource = ObjectProperties<typeof LEDGER_ENTRY_SOURCE>;

export const LEDGER_SYNC_STATUS = {
  SYNCED: "synced",
  OUT_OF_SYNC: "out_of_sync",
  DETACHED: "detached",
} as const;

export type LedgerSyncStatus = ObjectProperties<typeof LEDGER_SYNC_STATUS>;

export const LEDGER_CATEGORY_VALUES = [
  LEDGER_CATEGORY.SALARY,
  LEDGER_CATEGORY.FREELANCE,
  LEDGER_CATEGORY.INCOME_OTHER,
  LEDGER_CATEGORY.FOOD,
  LEDGER_CATEGORY.TRANSPORT,
  LEDGER_CATEGORY.ENTERTAINMENT,
  LEDGER_CATEGORY.HEALTH,
  LEDGER_CATEGORY.HOUSING,
  LEDGER_CATEGORY.UTILITIES,
  LEDGER_CATEGORY.SERVICES,
  LEDGER_CATEGORY.GROUP_EXPENSE,
  LEDGER_CATEGORY.EXPENSE_OTHER,
] as const;

export const INCOME_CATEGORIES = [
  LEDGER_CATEGORY.SALARY,
  LEDGER_CATEGORY.FREELANCE,
  LEDGER_CATEGORY.INCOME_OTHER,
] as const;

export const EXPENSE_CATEGORIES = [
  LEDGER_CATEGORY.FOOD,
  LEDGER_CATEGORY.TRANSPORT,
  LEDGER_CATEGORY.ENTERTAINMENT,
  LEDGER_CATEGORY.HEALTH,
  LEDGER_CATEGORY.HOUSING,
  LEDGER_CATEGORY.UTILITIES,
  LEDGER_CATEGORY.SERVICES,
  LEDGER_CATEGORY.GROUP_EXPENSE,
  LEDGER_CATEGORY.EXPENSE_OTHER,
] as const;

export const LEDGER_ENTRY_STATUS_VALUES = [
  LEDGER_ENTRY_STATUS.PENDING,
  LEDGER_ENTRY_STATUS.CONFIRMED,
  LEDGER_ENTRY_STATUS.SKIPPED,
] as const;

export const LEDGER_ENTRY_SOURCE_VALUES = [
  LEDGER_ENTRY_SOURCE.MANUAL,
  LEDGER_ENTRY_SOURCE.GROUP_EXPENSE,
  LEDGER_ENTRY_SOURCE.RECURRING_BILL,
] as const;

export const LEDGER_SYNC_STATUS_VALUES = [
  LEDGER_SYNC_STATUS.SYNCED,
  LEDGER_SYNC_STATUS.OUT_OF_SYNC,
  LEDGER_SYNC_STATUS.DETACHED,
] as const;

export function isValidLedgerCategory(value: string): value is LedgerCategory {
  return Object.values(LEDGER_CATEGORY).includes(value as LedgerCategory);
}

export function isValidLedgerEntryStatus(value: string): value is LedgerEntryStatus {
  return Object.values(LEDGER_ENTRY_STATUS).includes(value as LedgerEntryStatus);
}

export function isValidLedgerEntrySource(value: string): value is LedgerEntrySource {
  return Object.values(LEDGER_ENTRY_SOURCE).includes(value as LedgerEntrySource);
}

export function isValidLedgerSyncStatus(value: string): value is LedgerSyncStatus {
  return Object.values(LEDGER_SYNC_STATUS).includes(value as LedgerSyncStatus);
}
