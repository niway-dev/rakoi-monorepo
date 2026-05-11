import { Effect, Data } from "effect";
import type { RecurringBillEntry } from "@rakoi/domain/types";
import { RecurringBillRepo } from "../services";
import { InternalError } from "../errors";
import { BillEntryNotFound } from "./unconfirm-bill-entry";

export class InvalidAmount extends Data.TaggedError("InvalidAmount")<{}> {}

export type UpdateBillEntryOverrideInput = {
  billEntryId: string;
  userId: string;
  amountOverride: number | null;
  note: string | null;
};

export const updateBillEntryOverride = (
  data: UpdateBillEntryOverrideInput,
): Effect.Effect<
  RecurringBillEntry,
  BillEntryNotFound | InvalidAmount | InternalError,
  RecurringBillRepo
> =>
  Effect.gen(function* () {
    const billRepo = yield* RecurringBillRepo;

    if (data.amountOverride !== null && data.amountOverride <= 0)
      yield* Effect.fail(new InvalidAmount());

    const entry = yield* Effect.tryPromise({
      try: () =>
        billRepo.updateBillEntryOverride(
          data.billEntryId,
          data.userId,
          data.amountOverride,
          data.note,
        ),
      catch: (e) => {
        if (e instanceof Error && e.message.includes("not found")) return new BillEntryNotFound();
        return new InternalError({ operation: "updateBillEntryOverride" });
      },
    });

    return entry;
  });
