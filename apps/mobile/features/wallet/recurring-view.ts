import { CURRENCIES, RECURRING_FREQUENCIES } from "@rakoi/domain/constants";

import { convertTotals } from "@rakoi/domain/rates";
import type { RatesSnapshot } from "@rakoi/domain/rates";
import type { Catalog } from "@/i18n";
import { DEFAULT_CURRENCY } from "@/lib/currency-preference";
import { formatDay } from "@/lib/dates";
import { formatAmount, formatNet } from "@/lib/format";
import type { Locale } from "@/lib/locale-preference";

import type { GroupRecurring, RecurringBill } from "./types";

export interface RecurringOtherCurrencyView {
  currency: string;
  monthly: number;
  label: string;
}

export interface RecurringCardView {
  title: string;
  currency: string;
  monthly: number;
  yearlyLabel: string;
  activeLabel: string;
  /** Set only when the totals were converted. */
  rateNote: string | null;
  others: RecurringOtherCurrencyView[];
}

export interface RecurringBillRowView {
  id: string;
  title: string;
  caption: string;
  amount: string;
  active: boolean;
  toggleLabel: string;
  /** Label of the title, which opens the item. */
  editLabel: string;
}

export interface RecurringGroupRowView {
  key: string;
  groupId: string;
  title: string;
  caption: string;
  amount: string;
}

export interface RecurringIncomeRowView {
  id: string;
  title: string;
  caption: string;
  amount: string;
  active: boolean;
  toggleLabel: string;
  /** Label of the title, which opens the item. */
  editLabel: string;
}

export interface RecurringFreeOtherView {
  currency: string;
  monthly: number;
  label: string;
}

export interface RecurringFreeView {
  label: string;
  currency: string;
  monthly: number;
  amount: string;
  /** Set only when the remainder was converted. */
  rateNote: string | null;
  others: RecurringFreeOtherView[];
}

export interface RecurringView {
  card: RecurringCardView;
  income: RecurringIncomeRowView[];
  free: RecurringFreeView | null;
  bills: RecurringBillRowView[];
  groups: RecurringGroupRowView[];
  empty: boolean;
}

export interface RecurringViewInput {
  bills: RecurringBill[];
  incomeBills: RecurringBill[];
  groupRecurring: GroupRecurring[];
  t: Catalog;
  preferredCurrency?: string;
  rates?: RatesSnapshot | null;
  locale?: Locale;
  /** False while recurring income loads or after it fails. */
  incomeReady?: boolean;
}

/** Integer division rounded half up for positive minor-unit amounts. */
function roundDivide(numerator: number, denominator: number): number {
  const quotient = Math.floor(numerator / denominator);
  const remainder = numerator - quotient * denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}

/**
 * A recurring share as an integer monthly amount. Each item is rounded once,
 * so a total never drifts from adding the rounded items shown on the list.
 */
export function monthlyShare(amount: number, frequency: string): number {
  switch (frequency) {
    case RECURRING_FREQUENCIES.WEEKLY:
      return roundDivide(amount * 52, 12);
    case RECURRING_FREQUENCIES.BIWEEKLY:
      return roundDivide(amount * 26, 12);
    case RECURRING_FREQUENCIES.YEARLY:
      return roundDivide(amount, 12);
    default:
      return amount;
  }
}

/** A recurring share as an integer yearly amount, before any monthly rounding. */
export function yearlyShare(amount: number, frequency: string): number {
  switch (frequency) {
    case RECURRING_FREQUENCIES.WEEKLY:
      return amount * 52;
    case RECURRING_FREQUENCIES.BIWEEKLY:
      return amount * 26;
    case RECURRING_FREQUENCIES.YEARLY:
      return amount;
    default:
      return amount * 12;
  }
}

function frequencyLabel(frequency: string, t: Catalog): string | null {
  switch (frequency) {
    case RECURRING_FREQUENCIES.WEEKLY:
      return t.wallet.frequencies.weekly;
    case RECURRING_FREQUENCIES.BIWEEKLY:
      return t.wallet.frequencies.biweekly;
    case RECURRING_FREQUENCIES.YEARLY:
      return t.wallet.frequencies.yearly;
    default:
      return null;
  }
}

interface CurrencyTotals {
  monthly: number;
  yearly: number;
}

function addTotals(
  totals: Map<string, CurrencyTotals>,
  currency: string,
  monthly: number,
  yearly: number,
): void {
  const current = totals.get(currency) ?? { monthly: 0, yearly: 0 };
  current.monthly += monthly;
  current.yearly += yearly;
  totals.set(currency, current);
}

/** A remainder: plain when positive, signed with a minus when negative. */
function formatFree(amount: number, currency: string): string {
  return amount < 0 ? formatNet(amount, currency) : formatAmount(amount, currency);
}

