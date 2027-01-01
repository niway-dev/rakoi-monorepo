import { utcMonthKey } from "@rakoi/application/wallet";

export { utcMonthKey, isMonthCurrentInAnyTimezone } from "@rakoi/application/wallet";

export function currentMonth(now: Date = new Date()): string {
  return utcMonthKey(now);
}
