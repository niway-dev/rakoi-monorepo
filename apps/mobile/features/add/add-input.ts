import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LEDGER_CATEGORY,
  LEDGER_ENTRY_TYPE,
} from "@rakoi/domain/constants";
import type { LedgerEntryType } from "@rakoi/domain/constants";
import { CURRENCY_EXPONENT } from "@rakoi/domain/money";
import type { CurrencyCode } from "@rakoi/domain/money";

import type { CreateExpenseInput } from "@/features/expenses/types";
import type { CreateBillInput } from "@/features/wallet/types";
import type { Catalog } from "@/i18n";
import { MAIN_CURRENCIES, OTHER_CURRENCIES } from "@/lib/currency-preference";
import type { CurrencyPreference } from "@/lib/currency-preference";
import { parseAmountToCents } from "@/lib/format";

/** Currencies offered by Agregar, starting with the common ones. */
export const ADD_CURRENCIES = MAIN_CURRENCIES;
/** Two-decimal currencies under "Otra moneda"; JPY and CLP stay out for now. */
export const OTHER_ADD_CURRENCIES = OTHER_CURRENCIES;
export type AddCurrency = CurrencyPreference;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export interface AddParams {
  type: LedgerEntryType;
  groupId: string | null;
  monthly: boolean;
}

/** Route params of Agregar: `type`, `groupId`, `repeat=month`. */
export function parseAddParams(params: {
  type?: string | string[];
  groupId?: string | string[];
  repeat?: string | string[];
}): AddParams {
  const type =
    first(params.type) === LEDGER_ENTRY_TYPE.INCOME
      ? LEDGER_ENTRY_TYPE.INCOME
      : LEDGER_ENTRY_TYPE.EXPENSE;
  return {
    type,
    groupId: first(params.groupId) || null,
    monthly: first(params.repeat) === "month",
  };
}

/** Categories of a wallet entry of the given type; group expenses are not offered. */
export function categoriesFor(type: LedgerEntryType): readonly string[] {
  if (type === LEDGER_ENTRY_TYPE.INCOME) return INCOME_CATEGORIES;
  return EXPENSE_CATEGORIES.filter((category) => category !== LEDGER_CATEGORY.GROUP_EXPENSE);
}

export function defaultCategory(type: LedgerEntryType): string {
  return type === LEDGER_ENTRY_TYPE.INCOME ? LEDGER_CATEGORY.SALARY : LEDGER_CATEGORY.FOOD;
}

const CATEGORY_KEYS: Record<string, keyof Catalog["add"]["categories"]> = {
  [LEDGER_CATEGORY.FOOD]: "food",
  [LEDGER_CATEGORY.TRANSPORT]: "transport",
  [LEDGER_CATEGORY.ENTERTAINMENT]: "entertainment",
  [LEDGER_CATEGORY.HEALTH]: "health",
  [LEDGER_CATEGORY.HOUSING]: "housing",
  [LEDGER_CATEGORY.UTILITIES]: "utilities",
  [LEDGER_CATEGORY.SERVICES]: "services",
  [LEDGER_CATEGORY.EXPENSE_OTHER]: "expense_other",
  [LEDGER_CATEGORY.SALARY]: "salary",
  [LEDGER_CATEGORY.FREELANCE]: "freelance",
  [LEDGER_CATEGORY.INCOME_OTHER]: "income_other",
};

export function categoryLabel(category: string, t: Catalog): string {
  const key = CATEGORY_KEYS[category];
  return key ? t.add.categories[key] : category;
}

export interface PickerMonth {
  year: number;
  /** JavaScript month index (0 = January). */
  month: number;
  /** Date-only values (UTC midnight) of every day of the month. */
  days: string[];
}

function pickerMonth(year: number, month: number): PickerMonth {
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return {
    year,
    month,
    days: Array.from({ length: count }, (_, i) =>
      new Date(Date.UTC(year, month, i + 1)).toISOString(),
    ),
  };
}

/** The current month, then the month before, for the date sheet. */
export function pickerMonths(now: Date = new Date()): PickerMonth[] {
  const current = new Date(now.getFullYear(), now.getMonth(), 1);
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return [
    pickerMonth(current.getFullYear(), current.getMonth()),
    pickerMonth(previous.getFullYear(), previous.getMonth()),
  ];
}

/** The day of the month a date-only value falls on, read in UTC. */
export function dayOfMonth(iso: string): number {
  return new Date(iso).getUTCDate();
}

function parseAmount(amount: string, currency: string): number {
  const exponent = CURRENCY_EXPONENT[currency as CurrencyCode] ?? 2;
  return parseAmountToCents(amount, exponent) ?? 0;
}

/** Payload of the even group expense Agregar saves directly; the server splits it. */
export function buildGroupExpenseInput(
  i: {
    groupId: string;
    description: string;
    amount: string;
    currency: string;
    currentMemberId: string;
  },
  t: Catalog,
): { input: CreateExpenseInput; error?: never } | { input?: never; error: string } {
  const amount = parseAmount(i.amount, i.currency);
  if (amount <= 0) return { error: t.add.amountInvalid };
  const description = i.description.trim();
  if (!description) return { error: t.add.descriptionRequired };
  return {
    input: {
      groupId: i.groupId,
      description,
      amount,
      splitType: "even",
      payers: [{ memberId: i.currentMemberId, amount }],
    },
  };
}

/** Payload of a monthly wallet item: a recurring bill or income created already paid. */
export function buildMonthlyBillInput(
  i: {
    type: LedgerEntryType;
    description: string;
    amount: string;
    currency: string;
    category: string;
    /** Date-only value of the chosen day (UTC midnight). */
    date: string;
  },
  t: Catalog,
): { input: CreateBillInput; error?: never } | { input?: never; error: string } {
  const amount = parseAmount(i.amount, i.currency);
  if (amount <= 0) return { error: t.add.amountInvalid };
  const name = i.description.trim();
  if (!name) return { error: t.add.descriptionRequired };
  return {
    input: {
      name,
      amount,
      currency: i.currency,
      category: i.category,
      type: i.type,
      dueDayOfMonth: dayOfMonth(i.date),
      paidOn: i.date,
    },
  };
}