/** Everything Fijos draws: the monthly card, income, remainder, switches and group shares. */
export function buildRecurringView(input: RecurringViewInput): RecurringView {
  const { bills, incomeBills, groupRecurring, t } = input;
  const totals = new Map<string, CurrencyTotals>();
  const incomeTotals = new Map<string, number>();
  let activeCount = 0;
  let activeIncome = 0;

  for (const bill of bills) {
    if (!bill.active) continue;
    activeCount += 1;
    addTotals(totals, bill.currency, bill.amount, bill.amount * 12);
  }
  for (const item of groupRecurring) {
    activeCount += 1;
    addTotals(
      totals,
      item.currency,
      monthlyShare(item.userShare, item.frequency),
      yearlyShare(item.userShare, item.frequency),
    );
  }
  for (const bill of incomeBills) {
    if (!bill.active) continue;
    activeIncome += 1;
    incomeTotals.set(bill.currency, (incomeTotals.get(bill.currency) ?? 0) + bill.amount);
  }

  const ranked = [...totals.entries()]
    .map(([currency, { monthly, yearly }]) => ({ currency, monthly, yearly }))
    .sort((a, b) => {
      if (b.monthly !== a.monthly) return b.monthly - a.monthly;
      const soles = Number(b.currency === CURRENCIES.PEN) - Number(a.currency === CURRENCIES.PEN);
      if (soles !== 0) return soles;
      return a.currency.localeCompare(b.currency);
    });
  const converted = convertTotals(
    ranked.map((entry) => ({
      currency: entry.currency,
      values: { monthly: entry.monthly, yearly: entry.yearly },
    })),
    input.preferredCurrency ?? DEFAULT_CURRENCY,
    input.rates ?? null,
  );
  const mainCurrency = converted.currency;
  const mainMonthly = converted.values.monthly ?? 0;
  const mainYearly = converted.values.yearly ?? 0;
  const locale = input.locale ?? "es";

  let free: RecurringFreeView | null = null;
  if (activeIncome > 0) {
    const currencies = new Set([...totals.keys(), ...incomeTotals.keys()]);
    const rankedFree = [...currencies]
      .map((currency) => {
        const income = incomeTotals.get(currency) ?? 0;
        const expense = totals.get(currency)?.monthly ?? 0;
        return { currency, income, expense, monthly: income - expense };
      })
      .sort((a, b) => {
        if (b.income !== a.income) return b.income - a.income;
        if (b.expense !== a.expense) return b.expense - a.expense;
        const soles = Number(b.currency === CURRENCIES.PEN) - Number(a.currency === CURRENCIES.PEN);
        if (soles !== 0) return soles;
        return a.currency.localeCompare(b.currency);
      });
    const freeConverted = convertTotals(
      rankedFree.map((entry) => ({
        currency: entry.currency,
        values: { monthly: entry.monthly },
      })),
      input.preferredCurrency ?? DEFAULT_CURRENCY,
      input.rates ?? null,
    );
    const freeMonthly = freeConverted.values.monthly ?? 0;
    free = {
      label: t.wallet.fixedFree,
      currency: freeConverted.currency,
      monthly: freeMonthly,
      amount: formatFree(freeMonthly, freeConverted.currency),
      rateNote:
        freeConverted.converted && freeConverted.rateDate
          ? t.common.convertedWith(formatDay(freeConverted.rateDate, locale))
          : null,
      others: freeConverted.others.map((other) => {
        const monthly = other.values.monthly ?? 0;
        return {
          currency: other.currency,
          monthly,
          label: t.wallet.fixedOtherCurrency(formatFree(monthly, other.currency)),
        };
      }),
    };
  }

  return {
    card: {
      title: t.wallet.fixedCardTitle,
      currency: mainCurrency,
      monthly: mainMonthly,
      yearlyLabel: t.wallet.fixedYearly(formatAmount(mainYearly, mainCurrency)),
      activeLabel: t.wallet.fixedActiveCount(activeCount),
      rateNote:
        converted.converted && converted.rateDate
          ? t.common.convertedWith(formatDay(converted.rateDate, locale))
          : null,
      others: converted.others.map((other) => {
        const monthly = other.values.monthly ?? 0;
        return {
          currency: other.currency,
          monthly,
          label: t.wallet.fixedOtherCurrency(formatAmount(monthly, other.currency)),
        };
      }),
    },
    income: incomeBills.map((bill) => ({
      id: bill.id,
      title: bill.name,
      caption: t.wallet.entersDay(bill.dueDayOfMonth),
      amount: formatNet(bill.amount, bill.currency),
      active: bill.active,
      toggleLabel: t.wallet.fixedToggleLabel(bill.name),
      editLabel: t.wallet.editLabel(bill.name),
    })),
    free,
    bills: bills.map((bill) => ({
      id: bill.id,
      title: bill.name,
      caption: t.wallet.fixedDueDay(bill.dueDayOfMonth),
      amount: formatAmount(bill.amount, bill.currency),
      active: bill.active,
      toggleLabel: t.wallet.fixedToggleLabel(bill.name),
      editLabel: t.wallet.editLabel(bill.name),
    })),
    groups: groupRecurring.map((item) => {
      const base = t.wallet.yourShareOf(item.groupName);
      const frequency = frequencyLabel(item.frequency, t);
      return {
        key: item.configId,
        groupId: item.groupId,
        title: item.name,
        caption: frequency ? `${base} · ${frequency}` : base,
        amount: formatAmount(item.userShare, item.currency),
      };
    }),
    empty:
      (input.incomeReady ?? true) &&
      bills.length === 0 &&
      incomeBills.length === 0 &&
      groupRecurring.length === 0,
  };
}
