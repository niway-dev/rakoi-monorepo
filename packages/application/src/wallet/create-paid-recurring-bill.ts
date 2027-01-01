import { Effect } from "effect";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_ENTRY_STATUS,
  LEDGER_SYNC_STATUS,
} from "@rakoi/domain/constants";
import type { RecurringBill } from "@rakoi/domain/types";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";
import { createRecurringBill, type CreateRecurringBillInput } from "./create-recurring-bill";

export type CreatePaidRecurringBillInput = CreateRecurringBillInput & {
  paidOn: Date;
};

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function monthKeyUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dueDateUtc(month: string, dueDayOfMonth: number): Date {
  const [yearStr, monStr] = month.split("-");
  const year = Number(yearStr);
  const mon = Number(monStr);
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const day = Math.min(Math.max(dueDayOfMonth, 1), lastDay);
  return new Date(Date.UTC(year, mon - 1, day));
}

function monthLabelUtc(month: string): string {
  const [yearStr, monStr] = month.split("-");
  return new Date(Date.UTC(Number(yearStr), Number(monStr) - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Creates a bill, its month entry and a confirmed ledger entry.
 * The caller must provide a transactional repo layer so all four writes commit or roll back together.
 */
export const createPaidRecurringBill = (
  data: CreatePaidRecurringBillInput,
  userId: string,
): Effect.Effect<RecurringBill, InternalError, LedgerEntryRepo | RecurringBillRepo> =>
  Effect.gen(function* () {
    const ledgerRepo = yield* LedgerEntryRepo;
    const billRepo = yield* RecurringBillRepo;

    const bill = yield* createRecurringBill(data, userId);
    const paidOn = startOfUtcDay(data.paidOn);
    const month = monthKeyUtc(paidOn);
    const dueDate = dueDateUtc(month, bill.dueDayOfMonth);

    const billEntry = yield* Effect.tryPromise({
      try: () =>
        billRepo.createEntry({
          recurringBillId: bill.id,
          userId,
          month,
          dueDate,
        }),
      catch: () => new InternalError({ operation: "createPaidRecurringBill:createEntry" }),
    });

    const ledgerEntry = yield* Effect.tryPromise({
      try: () =>
        ledgerRepo.create({
          userId,
          type: bill.type,
          amount: bill.amount,
          currency: bill.currency,
          category: bill.category,
          description: `${bill.name} — ${monthLabelUtc(month)}`,
          date: paidOn,
          note: null,
          receiptUrl: null,
          source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
          sourceId: billEntry.id,
          syncStatus: LEDGER_SYNC_STATUS.DETACHED,
          status: LEDGER_ENTRY_STATUS.PENDING,
          confirmedAt: null,
        }),
      catch: () => new InternalError({ operation: "createPaidRecurringBill:createLedger" }),
    });

    yield* Effect.tryPromise({
      try: () =>
        ledgerRepo.update(ledgerEntry.id, {
          status: LEDGER_ENTRY_STATUS.CONFIRMED,
          confirmedAt: new Date(),
        }),
      catch: () => new InternalError({ operation: "createPaidRecurringBill:confirmLedger" }),
    });

    yield* Effect.tryPromise({
      try: () =>
        billRepo.markEntryPaid(billEntry.id, {
          paidAt: paidOn,
          ledgerEntryId: ledgerEntry.id,
        }),
      catch: () => new InternalError({ operation: "createPaidRecurringBill:markPaid" }),
    });

    return bill;
  });
