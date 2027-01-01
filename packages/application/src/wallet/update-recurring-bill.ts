import { Effect, Data } from "effect";
import type { RecurringBill } from "@rakoi/domain/types";
import { RecurringBillRepo } from "../services";
import { InternalError } from "../errors";

export class BillNotFound extends Data.TaggedError("BillNotFound")<{}> {}

export type UpdateRecurringBillInput = {
  billId: string;
  name?: string;
  amount?: number;
  currency?: string;
  category?: string;
  dueDayOfMonth?: number;
  active?: boolean;
};

export const updateRecurringBill = (
  data: UpdateRecurringBillInput,
  userId: string,
): Effect.Effect<RecurringBill, BillNotFound | InternalError, RecurringBillRepo> =>
  Effect.gen(function* () {
    const repo = yield* RecurringBillRepo;

    const existing = yield* Effect.tryPromise({
      try: () => repo.findBillById(data.billId),
      catch: () => new InternalError({ operation: "updateRecurringBill" }),
    });

    if (!existing || existing.userId !== userId) yield* Effect.fail(new BillNotFound());

    const updates: Partial<{
      name: string;
      amount: number;
      currency: string;
      category: string;
      dueDayOfMonth: number;
      active: boolean;
    }> = {};
    if (data.name !== undefined) updates.name = data.name;
    if (data.amount !== undefined) updates.amount = data.amount;
    if (data.currency !== undefined) updates.currency = data.currency;
    if (data.category !== undefined) updates.category = data.category;
    if (data.dueDayOfMonth !== undefined) updates.dueDayOfMonth = data.dueDayOfMonth;
    if (data.active !== undefined) updates.active = data.active;

    const updated = yield* Effect.tryPromise({
      try: () => repo.updateBill(data.billId, updates),
      catch: () => new InternalError({ operation: "updateRecurringBill:update" }),
    });

    return updated;
  });
