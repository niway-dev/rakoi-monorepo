import { CURRENCIES, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";

import { convertTotals } from "@rakoi/domain/rates";
import type { RatesSnapshot } from "@rakoi/domain/rates";
import type { Catalog } from "@/i18n";
import { DEFAULT_CURRENCY } from "@/lib/currency-preference";
import {
  daysFromToday,
  dueLabel,
  formatDay,
  monthKey,
  monthNameFor,
  nextMonthKey,
  previousMonthKey,
  relativeDay,
} from "@/lib/dates";
import { formatAmount, formatNet } from "@/lib/format";
import type { Locale } from "@/lib/locale-preference";

import type { ConfirmEntryVariables } from "./confirm-entry";
import type { CurrencyTotal, IncomeCard, LedgerEntry, PaidBill, PendingBill } from "./types";

export type WalletFilter = "all" | "in" | "out";

export const WALLET_FILTERS: readonly WalletFilter[] = ["all", "in", "out"];

export interface MonthNav {
  previous: string;
  /** Null on the current month: the view never goes forward past it. */
  next: string | null;
}

/** Previous and next month keys of the switcher, clamped at the current month. */
export function monthNav(month: string, now = new Date()): MonthNav {
  const current = monthKey(now);
  return {
    previous: previousMonthKey(month),
    next: month < current ? nextMonthKey(month) : null,
  };
}

export interface WalletMonthState {
  /** Month shown in the header and navigator: the one the person selected. */
  month: string;
  nav: MonthNav;
  /** True only when the dashboard on screen belongs to the selected month. */
  ready: boolean;
}

/** Header, navigator and readiness all read the selected month, never placeholder data. */
export function walletMonthState(
  selected: string,
  dataMonth: string | undefined,
  now = new Date(),
): WalletMonthState {
  return {
    month: selected,
    nav: monthNav(selected, now),
    ready: dataMonth === selected,
  };
}

export interface MonthError {
  month: string;
  message: string;
}

/** A failed action shows only under the month where it started. */
export function errorInMonth(error: MonthError | null, month: string): string | null {
  return error && error.month === month ? error.message : null;
}

export interface OtherCurrencyView {
  currency: string;
  net: number;
  label: string;
}

export interface WalletCardView {
  currency: string;
  net: number;
  label: string;
  inLabel: string;
  outLabel: string;
  /** Set only when the totals were converted. */
  rateNote: string | null;
  others: OtherCurrencyView[];
}

export type BillRowKind = "unpaid" | "paidToday" | "skipped" | "income" | "incomeToday";
export type BillAction = "confirm" | "unconfirm" | "unskip";

export interface BillRowView {
  key: string;
  kind: BillRowKind;
  entryId: string | null;
  title: string;
  caption: string;
  action: BillAction | null;
  actionLabel: string | null;
  actionAccessibilityLabel: string | null;
  /** What the confirm action sends; null on rows that are not confirmed. */
  confirm: ConfirmEntryVariables | null;
  /** Opens the item to change this month's amount; unpaid expenses only. */
  change: { billId: string; label: string; accessibilityLabel: string } | null;
  /** The quiet last action of an unpaid expense. */
  skip: { label: string; accessibilityLabel: string } | null;
}

export interface BillsView {
  visible: boolean;
  paid: number;
  total: number;
  percent: number;
  progressLabel: string | null;
  rows: BillRowView[];
}

export interface MovementView {
  id: string;
  title: string;
  caption: string;
  amount: string;
  income: boolean;
}

export interface WalletMonthView {
  card: WalletCardView;
  bills: BillsView;
  movements: MovementView[];
  movementsEmpty: string | null;
}

export interface WalletMonthInput {
  month: string;
  pendingBills: PendingBill[];
  paidBills: PaidBill[];
  expectedIncome?: IncomeCard[];
  totalsByCurrency: CurrencyTotal[];
  recentEntries: LedgerEntry[];
  filter: WalletFilter;
  locale: Locale;
  t: Catalog;
  preferredCurrency?: string;
  rates?: RatesSnapshot | null;
  now?: Date;
}

interface RankedTotal extends CurrencyTotal {
  net: number;
  activity: number;
}

/** The currency with the most money moving goes on the card; soles win ties. */
function rankTotals(totals: CurrencyTotal[]): RankedTotal[] {
  return totals
    .map((total) => ({
      ...total,
      net: total.totalIn - total.totalOut,
      activity: total.totalIn + total.totalOut,
    }))
    .sort((a, b) => {
      if (b.activity !== a.activity) return b.activity - a.activity;
      const soles = Number(b.currency === CURRENCIES.PEN) - Number(a.currency === CURRENCIES.PEN);
      if (soles !== 0) return soles;
      return a.currency.localeCompare(b.currency);
    });
}

function cardView(
  totals: CurrencyTotal[],
  monthLong: string,
  t: Catalog,
  preferredCurrency: string,
  rates: RatesSnapshot | null,
  locale: Locale,
): WalletCardView {
  const converted = convertTotals(
    rankTotals(totals).map((total) => ({
      currency: total.currency,
      values: { in: total.totalIn, out: total.totalOut },
    })),
    preferredCurrency,
    rates,
  );
  const totalIn = converted.values.in ?? 0;
  const totalOut = converted.values.out ?? 0;
  const net = totalIn - totalOut;
  return {
    currency: converted.currency,
    net,
    label: net < 0 ? t.wallet.over(monthLong) : t.wallet.left(monthLong),
    inLabel: t.wallet.in(formatAmount(totalIn, converted.currency)),
    outLabel: t.wallet.out(formatAmount(totalOut, converted.currency)),
    rateNote:
      converted.converted && converted.rateDate
        ? t.common.convertedWith(formatDay(converted.rateDate, locale))
        : null,
    others: converted.others.map((other) => {
      const otherNet = (other.values.in ?? 0) - (other.values.out ?? 0);
      return {
        currency: other.currency,
        net: otherNet,
        label: t.wallet.otherCurrency(formatNet(otherNet, other.currency)),
      };
    }),
  };
}

function byBillEntry<T extends { billEntryId: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.billEntryId)) return false;
    seen.add(item.billEntryId);
    return true;
  });
}

