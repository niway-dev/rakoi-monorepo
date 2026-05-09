import { Effect } from "effect";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";
import type { LedgerCategory } from "@rakoi/domain/constants";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo } from "../services";
import { InternalError } from "../errors";

export type CreateLedgerEntryInput = {
  type: "income" | "expense";
  amount: number;
  currency: string;
  category: LedgerCategory;
  description: string;
  date: Date;
  note?: string;
  receiptUrl?: string;
};

export const createLedgerEntry = (
  data: CreateLedgerEntryInput,
  userId: string,
): Effect.Effect<LedgerEntry, InternalError, LedgerEntryRepo> =>
  Effect.gen(function* () {
    const repo = yield* LedgerEntryRepo;

    const entry = yield* Effect.tryPromise({
      try: () =>
        repo.create({
          userId,
          type: data.type,
          amount: data.amount,
          currency: data.currency,
          category: data.category,
          description: data.description.trim(),
          date: data.date,
          note: data.note ?? null,
          receiptUrl: data.receiptUrl ?? null,
          source: LEDGER_ENTRY_SOURCE.MANUAL,
          sourceId: null,
          syncStatus: LEDGER_SYNC_STATUS.DETACHED,
          status: LEDGER_ENTRY_STATUS.CONFIRMED,
          confirmedAt: new Date(),
        }),
      catch: () => new InternalError({ operation: "createLedgerEntry" }),
    });

    return entry;
  });
