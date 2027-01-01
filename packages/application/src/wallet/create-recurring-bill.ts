import { Effect } from "effect";
import type { RecurringBill } from "@rakoi/domain/types";
import type { LedgerEntryType } from "@rakoi/domain/constants";
import { RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

export type CreateRecurringBillInput = {
  name: string;
  amount: number;
  currency: string;
  category: string;
  type?: LedgerEntryType;
  dueDayOfMonth: number;
  active?: boolean;
};

export const createRecurringBill = (
  data: CreateRecurringBillInput,
  userId: string,
): Effect.Effect<RecurringBill, InternalError, RecurringBillRepo> =>
  Effect.gen(function* () {
    const repo = yield* RecurringBillRepo;

    const bill = yield* Effect.tryPromise({
      try: () =>
        repo.createBill({
          userId,
          name: data.name.trim(),
          amount: data.amount,
          currency: data.currency,
          category: data.category,
          ...(data.type !== undefined && { type: data.type }),
          dueDayOfMonth: Math.min(Math.max(data.dueDayOfMonth, 1), 31),
          ...(data.active !== undefined && { active: data.active }),
        }),
      catch: () => new InternalError({ operation: "createRecurringBill" }),
    });

    return bill;
  });
