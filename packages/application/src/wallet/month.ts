const HOUR_MS = 60 * 60 * 1000;

/*
 * The server does not know the time zone of the person asking. At any instant
 * the month on their device is between the month in UTC-12 and the one in UTC+14.
 */
export function utcMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The earliest month anyone could be in at `instant`. */
export function earliestMonthAt(instant: Date): string {
  return utcMonthKey(new Date(instant.getTime() - 12 * HOUR_MS));
}

/** The latest month anyone could be in at `instant`. */
export function latestMonthAt(instant: Date): string {
  return utcMonthKey(new Date(instant.getTime() + 14 * HOUR_MS));
}

export function isMonthCurrentInAnyTimezone(month: string, now: Date = new Date()): boolean {
  return month === earliestMonthAt(now) || month === latestMonthAt(now);
}
