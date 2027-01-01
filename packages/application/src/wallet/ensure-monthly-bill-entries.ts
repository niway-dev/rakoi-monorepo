import { Effect } from "effect";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";
import type { RecurringBillEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";
import { earliestMonthAt, latestMonthAt } from "./month";

function getDueDate(year: number, month: number, dueDayOfMonth: number): Date {
  const lastDay = new Date(year, month, 0).getDate();
  const day = Math.min(dueDayOfMonth, lastDay);
  return new Date(year, month - 1, day);
}

/**
 * Gives every active bill its entry for `month`, never for a month before the
 * bill was created. `createdAt` does not say which month the person was in, so
 * around a month change it can be either of two:
 *
 * - The month they are in, or one nobody told us about: take the earlier one, so
 *   a bill created on the evening of the 31st keeps that month's entry.
 * - A month before `currentMonth`, the one the caller is in: take the later one,
 *   so a bill created in the first hours of a month is not overdue in the last.
 */
export const ensureMonthlyBillEntries = (
  userId: string,
  month: string,
  { currentMonth }: { currentMonth?: string } = {},
): Effect.Effect<RecurringBillEntry[], InternalError, LedgerEntryRepo | RecurringBillRepo> =>
  Effect.gen(function* () {
    const ledgerRepo = yield* LedgerEntryRepo;
    const billRepo = yield* RecurringBillRepo;

    const [yearStr, monStr] = month.split("-");
    const year = Number(yearStr);
    const mon = Number(monStr);

    const activeBills = yield* Effect.tryPromise({
      try: () => billRepo.findActiveBillsByUserId(userId),
      catch: () => new InternalError({ operation: "ensureMonthlyBillEntries:findBills" }),
    });

    if (activeBills.length === 0) return [];

    // One read for the whole month: this runs each time a dashboard is asked for.
    const existing = yield* Effect.tryPromise({
      try: () => billRepo.findEntriesByUserIdAndMonth(userId, month),
      catch: () => new InternalError({ operation: "ensureMonthlyBillEntries:findEntries" }),
    });
    const withEntry = new Set(existing.map((entry) => entry.recurringBillId));

    const created: RecurringBillEntry[] = [];
    const isPast = currentMonth !== undefined && month < currentMonth;
    const creationMonthOf = isPast ? latestMonthAt : earliestMonthAt;

    for (const bill of activeBills) {
      if (withEntry.has(bill.id) || month < creationMonthOf(bill.createdAt)) continue;

      const dueDate = getDueDate(year, mon, bill.dueDayOfMonth);

      // The wallet and the sidebar's count ask for the same month at the same
      // time: one entry per bill and month is allowed, so the later write fails.
      const billEntry = yield* Effect.tryPromise({
        try: async () => {
          try {
            return await billRepo.createEntry({
              recurringBillId: bill.id,
              userId,
              month,
              dueDate,
            });
          } catch (error) {
            const now = await billRepo.findEntriesByUserIdAndMonth(userId, month);
            if (now.some((entry) => entry.recurringBillId === bill.id)) return null;
            throw error;
          }
        },
        catch: () => new InternalError({ operation: "ensureMonthlyBillEntries:createEntry" }),
      });
      if (!billEntry) continue;

      yield* Effect.tryPromise({
        try: () =>
          ledgerRepo.create({
            userId,
            type: bill.type,
            amount: bill.amount,
            currency: bill.currency,
            category: bill.category,
            description: `${bill.name} — ${new Date(year, mon - 1).toLocaleString("en-US", { month: "long", year: "numeric" })}`,
            date: dueDate,
            note: null,
            receiptUrl: null,
            source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
            sourceId: billEntry.id,
            syncStatus: LEDGER_SYNC_STATUS.DETACHED,
            status: LEDGER_ENTRY_STATUS.PENDING,
            confirmedAt: null,
          }),
        catch: () => new InternalError({ operation: "ensureMonthlyBillEntries:createLedger" }),
      });

      created.push(billEntry);
    }

    return created;
  });
