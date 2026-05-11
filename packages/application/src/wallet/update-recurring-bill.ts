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

    const { billId, ...updates } = data;
    const updated = yield* Effect.tryPromise({
      try: () => repo.updateBill(billId, updates),
      catch: () => new InternalError({ operation: "updateRecurringBill:update" }),
    });

    return updated;
  });
