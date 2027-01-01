import { catalogFor } from "@/i18n";
import type { Locale } from "@/lib/locale-preference";

/**
 * Dates for the mobile screens. Month names are written here because the short
 * forms `Intl` returns differ between Hermes, JavaScriptCore and Node.
 */
const SHORT_MONTHS: Record<Locale, string[]> = {
  es: [
    "ene.",
    "feb.",
    "mar.",
    "abr.",
    "may.",
    "jun.",
    "jul.",
    "ago.",
    "set.",
    "oct.",
    "nov.",
    "dic.",
  ],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const MONTHS: Record<Locale, string[]> = {
  es: [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "setiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ],
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * The calendar day of an API date, as a local midnight. The API stores date-only
 * values (a bill's due date, a wallet entry's day) as UTC midnight; reading those
 * in local time would move them to the previous day in Peru.
 */
function calendarDay(iso: string): Date {
  const date = new Date(iso);
  const isDateOnly = date.getTime() % DAY === 0;
  return isDateOnly
    ? new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    : new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Whole calendar days from `now` to the date: 0 today, -1 yesterday, 1 tomorrow. */
export function daysFromToday(iso: string, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((calendarDay(iso).getTime() - today.getTime()) / DAY);
}

/** "30 dic." / "30 Dec" */
export function formatDay(iso: string, locale: Locale): string {
  const day = calendarDay(iso);
  return `${day.getDate()} ${SHORT_MONTHS[locale][day.getMonth()]}`;
}

/** "Hoy", "Ayer" or "27 dic." */
export function relativeDay(iso: string, locale: Locale, now = new Date()): string {
  const days = daysFromToday(iso, now);
  const copy = catalogFor(locale).dates;
  if (days === 0) return copy.today;
  if (days === -1) return copy.yesterday;
  return formatDay(iso, locale);
}

/** Age of an event: "Ahora", "5 min", "2 h", "Ayer", "4 d" or "20 dic." */
export function timeAgo(iso: string, locale: Locale, now = new Date()): string {
  const elapsed = now.getTime() - new Date(iso).getTime();
  if (elapsed < MINUTE) return catalogFor(locale).dates.now;
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h`;
  if (elapsed < 2 * DAY) return catalogFor(locale).dates.yesterday;
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)} d`;
  return formatDay(iso, locale);
}

/** "Venció ayer", "Vence hoy", "Vence en 2 días". */
export function dueLabel(iso: string, locale: Locale, now = new Date()): string {
  const days = daysFromToday(iso, now);
  const copy = catalogFor(locale).dates;
  if (days === 0) return copy.dueToday;
  if (days === 1) return copy.dueTomorrow;
  if (days > 1) return copy.dueInDays(days);
  if (days === -1) return copy.dueYesterday;
  return copy.dueDaysAgo(-days);
}

/** Span covered by a list of dates: "26 al 30 de diciembre". Empty without dates. */
export function dateRange(isos: string[], locale: Locale): string {
  if (isos.length === 0) return "";
  const copy = catalogFor(locale).dates;
  const month = (day: Date) => MONTHS[locale][day.getMonth()]!;
  const days = isos.map(calendarDay).sort((a, b) => a.getTime() - b.getTime());
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const end = copy.singleDay(last.getDate(), month(last));
  if (first.getTime() === last.getTime()) return end;
  const sameMonth =
    first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  return sameMonth
    ? copy.sameMonth(first.getDate(), last.getDate(), month(last))
    : copy.crossMonth(first.getDate(), month(first), last.getDate(), month(last));
}

/** Month key the wallet API expects, e.g. "2026-12". */
export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** The month before a month key, e.g. "2026-11" for "2026-12". */
export function previousMonthKey(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthKey(new Date(year!, monthNumber! - 2, 1));
}

/** The month after a month key, e.g. "2026-01" for "2025-12". */
export function nextMonthKey(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthKey(new Date(year!, monthNumber!, 1));
}

/** Short month and year for the month switcher: "Dic. 2026" / "Dec 2026". */
export function monthLabel(month: string, locale: Locale): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const short = SHORT_MONTHS[locale][monthNumber! - 1]!;
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} ${year}`;
}

export function monthName(locale: Locale, date = new Date()): string {
  return MONTHS[locale][date.getMonth()]!;
}

/** Long month name of a month key, e.g. "diciembre" for "2026-12". */
export function monthNameFor(month: string, locale: Locale): string {
  const [, monthNumber] = month.split("-").map(Number);
  return MONTHS[locale][monthNumber! - 1]!;
}

/** The device's calendar day as the date-only value the API stores (UTC midnight). */
export function isoDay(date = new Date()): string {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString();
}
