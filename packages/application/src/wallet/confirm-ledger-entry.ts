import { Effect, Data } from "effect";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_ENTRY_STATUS,
  LEDGER_ENTRY_TYPE,
} from "@rakoi/domain/constants";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

export class EntryNotFound extends Data.TaggedError("EntryNotFound")<{}> {}
export class EntryAlreadyConfirmed extends Data.TaggedError("EntryAlreadyConfirmed")<{}> {}

export type ConfirmLedgerEntryInput = {
  entryId: string;
  amount?: number;
  note?: string;
  receiptUrl?: string;
};

export const confirmLedgerEntry = (
  data: ConfirmLedgerEntryInput,
  userId: string,
): Effect.Effect<
  LedgerEntry,
  EntryNotFound | EntryAlreadyConfirmed | InternalError,
  LedgerEntryRepo | RecurringBillRepo
> =>
  Effect.gen(function* () {
    const ledgerRepo = yield* LedgerEntryRepo;
    const billRepo = yield* RecurringBillRepo;

    const entry = yield* Effect.tryPromise({
      try: () => ledgerRepo.findById(data.entryId),
      catch: () => new InternalError({ operation: "confirmLedgerEntry" }),
    });

    if (!entry || entry.userId !== userId) yield* Effect.fail(new EntryNotFound());
    if (entry!.status === LEDGER_ENTRY_STATUS.CONFIRMED)
      yield* Effect.fail(new EntryAlreadyConfirmed());

    let amount = data.amount;
    if (
      amount === undefined &&
      entry!.source === LEDGER_ENTRY_SOURCE.RECURRING_BILL &&
      entry!.sourceId &&
      entry!.type === LEDGER_ENTRY_TYPE.INCOME
    ) {
      const billEntry = yield* Effect.tryPromise({
        try: () => billRepo.findEntryById(entry!.sourceId!),
        catch: () => new InternalError({ operation: "confirmLedgerEntry:findBillEntry" }),
      });
      if (!billEntry) {
        return yield* Effect.fail(
          new InternalError({ operation: "confirmLedgerEntry:findBillEntry" }),
        );
      }
      const bill = yield* Effect.tryPromise({
        try: () => billRepo.findBillById(billEntry.recurringBillId),
        catch: () => new InternalError({ operation: "confirmLedgerEntry:findBill" }),
      });
      if (!bill) {
        return yield* Effect.fail(new InternalError({ operation: "confirmLedgerEntry:findBill" }));
      }
      amount = billEntry.amountOverride ?? bill.amount;
    }

    const now = new Date();
    const updated = yield* Effect.tryPromise({
      try: () =>
        ledgerRepo.update(data.entryId, {
          status: LEDGER_ENTRY_STATUS.CONFIRMED,
          confirmedAt: now,
          ...(amount !== undefined && { amount }),
          ...(data.note !== undefined && { note: data.note }),
          ...(data.receiptUrl !== undefined && { receiptUrl: data.receiptUrl }),
        }),
      catch: () => new InternalError({ operation: "confirmLedgerEntry" }),
    });

    // If from a recurring bill entry, mark it paid too
    if (entry!.source === LEDGER_ENTRY_SOURCE.RECURRING_BILL && entry!.sourceId) {
      yield* Effect.tryPromise({
        try: () =>
          billRepo.markEntryPaid(entry!.sourceId!, {
            paidAt: now,
            ledgerEntryId: data.entryId,
          }),
        catch: () => new InternalError({ operation: "confirmLedgerEntry:markBillPaid" }),
      });
    }

    return updated;
  });
