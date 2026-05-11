import { Effect } from "effect";
import {
  LEDGER_CATEGORY,
  LEDGER_ENTRY_SOURCE,
  LEDGER_SYNC_STATUS,
  LEDGER_ENTRY_STATUS,
} from "@rakoi/domain/constants";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LedgerEntryRepo } from "../services";
import { InternalError } from "../errors";

export type CreateLedgerEntryFromExpenseInput = {
  expenseId: string;
  splitAmount: number;
  currency: string;
  description: string;
  date: Date;
};

export const createLedgerEntryFromExpense = (
  data: CreateLedgerEntryFromExpenseInput,
  userId: string,
): Effect.Effect<LedgerEntry | null, InternalError, LedgerEntryRepo> =>
  Effect.gen(function* () {
    if (data.splitAmount === 0) return null;

    const repo = yield* LedgerEntryRepo;

    const entry = yield* Effect.tryPromise({
      try: () =>
        repo.create({
          userId,
          type: "expense",
          amount: data.splitAmount,
          currency: data.currency,
          category: LEDGER_CATEGORY.GROUP_EXPENSE,
          description: data.description,
          date: data.date,
          note: null,
          receiptUrl: null,
          source: LEDGER_ENTRY_SOURCE.GROUP_EXPENSE,
          sourceId: data.expenseId,
          syncStatus: LEDGER_SYNC_STATUS.SYNCED,
          status: LEDGER_ENTRY_STATUS.CONFIRMED,
          confirmedAt: new Date(),
        }),
      catch: () => new InternalError({ operation: "createLedgerEntryFromExpense" }),
    });

    return entry;
  });
