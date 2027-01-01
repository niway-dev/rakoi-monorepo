import { Effect, Data } from "effect";
import { LEDGER_ENTRY_SOURCE, LEDGER_SYNC_STATUS, type Currency } from "@rakoi/domain/constants";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo } from "../services";
import { InternalError } from "../errors";

export class EntryNotFound extends Data.TaggedError("EntryNotFound")<{}> {}
export class EntryNotSyncable extends Data.TaggedError("EntryNotSyncable")<{}> {}

export type SyncLedgerEntryInput = {
  entryId: string;
  newAmount: number;
  currency: Currency;
};

export const syncLedgerEntry = (
  data: SyncLedgerEntryInput,
  userId: string,
): Effect.Effect<LedgerEntry, EntryNotFound | EntryNotSyncable | InternalError, LedgerEntryRepo> =>
  Effect.gen(function* () {
    const repo = yield* LedgerEntryRepo;

    const entry = yield* Effect.tryPromise({
      try: () => repo.findById(data.entryId),
      catch: () => new InternalError({ operation: "syncLedgerEntry" }),
    });

    if (!entry || entry.userId !== userId) yield* Effect.fail(new EntryNotFound());
    if (entry!.source !== LEDGER_ENTRY_SOURCE.GROUP_EXPENSE)
      yield* Effect.fail(new EntryNotSyncable());

    const updated = yield* Effect.tryPromise({
      try: () =>
        repo.update(data.entryId, {
          amount: data.newAmount,
          currency: data.currency,
          syncStatus: LEDGER_SYNC_STATUS.SYNCED,
        }),
      catch: () => new InternalError({ operation: "syncLedgerEntry:update" }),
    });

    return updated;
  });
