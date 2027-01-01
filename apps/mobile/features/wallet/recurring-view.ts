import { CURRENCIES, RECURRING_FREQUENCIES } from "@rakoi/domain/constants";

import { convertTotals } from "@/features/rates/convert-totals";
import type { RatesSnapshot } from "@/features/rates/convert-totals";
import type { Catalog } from "@/i18n";
import { DEFAULT_CURRENCY } from "@/lib/currency-preference";
import { formatDay } from "@/lib/dates";
import { formatAmount } from "@/lib/format";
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
}

export interface RecurringGroupRowView {
  key: string;
  groupId: string;
  title: string;
  caption: string;
  amount: string;
}

export interface RecurringView {
  card: RecurringCardView;
  bills: RecurringBillRowView[];
  groups: RecurringGroupRowView[];
  empty: boolean;
}

export interface RecurringViewInput {
  bills: RecurringBill[];
  groupRecurring: GroupRecurring[];
  t: Catalog;
  preferredCurrency?: string;
  rates?: RatesSnapshot | null;
  locale?: Locale;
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

/** Everything Fijos draws: the monthly card, bill switches and group shares. */
export function buildRecurringView(input: RecurringViewInput): RecurringView {
  const { bills, groupRecurring, t } = input;
  const totals = new Map<string, CurrencyTotals>();
  let activeCount = 0;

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
    bills: bills.map((bill) => ({
      id: bill.id,
      title: bill.name,
      caption: t.wallet.fixedDueDay(bill.dueDayOfMonth),
      amount: formatAmount(bill.amount, bill.currency),
      active: bill.active,
      toggleLabel: t.wallet.fixedToggleLabel(bill.name),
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
    empty: bills.length === 0 && groupRecurring.length === 0,
  };
}
