const HOUR_MS = 60 * 60 * 1000;

export function utcMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function currentMonth(now: Date = new Date()): string {
  return utcMonthKey(now);
}

/**
 * A device month can be the current month in any timezone from UTC-12 to UTC+14,
 * so both the earliest and latest local months count as "current".
 */
export function isMonthCurrentInAnyTimezone(month: string, now: Date = new Date()): boolean {
  const earliest = utcMonthKey(new Date(now.getTime() - 12 * HOUR_MS));
  const latest = utcMonthKey(new Date(now.getTime() + 14 * HOUR_MS));
  return month === earliest || month === latest;
}
