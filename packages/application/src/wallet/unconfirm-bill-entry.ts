import { Effect, Data } from "effect";
import { LEDGER_ENTRY_SOURCE } from "@rakoi/domain/constants";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

export class BillEntryNotFound extends Data.TaggedError("BillEntryNotFound")<{}> {}

export const unconfirmBillEntry = (data: {
  entryId: string;
  userId: string;
}): Effect.Effect<void, BillEntryNotFound | InternalError, LedgerEntryRepo | RecurringBillRepo> =>
  Effect.gen(function* () {
    const ledgerRepo = yield* LedgerEntryRepo;
    const billRepo = yield* RecurringBillRepo;

    const entry = yield* Effect.tryPromise({
      try: () => ledgerRepo.findById(data.entryId),
      catch: () => new InternalError({ operation: "unconfirmBillEntry:findEntry" }),
    });

    if (
      !entry ||
      entry.userId !== data.userId ||
      entry.source !== LEDGER_ENTRY_SOURCE.RECURRING_BILL ||
      !entry.sourceId
    ) {
      yield* Effect.fail(new BillEntryNotFound());
    }

    yield* Effect.tryPromise({
      try: () => billRepo.unconfirmBillEntry(entry!.sourceId!, data.userId),
      catch: () => new InternalError({ operation: "unconfirmBillEntry:unconfirm" }),
    });

    yield* Effect.tryPromise({
      try: () => ledgerRepo.resetLedgerEntryToPending(data.entryId, data.userId),
      catch: () => new InternalError({ operation: "unconfirmBillEntry:resetLedger" }),
    });
  });
