/*
 * A day as "YYYY-MM-DD", always the one on the person's own calendar. Sending
 * `new Date(day)` puts it at midnight UTC, which is how the wallet stores a day
 * and reads it back.
 */

import { dateLocale } from "@/lib/format";

export const localDay = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

export const today = () => localDay(new Date());

export const dayOfMonth = (day: string) => Number(day.slice(8, 10));

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const dayBefore = (day: string) => addDays(day, -1);

/**
 * "Dec 5", with the year when it is not the one of `asOf`; `null` never writes
 * it. A screen the server also renders passes the day of `useDays`, so both
 * write the same.
 */
export function formatDay(day: string, locale: string, asOf: string | null = today()): string {
  return new Intl.DateTimeFormat(dateLocale(locale), {
    day: "numeric",
    month: "short",
    ...(asOf && day.slice(0, 4) !== asOf.slice(0, 4) && { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`));
}
