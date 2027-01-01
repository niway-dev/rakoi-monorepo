import type {
  LedgerEntryRow,
  PendingBillCardRow,
  RecurringBillRow,
  WalletDashboardRow,
} from "@rakoi/api-contract";
import {
  CURRENCIES,
  LEDGER_ENTRY_SOURCE,
  LEDGER_ENTRY_STATUS,
  LEDGER_ENTRY_TYPE,
} from "@rakoi/domain/constants";
import { dateLocale } from "@/lib/format";
import { dayBefore } from "../add/days";

/* What the month screen shows, worked out from what the dashboard sends. */

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The months the wallet goes to: a year outside them is a mistake in the address. */
export const FIRST_MONTH = "1900-01";
export const LAST_MONTH = "2100-12";

export const parseMonth = (value: unknown): string | undefined =>
  typeof value === "string" && MONTH.test(value) && value >= FIRST_MONTH && value <= LAST_MONTH
    ? value
    : undefined;

export function shiftMonth(month: string, by: number): string {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
}

/** "December" in English, "diciembre" in Spanish. */
export function monthName(month: string, locale: string) {
  const tag = dateLocale(locale);
  const name = new Intl.DateTimeFormat(tag, { month: "long", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00.000Z`),
  );
  // A month on its own comes capitalized, which Spanish does not do mid-sentence.
  return locale === "es" ? name.toLocaleLowerCase(tag) : name;
}

export function monthTitle(month: string, locale: string) {
  const name = monthName(month, locale);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
}

export type CurrencyTotals = { currency: string; in: number; out: number; net: number };

/**
 * In, out and what is left, one row per currency and soles first, from the
 * server's rows. Its single totals add soles to dollars, so they are not used.
 */
export function currencyTotals(totals: WalletDashboardRow["totalsByCurrency"]): CurrencyTotals[] {
  if (totals.length === 0) return [{ currency: CURRENCIES.PEN, in: 0, out: 0, net: 0 }];
  return totals
    .map(({ currency, totalIn, totalOut }) => ({
      currency,
      in: totalIn,
      out: totalOut,
      net: totalIn - totalOut,
    }))
    .sort((a, b) => Number(b.currency === CURRENCIES.PEN) - Number(a.currency === CURRENCIES.PEN));
}

/** Turns an instant into the day it fell on, as "YYYY-MM-DD". */
type InstantDay = (iso: string) => string;

/** A day the person picked is stored as its own midnight UTC. */
export const storedDay = (iso: string) => iso.slice(0, 10);

/**
 * A payment is stamped with its moment. A bill added as already paid keeps the
 * day picked, which reads as midnight UTC.
 */
export const paidDay = (paidAt: string, instantDay: InstantDay) =>
  paidAt.endsWith("T00:00:00.000Z") ? storedDay(paidAt) : instantDay(paidAt);

/** A group share carries the moment the expense was written, not a picked day. */
export const entryDay = (entry: LedgerEntryRow, instantDay: InstantDay) =>
  entry.source === LEDGER_ENTRY_SOURCE.GROUP_EXPENSE
    ? instantDay(entry.date)
    : storedDay(entry.date);

/** The server writes "Name — December 2026" for a bill: the month is already on screen. */
export function entryName(entry: LedgerEntryRow, month: string) {
  if (entry.source !== LEDGER_ENTRY_SOURCE.RECURRING_BILL) return entry.description;
  const suffix = ` — ${monthTitle(month, "en")}`;
  return entry.description.endsWith(suffix)
    ? entry.description.slice(0, -suffix.length)
    : entry.description;
}

export type MovementFilter = "all" | "in" | "out";

/** Newest day first. The API promises no order, so a day has its own. */
export function movementsOf(
  entries: LedgerEntryRow[],
  filter: MovementFilter,
  instantDay: InstantDay,
) {
  const wanted = filter === "in" ? LEDGER_ENTRY_TYPE.INCOME : LEDGER_ENTRY_TYPE.EXPENSE;
  return entries
    .filter((entry) => filter === "all" || entry.type === wanted)
    .map((entry) => ({ entry, day: entryDay(entry, instantDay) }))
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        b.entry.createdAt.localeCompare(a.entry.createdAt) ||
        a.entry.id.localeCompare(b.entry.id),
    );
}

const isSkipped = (bill: PendingBillCardRow) => bill.status === LEDGER_ENTRY_STATUS.SKIPPED;

export function billsOfMonth({
  pendingBills,
  paidBills,
}: Pick<WalletDashboardRow, "pendingBills" | "paidBills">) {
  const open = pendingBills
    .filter((bill) => bill.status !== LEDGER_ENTRY_STATUS.CONFIRMED)
    .sort(
      (a, b) =>
        Number(isSkipped(a)) - Number(isSkipped(b)) ||
        a.dueDate.localeCompare(b.dueDate) ||
        a.name.localeCompare(b.name),
    );
  const paid = [...paidBills].sort(
    (a, b) => b.paidAt.localeCompare(a.paidAt) || a.billEntryId.localeCompare(b.billEntryId),
  );
  return { open, paid, total: paid.length + open.filter((bill) => !isSkipped(bill)).length };
}

export function dueLine(dueDate: string, today: string) {
  const day = storedDay(dueDate);
  const state =
    day === today
      ? "dueToday"
      : day === dayBefore(today)
        ? "overdueYesterday"
        : day < today
          ? "overdueOn"
          : dayBefore(day) === today
            ? "dueTomorrow"
            : "dueOn";
  return { state, day } as const;
}

/** The day a bill falls on in `month`: the server moves 29-31 to the last day. */
export function dayInMonth(month: string, dueDay: number) {
  const lastDay = Number(dayBefore(`${shiftMonth(month, 1)}-01`).slice(8));
  return `${month}-${String(Math.min(dueDay, lastDay)).padStart(2, "0")}`;
}

/** The first two bills of the month after `month`. */
export function comingUp(bills: RecurringBillRow[], month: string) {
  const next = shiftMonth(month, 1);
  return bills
    .filter((bill) => bill.active)
    .map((bill) => ({ name: bill.name, day: dayInMonth(next, bill.dueDayOfMonth) }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name))
    .slice(0, 2);
}

/** A sentence that ends in a short month ("2 ene.") already has its dot. */
export const oneStop = (sentence: string) => sentence.replace(/(?<!\.)\.\.$/, ".");
