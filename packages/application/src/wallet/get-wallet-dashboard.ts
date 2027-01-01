import { Effect } from "effect";
import type { IncomeCard, LedgerEntry, PaidBillCard, PendingBillCard } from "@rakoi/domain/types";
import { LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { LedgerEntryRepo, RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

export type WalletDashboard = {
  month: string;
  totalIn: number;
  totalOut: number;
  netBalance: number;
  pendingBills: PendingBillCard[];
  paidBills: PaidBillCard[];
  expectedIncome: IncomeCard[];
  totalsByCurrency: { currency: string; totalIn: number; totalOut: number }[];
  recentEntries: LedgerEntry[];
};

export const getWalletDashboard = (
  userId: string,
  month: string,
): Effect.Effect<WalletDashboard, InternalError, LedgerEntryRepo | RecurringBillRepo> =>
  Effect.gen(function* () {
    const ledgerRepo = yield* LedgerEntryRepo;
    const billRepo = yield* RecurringBillRepo;

    const [summary, recentEntries, pendingBills, paidBills, expectedIncome, totalsByCurrency] =
      yield* Effect.all([
        Effect.tryPromise({
          try: () => ledgerRepo.getMonthlySummary(userId, month),
          catch: () => new InternalError({ operation: "getWalletDashboard:summary" }),
        }),
        Effect.tryPromise({
          try: () => ledgerRepo.findByUserId(userId, { month, status: "confirmed" }),
          catch: () => new InternalError({ operation: "getWalletDashboard:entries" }),
        }),
        Effect.tryPromise({
          try: () =>
            billRepo.findPendingBillCardsForMonth(userId, month, {
              type: LEDGER_ENTRY_TYPE.EXPENSE,
            }),
          catch: () => new InternalError({ operation: "getWalletDashboard:pendingBills" }),
        }),
        Effect.tryPromise({
          try: () =>
            billRepo.findPaidBillCardsForMonth(userId, month, {
              type: LEDGER_ENTRY_TYPE.EXPENSE,
            }),
          catch: () => new InternalError({ operation: "getWalletDashboard:paidBills" }),
        }),
        Effect.tryPromise({
          try: () =>
            billRepo.findBillCardsForMonth(userId, month, {
              type: LEDGER_ENTRY_TYPE.INCOME,
            }),
          catch: () => new InternalError({ operation: "getWalletDashboard:expectedIncome" }),
        }),
        Effect.tryPromise({
          try: () => ledgerRepo.getMonthlySummaryByCurrency(userId, month),
          catch: () => new InternalError({ operation: "getWalletDashboard:totalsByCurrency" }),
        }),
      ]);

    return {
      month,
      totalIn: summary.totalIn,
      totalOut: summary.totalOut,
      netBalance: summary.totalIn - summary.totalOut,
      pendingBills,
      paidBills,
      expectedIncome,
      totalsByCurrency,
      recentEntries,
    };
  });
