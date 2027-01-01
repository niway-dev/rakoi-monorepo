import { RECURRING_FREQUENCIES, SPLIT_TYPES } from "@rakoi/domain/constants";
import { firstChargeDate } from "@rakoi/domain/recurring";
import { dayOfMonth } from "./days";
import type { ExpensePayload } from "./expense-model";

/*
 * A group expense that repeats. The server adds it by itself on each due date, or
 * ahead of it when an admin asks from the group, split the way `splitMode` says.
 */

export type RecurringOptions = {
  frequency: "weekly" | "monthly";
  /** "YYYY-MM-DD" */
  startDate: string;
  /** Day of the month of a monthly one; `null` follows the start date. */
  monthDay: number | null;
  /** Everyone in the group. */
  memberIds: string[];
};

export type RecurringPayload = {
  name: string;
  amount: number;
  frequency: string;
  billingDay: number;
  splitMode: "equal" | "custom";
  customSplits?: string;
  payerId: string;
  memberIds?: string[];
  startDate: string;
};

/**
 * The server takes 1 to 28, so that every month has the day. A day chosen while
 * the form pointed at My wallet can be later.
 */
export const monthDayFor = (startDate: string, chosen: number | null) =>
  Math.min(chosen ?? dayOfMonth(startDate), 28);

/** "YYYY-MM-DD" of the first one the server adds. */
export function firstAddedDay(
  { frequency, startDate, monthDay }: Omit<RecurringOptions, "memberIds">,
  asOf: string,
): string {
  const monthly = frequency === RECURRING_FREQUENCIES.MONTHLY;
  const schedule = {
    frequency,
    billingDay: monthDayFor(startDate, monthly ? monthDay : null),
    startDate: new Date(startDate),
  };
  // A date and a frequency the form offers always have a first due date.
  return firstChargeDate(schedule, new Date(asOf))!.toISOString().slice(0, 10);
}

export function buildRecurring(
  expense: ExpensePayload,
  { frequency, startDate, monthDay, memberIds }: RecurringOptions,
): RecurringPayload {
  const equal = expense.splitType === SPLIT_TYPES.EVEN;
  const taking = expense.splits.map((split) => split.memberId);
  // Without a list the server takes everyone, including people who join later.
  const listed = !equal || taking.length < memberIds.length;
  const monthly = frequency === RECURRING_FREQUENCIES.MONTHLY;

  return {
    name: expense.description,
    amount: expense.amount,
    frequency,
    billingDay: monthDayFor(startDate, monthly ? monthDay : null),
    splitMode: equal ? "equal" : "custom",
    ...(!equal && {
      customSplits: JSON.stringify(
        Object.fromEntries(expense.splits.map((split) => [split.memberId, split.amount])),
      ),
    }),
    // A recurring item has one payer; the form does not offer more.
    payerId: expense.payers[0]!.memberId,
    ...(listed && { memberIds: taking }),
    startDate,
  };
}
