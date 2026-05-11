import { Effect } from "effect";
import type { LedgerEntry, PendingBillCard } from "@rakoi/domain/types";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

export type WalletDashboard = {
  month: string;
  totalIn: number;
  totalOut: number;
  netBalance: number;
  pendingBills: PendingBillCard[];
  recentEntries: LedgerEntry[];
};

export const getWalletDashboard = (
  userId: string,
  month: string,
): Effect.Effect<WalletDashboard, InternalError, LedgerEntryRepo | RecurringBillRepo> =>
  Effect.gen(function* () {
    const ledgerRepo = yield* LedgerEntryRepo;
    const billRepo = yield* RecurringBillRepo;

    const [summary, recentEntries, pendingBills] = yield* Effect.all([
      Effect.tryPromise({
        try: () => ledgerRepo.getMonthlySummary(userId, month),
        catch: () => new InternalError({ operation: "getWalletDashboard:summary" }),
      }),
      Effect.tryPromise({
        try: () => ledgerRepo.findByUserId(userId, { month, status: "confirmed" }),
        catch: () => new InternalError({ operation: "getWalletDashboard:entries" }),
      }),
      Effect.tryPromise({
        try: () => billRepo.findPendingBillCardsForMonth(userId, month),
        catch: () => new InternalError({ operation: "getWalletDashboard:pendingBills" }),
      }),
    ]);

    return {
      month,
      totalIn: summary.totalIn,
      totalOut: summary.totalOut,
      netBalance: summary.totalIn - summary.totalOut,
      pendingBills,
      recentEntries,
    };
  });
