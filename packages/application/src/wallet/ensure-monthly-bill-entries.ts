import { Effect } from "effect";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";
import type { RecurringBillEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

function getDueDate(year: number, month: number, dueDayOfMonth: number): Date {
  const lastDay = new Date(year, month, 0).getDate();
  const day = Math.min(dueDayOfMonth, lastDay);
  return new Date(year, month - 1, day);
}

export const ensureMonthlyBillEntries = (
  userId: string,
  month: string,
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

    for (const bill of activeBills) {
      if (withEntry.has(bill.id)) continue;

      const dueDate = getDueDate(year, mon, bill.dueDayOfMonth);

      const billEntry = yield* Effect.tryPromise({
        try: () =>
          billRepo.createEntry({
            recurringBillId: bill.id,
            userId,
            month,
            dueDate,
          }),
        catch: () => new InternalError({ operation: "ensureMonthlyBillEntries:createEntry" }),
      });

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
