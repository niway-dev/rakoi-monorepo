import { RECURRING_FREQUENCIES } from "../constants/recurring-frequency";

/*
 * When a recurring item is due. A due date is a calendar day, held as midnight
 * UTC. The daily job runs at 09:00 UTC, the same calendar day in Lima.
 */

export type RecurringSchedule = {
  frequency: string;
  /** Day of the month of a monthly or yearly item. Weekly ones ignore it. */
  billingDay: number;
  startDate: Date;
};

const DAY_MS = 86_400_000;

export const utcDay = (date: Date): Date =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

const latest = (a: Date, b: Date) => (a > b ? a : b);

/** The billing day in that month, or its last day. `month` may overflow the year. */
const dayInMonth = (year: number, month: number, billingDay: number) => {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(Math.max(billingDay, 1), lastDay)));
};

const WEEK_STEPS: Record<string, number> = {
  [RECURRING_FREQUENCIES.WEEKLY]: 7,
  [RECURRING_FREQUENCIES.BIWEEKLY]: 14,
};

/**
 * The first due date that is neither before `from` nor before the start date.
 * `null` when the schedule cannot be read.
 */
export function dueDateOnOrAfter(schedule: RecurringSchedule, from: Date): Date | null {
  const { frequency, billingDay } = schedule;
  if (Number.isNaN(schedule.startDate.getTime()) || Number.isNaN(from.getTime())) return null;

  const start = utcDay(schedule.startDate);
  const floor = latest(start, utcDay(from));

  const step = WEEK_STEPS[frequency];
  if (step) {
    const periods = Math.ceil((floor.getTime() - start.getTime()) / (step * DAY_MS));
    return addDays(start, periods * step);
  }

  const year = floor.getUTCFullYear();
  if (frequency === RECURRING_FREQUENCIES.MONTHLY) {
    const month = floor.getUTCMonth();
    const due = dayInMonth(year, month, billingDay);
    return due >= floor ? due : dayInMonth(year, month + 1, billingDay);
  }
  if (frequency === RECURRING_FREQUENCIES.YEARLY) {
    const month = start.getUTCMonth();
    const due = dayInMonth(year, month, billingDay);
    return due >= floor ? due : dayInMonth(year + 1, month, billingDay);
  }
  return null;
}

/** The first due date after that day. */
export const dueDateAfter = (schedule: RecurringSchedule, day: Date): Date | null =>
  dueDateOnOrAfter(schedule, addDays(utcDay(day), 1));

/**
 * The first date a new item charges: the first due date on or after its start
 * date. A start date long past charges only the cycle in progress, not one for
 * every cycle since.
 */
export function firstChargeDate(schedule: RecurringSchedule, today: Date): Date | null {
  // No cycle is longer than 366 days, so the one in progress began since then.
  let due = dueDateOnOrAfter(schedule, addDays(utcDay(today), -366));
  while (due) {
    const next = dueDateAfter(schedule, due);
    if (!next || next > utcDay(today)) break;
    due = next;
  }
  return due;
}