function billTitle(name: string, amount: number, currency: string): string {
  return `${name}, ${formatAmount(amount, currency)}`;
}

/** Day of the month of a date-only value, read in UTC. */
function dueDay(iso: string): number {
  return new Date(iso).getUTCDate();
}

function billsView(input: {
  pendingBills: PendingBill[];
  paidBills: PaidBill[];
  expectedIncome: IncomeCard[];
  month: string;
  monthLong: string;
  locale: Locale;
  t: Catalog;
  now: Date;
}): BillsView {
  const { month, monthLong, locale, t, now } = input;
  const skipText = month === monthKey(now) ? t.wallet.skipThisMonth : t.wallet.skipMonth(monthLong);
  const pending = byBillEntry(input.pendingBills);
  const paidBills = byBillEntry(input.paidBills);
  const income = byBillEntry(input.expectedIncome);
  const incomePending = income
    .filter((card) => card.paidAt === null && card.status !== "skipped")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
  const incomeToday = income
    .filter((card) => card.paidAt !== null && daysFromToday(card.paidAt, now) === 0)
    .sort((a, b) => a.paidAt!.localeCompare(b.paidAt!) || a.name.localeCompare(b.name));
  const unpaid = pending
    .filter((bill) => bill.status !== "skipped")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
  const skipped = pending
    .filter((bill) => bill.status === "skipped")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
  const paidToday = paidBills
    .filter((bill) => daysFromToday(bill.paidAt, now) === 0)
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt) || a.name.localeCompare(b.name));

  const rows: BillRowView[] = [
    ...unpaid.map((bill): BillRowView => {
      const hasEntry = bill.entryId !== null;
      return {
        key: `unpaid:${bill.billEntryId}`,
        kind: "unpaid",
        entryId: bill.entryId,
        title: billTitle(bill.name, bill.amount, bill.currency),
        caption: dueLabel(bill.dueDate, locale, now),
        action: hasEntry ? "confirm" : null,
        actionLabel: hasEntry ? t.wallet.paid : null,
        actionAccessibilityLabel: hasEntry ? t.wallet.paidLabel(bill.name) : null,
        confirm:
          bill.entryId !== null
            ? { entryId: bill.entryId, amount: bill.amount, note: bill.note }
            : null,
        change: {
          billId: bill.billId,
          label: t.wallet.changeAmount,
          accessibilityLabel: t.wallet.changeAmountLabel(bill.name),
        },
        skip: hasEntry
          ? { label: skipText, accessibilityLabel: t.wallet.skipLabel(bill.name, monthLong) }
          : null,
      };
    }),
    ...paidToday.map((bill): BillRowView => {
      const hasEntry = bill.entryId !== null;
      return {
        key: `paid:${bill.billEntryId}`,
        kind: "paidToday",
        entryId: bill.entryId,
        title: billTitle(bill.name, bill.amount, bill.currency),
        caption: t.wallet.paidToday,
        action: hasEntry ? "unconfirm" : null,
        actionLabel: hasEntry ? t.wallet.undo : null,
        actionAccessibilityLabel: hasEntry ? t.wallet.undoLabel(bill.name) : null,
        confirm: null,
        change: null,
        skip: null,
      };
    }),
    ...skipped.map((bill): BillRowView => {
      const hasEntry = bill.entryId !== null;
      return {
        key: `skipped:${bill.billEntryId}`,
        kind: "skipped",
        entryId: bill.entryId,
        title: billTitle(bill.name, bill.amount, bill.currency),
        caption: t.wallet.skippedIn(monthLong),
        action: hasEntry ? "unskip" : null,
        actionLabel: hasEntry ? t.wallet.undo : null,
        actionAccessibilityLabel: hasEntry ? t.wallet.undoLabel(bill.name) : null,
        confirm: null,
        change: null,
        skip: null,
      };
    }),
    ...incomePending.map((card): BillRowView => {
      const hasEntry = card.entryId !== null;
      return {
        key: `income:${card.billEntryId}`,
        kind: "income",
        entryId: card.entryId,
        title: billTitle(card.name, card.amount, card.currency),
        caption: t.wallet.entersDay(dueDay(card.dueDate)),
        action: hasEntry ? "confirm" : null,
        actionLabel: hasEntry ? t.wallet.entered : null,
        actionAccessibilityLabel: hasEntry ? t.wallet.enteredLabel(card.name) : null,
        confirm:
          card.entryId !== null
            ? { entryId: card.entryId, amount: card.amount, note: card.note }
            : null,
        change: null,
        skip: null,
      };
    }),
    ...incomeToday.map((card): BillRowView => {
      const hasEntry = card.entryId !== null;
      return {
        key: `incomeToday:${card.billEntryId}`,
        kind: "incomeToday",
        entryId: card.entryId,
        title: billTitle(card.name, card.amount, card.currency),
        caption: t.wallet.enteredToday,
        action: hasEntry ? "unconfirm" : null,
        actionLabel: hasEntry ? t.wallet.undo : null,
        actionAccessibilityLabel: hasEntry ? t.wallet.undoLabel(card.name) : null,
        confirm: null,
        change: null,
        skip: null,
      };
    }),
  ];

  const paid = paidBills.length;
  const total = unpaid.length + paid;
  return {
    visible: total > 0 || rows.length > 0,
    paid,
    total,
    percent: total > 0 ? Math.round((paid / total) * 100) : 0,
    progressLabel: total > 0 ? t.wallet.billsProgress(paid, total) : null,
    rows,
  };
}

