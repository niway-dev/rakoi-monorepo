import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LEDGER_CATEGORY,
  LEDGER_ENTRY_TYPE,
  type Currency,
  type LedgerCategory,
  type LedgerEntryType,
} from "@rakoi/domain/constants";
import { dayOfMonth } from "./days";
import { toMinor } from "./expense-model";

/*
 * What a My wallet entry or bill is made of, and what is sent for each.
 */

export type WalletFields = {
  type: LedgerEntryType;
  /** As typed. */
  amount: string;
  currency: Currency;
  /** `null` until one is picked. */
  category: LedgerCategory | null;
  description: string;
  /** "YYYY-MM-DD", the day of an entry. */
  day: string;
  note: string;
  /** A bill's day of the month; `null` follows `day`. */
  monthDay: number | null;
};

export type EntryPayload = {
  type: LedgerEntryType;
  amount: number;
  currency: Currency;
  category: LedgerCategory;
  description: string;
  date: Date;
  note: string | undefined;
};

export type BillPayload = {
  name: string;
  amount: number;
  currency: Currency;
  category: LedgerCategory;
  dueDayOfMonth: number;
  active: true;
};

export function categoriesFor(type: LedgerEntryType): LedgerCategory[] {
  if (type === LEDGER_ENTRY_TYPE.INCOME) return [...INCOME_CATEGORIES];
  // Entries of this category come from the group's own expenses.
  return EXPENSE_CATEGORIES.filter((category) => category !== LEDGER_CATEGORY.GROUP_EXPENSE);
}

export function categoryFor(type: LedgerEntryType, chosen: LedgerCategory | null): LedgerCategory {
  if (chosen && categoriesFor(type).includes(chosen)) return chosen;
  return type === LEDGER_ENTRY_TYPE.INCOME
    ? LEDGER_CATEGORY.INCOME_OTHER
    : LEDGER_CATEGORY.EXPENSE_OTHER;
}

export function buildEntry(fields: WalletFields): EntryPayload | null {
  const description = fields.description.trim();
  const amount = toMinor(fields.amount, fields.currency);
  if (!description || amount <= 0) return null;
  return {
    type: fields.type,
    amount,
    currency: fields.currency,
    category: categoryFor(fields.type, fields.category),
    description,
    date: new Date(fields.day),
    note: fields.note.trim() || undefined,
  };
}

export function buildBill(fields: WalletFields): BillPayload | null {
  const name = fields.description.trim();
  const amount = toMinor(fields.amount, fields.currency);
  if (!name || amount <= 0) return null;
  return {
    name,
    amount,
    currency: fields.currency,
    category: categoryFor(LEDGER_ENTRY_TYPE.EXPENSE, fields.category),
    dueDayOfMonth: fields.monthDay ?? dayOfMonth(fields.day),
    active: true,
  };
}
