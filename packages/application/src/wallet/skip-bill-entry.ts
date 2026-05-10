import { Effect } from "effect";
import { LEDGER_ENTRY_STATUS } from "@rakoi/domain/constants";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo } from "../services";
import { InternalError } from "../errors";
import { EntryNotFound, EntryAlreadyConfirmed } from "./confirm-ledger-entry";

export const skipBillEntry = (
  entryId: string,
  userId: string,
): Effect.Effect<
  LedgerEntry,
  EntryNotFound | EntryAlreadyConfirmed | InternalError,
  LedgerEntryRepo
> =>
  Effect.gen(function* () {
    const repo = yield* LedgerEntryRepo;

    const entry = yield* Effect.tryPromise({
      try: () => repo.findById(entryId),
      catch: () => new InternalError({ operation: "skipBillEntry:findById" }),
    });

    if (!entry || entry.userId !== userId) {
      return yield* Effect.fail(new EntryNotFound());
    }

    if (entry.status !== LEDGER_ENTRY_STATUS.PENDING) {
      return yield* Effect.fail(new EntryAlreadyConfirmed());
    }

    const updated = yield* Effect.tryPromise({
      try: () => repo.update(entryId, { status: LEDGER_ENTRY_STATUS.SKIPPED }),
      catch: () => new InternalError({ operation: "skipBillEntry:update" }),
    });

    return updated;
  });