function movementsView(input: {
  entries: LedgerEntry[];
  filter: WalletFilter;
  monthLong: string;
  locale: Locale;
  t: Catalog;
  now: Date;
}): { movements: MovementView[]; movementsEmpty: string | null } {
  const { entries, filter, monthLong, locale, t, now } = input;
  const movements = entries
    .filter((entry) => {
      const income = entry.type === LEDGER_ENTRY_TYPE.INCOME;
      return filter === "all" || (filter === "in" ? income : !income);
    })
    .map((entry): MovementView => {
      const income = entry.type === LEDGER_ENTRY_TYPE.INCOME;
      return {
        id: entry.id,
        title: entry.description,
        caption: relativeDay(entry.date, locale, now),
        amount: formatNet(income ? entry.amount : -entry.amount, entry.currency),
        income,
      };
    });
  if (movements.length > 0) return { movements, movementsEmpty: null };
  const movementsEmpty =
    filter === "all"
      ? t.wallet.empty
      : filter === "in"
        ? t.wallet.emptyIn(monthLong)
        : t.wallet.emptyOut(monthLong);
  return { movements, movementsEmpty };
}

/** Everything Billetera draws for one month, computed from the live dashboard. */
export function buildWalletMonth(input: WalletMonthInput): WalletMonthView {
  const now = input.now ?? new Date();
  const monthLong = monthNameFor(input.month, input.locale);
  return {
    card: cardView(
      input.totalsByCurrency,
      monthLong,
      input.t,
      input.preferredCurrency ?? DEFAULT_CURRENCY,
      input.rates ?? null,
      input.locale,
    ),
    bills: billsView({
      pendingBills: input.pendingBills,
      paidBills: input.paidBills,
      expectedIncome: input.expectedIncome ?? [],
      month: input.month,
      monthLong,
      locale: input.locale,
      t: input.t,
      now,
    }),
    ...movementsView({
      entries: input.recentEntries,
      filter: input.filter,
      monthLong,
      locale: input.locale,
      t: input.t,
      now,
    }),
  };
}
