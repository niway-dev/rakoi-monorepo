/*
 * A day as "YYYY-MM-DD", always the one on the person's own calendar. Sending
 * `new Date(day)` puts it at midnight UTC, which is how the wallet stores a day
 * and reads it back.
 */

export const localDay = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

export const today = () => localDay(new Date());

export const dayOfMonth = (day: string) => Number(day.slice(8, 10));

export function dayBefore(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** "Dec 5", with the year when it is not this one and `withYear` is left on. */
export function formatDay(day: string, locale: string, withYear = true): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-PE" : locale, {
    day: "numeric",
    month: "short",
    ...(withYear && day.slice(0, 4) !== today().slice(0, 4) && { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`));
}
