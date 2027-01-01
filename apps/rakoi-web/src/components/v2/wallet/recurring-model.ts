import type { GroupRecurringRow, RecurringBillRow, WalletDashboardRow } from "@rakoi/api-contract";
import {
  CURRENCIES,
  isValidRecurringFrequency,
  LEDGER_ENTRY_STATUS,
  type RecurringFrequency,
} from "@rakoi/domain/constants";
import { dayInMonth, shiftMonth, storedDay } from "./month-model";

/* What the recurring tab shows, worked out from the bills and the group shares. */

const TIMES_A_YEAR: Record<RecurringFrequency, number> = {
  weekly: 52,
  biweekly: 26,
  monthly: 12,
  yearly: 1,
};

/**
 * Whether a share can be read as so much a month. One whose frequency is not
 * known is listed, and left out of the count and the totals.
 */
export const countsMonthly = (
  row: GroupRecurringRow,
): row is GroupRecurringRow & { frequency: RecurringFrequency } =>
  isValidRecurringFrequency(row.frequency);

const yearlyShare = (row: GroupRecurringRow & { frequency: RecurringFrequency }) =>
  row.userShare * TIMES_A_YEAR[row.frequency];

/** What a share comes to in a month, if that can be told. */
export const monthlyShare = (row: GroupRecurringRow) =>
  countsMonthly(row) ? Math.round(yearlyShare(row) / 12) : undefined;

export const activeCount = (bills: RecurringBillRow[], shares: GroupRecurringRow[]) =>
  bills.filter((bill) => bill.active).length + shares.filter(countsMonthly).length;

export type RecurringTotal = {
  currency: string;
  perMonth: number;
  perYear: number;
  /** The month's part from my own bills, and the rest from the groups'. */
  own: number;
  groups: number;
};

/** One row per currency, soles first: a sum across currencies would mean nothing. */
export function recurringTotals(
  bills: RecurringBillRow[],
  shares: GroupRecurringRow[],
): RecurringTotal[] {
  const sums = new Map<string, { own: number; year: number }>();
  const add = (currency: string, own: number, year: number) => {
    const sum = sums.get(currency) ?? { own: 0, year: 0 };
    sums.set(currency, { own: sum.own + own, year: sum.year + year });
  };
  for (const bill of bills) {
    if (bill.active) add(bill.currency, bill.amount, bill.amount * TIMES_A_YEAR.monthly);
  }
  for (const share of shares.filter(countsMonthly)) add(share.currency, 0, yearlyShare(share));
  if (sums.size === 0) add(CURRENCIES.PEN, 0, 0);

  return [...sums]
    .map(([currency, { own, year }]) => {
      const perMonth = Math.round(year / 12);
      return { currency, perMonth, perYear: year, own, groups: perMonth - own };
    })
    .sort((a, b) => Number(b.currency === CURRENCIES.PEN) - Number(a.currency === CURRENCIES.PEN));
}

export type Due = {
  billId: string;
  name: string;
  day: string;
  amount: number;
  currency: string;
};

type MonthCards = Pick<WalletDashboardRow, "pendingBills" | "paidBills">;

/**
 * The next days my active bills fall due, from `today` on. `cards` is the
 * current month: a bill written for it says its own day and amount, and one
 * paid, skipped or already late is next seen the month after.
 */
export function nextDues(
  bills: RecurringBillRow[],
  { pendingBills, paidBills }: MonthCards,
  today: string,
  limit = 4,
): Due[] {
  const month = today.slice(0, 7);
  const next = (bill: RecurringBillRow): Due => {
    const own = { billId: bill.id, name: bill.name };
    const usual = (of: string) => ({
      ...own,
      day: dayInMonth(of, bill.dueDayOfMonth),
      amount: bill.amount,
      currency: bill.currency,
    });
    const card = pendingBills.find((pending) => pending.billId === bill.id);
    if (card?.status === LEDGER_ENTRY_STATUS.PENDING) {
      const day = storedDay(card.dueDate);
      if (day >= today) return { ...own, day, amount: card.amount, currency: card.currency };
    }
    const done = card !== undefined || paidBills.some((paid) => paid.billId === bill.id);
    const thisMonth = usual(month);
    return done || thisMonth.day < today ? usual(shiftMonth(month, 1)) : thisMonth;
  };

  return bills
    .filter((bill) => bill.active)
    .map(next)
    .sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name))
    .slice(0, limit);
}
