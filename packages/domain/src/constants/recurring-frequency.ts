import type { ObjectProperties } from "../types";

export const RECURRING_FREQUENCIES = {
  WEEKLY: "weekly",
  BIWEEKLY: "biweekly",
  MONTHLY: "monthly",
  YEARLY: "yearly",
} as const;

export type RecurringFrequency = ObjectProperties<typeof RECURRING_FREQUENCIES>;

export const RECURRING_FREQUENCY_VALUES = [
  RECURRING_FREQUENCIES.WEEKLY,
  RECURRING_FREQUENCIES.BIWEEKLY,
  RECURRING_FREQUENCIES.MONTHLY,
  RECURRING_FREQUENCIES.YEARLY,
] as const;

export function isValidRecurringFrequency(value: string): value is RecurringFrequency {
  return Object.values(RECURRING_FREQUENCIES).includes(value as RecurringFrequency);
}
