import { Effect, Data } from "effect";
import { LEDGER_ENTRY_STATUS } from "@rakoi/domain/constants";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo } from "../services";
import { InternalError } from "../errors";
import { EntryNotFound } from "./confirm-ledger-entry";

export class EntryNotSkipped extends Data.TaggedError("EntryNotSkipped")<{}> {}

export const unskipBillEntry = (
  entryId: string,
  userId: string,
): Effect.Effect<LedgerEntry, EntryNotFound | EntryNotSkipped | InternalError, LedgerEntryRepo> =>
  Effect.gen(function* () {
    const repo = yield* LedgerEntryRepo;

    const entry = yield* Effect.tryPromise({
      try: () => repo.findById(entryId),
      catch: () => new InternalError({ operation: "unskipBillEntry:findById" }),
    });

    if (!entry || entry.userId !== userId) {
      return yield* Effect.fail(new EntryNotFound());
    }

    if (entry.status !== LEDGER_ENTRY_STATUS.SKIPPED) {
      return yield* Effect.fail(new EntryNotSkipped());
    }

    const updated = yield* Effect.tryPromise({
      try: () => repo.update(entryId, { status: LEDGER_ENTRY_STATUS.PENDING }),
      catch: () => new InternalError({ operation: "unskipBillEntry:update" }),
    });

    return updated;
  });
