import { Effect } from "effect";
import {
  SPLIT_TYPES,
  splitEvenly,
  validateSplitAmounts,
  validateExtras,
} from "@rakoi/domain/constants";
import type { Currency, SplitType } from "@rakoi/domain/constants";
import type { Expense } from "@rakoi/domain/types";
import { MemberRepo, ExpenseRepo } from "../services";
import {
  NotMember,
  ExpenseNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
  CurrencyLockedBySettlements,
  CurrencyChangedConcurrently,
  InternalError,
} from "../errors";

export type UpdateExpenseInput = {
  expenseId: string;
  groupId: string;
  description: string;
  amount: number;
  splitType?: SplitType;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
  currencyCode?: Currency;
};

export const updateExpense = (
  data: UpdateExpenseInput,
  userId: string,
): Effect.Effect<
  Expense,
  | NotMember
  | ExpenseNotFound
  | InvalidPayers
  | InvalidSplits
  | InvalidExtras
  | CurrencyLockedBySettlements
  | CurrencyChangedConcurrently
  | InternalError,
  MemberRepo | ExpenseRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const expenseRepo = yield* ExpenseRepo;

    const { expenseId, groupId, description, amount, payers, splits } = data;
    const splitType = data.splitType ?? SPLIT_TYPES.EVEN;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "updateExpense" }),
    });
    if (!membership) yield* Effect.fail(new NotMember());

    const existingExpense = yield* Effect.tryPromise({
      try: () => expenseRepo.findByIdAndGroup(expenseId, groupId),
      catch: () => new InternalError({ operation: "updateExpense" }),
    });
    if (!existingExpense) yield* Effect.fail(new ExpenseNotFound());
    const currentExpense = existingExpense!;

    const currencyChanged =
      data.currencyCode !== undefined && data.currencyCode !== currentExpense.currencyCode;
    const currencyCode = data.currencyCode ?? currentExpense.currencyCode;

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(groupId),
      catch: () => new InternalError({ operation: "updateExpense" }),
    });

    const activeMemberIds = new Set(activeMembers.map((m) => m.memberId));

    if (payers.some((p) => !activeMemberIds.has(p.memberId))) {
      yield* Effect.fail(new InvalidPayers({ reason: "Payers include non-active members" }));
    }

    let resolvedSplits: { memberId: string; amount: number; extraAmount?: number }[];

    if (splits) {
      if (splits.some((s) => !activeMemberIds.has(s.memberId))) {
        yield* Effect.fail(new InvalidSplits({ reason: "Split includes non-active members" }));
      }

      const validation = validateSplitAmounts(
        amount,
        splits.map((s) => s.amount),
      );
      if (!validation.valid) {
        yield* Effect.fail(
          new InvalidSplits({
            reason: `Split sum doesn't match total (off by ${validation.difference})`,
          }),
        );
      }

      if (splitType === SPLIT_TYPES.EXTRAS) {
        const totalExtras = splits.reduce((s, sp) => s + (sp.extraAmount ?? 0), 0);
        const extrasValidation = validateExtras(amount, totalExtras);
        if (!extrasValidation.valid) {
          yield* Effect.fail(new InvalidExtras());
        }
      }

      resolvedSplits = splits;
    } else {
      resolvedSplits = splitEvenly(
        amount,
        activeMembers.map((m) => m.memberId),
      );
    }

    const updateResult = yield* Effect.tryPromise({
      try: () =>
        expenseRepo.update({
          expenseId,
          description: description.trim(),
          amount,
          currencyCode,
          splitType,
          payers,
          splits: resolvedSplits,
          expectedCurrencyCode: currentExpense.currencyCode,
          ...(currencyChanged
            ? {
                currencyChangeGuard: {
                  groupId,
                  createdAfter: currentExpense.createdAt,
                },
              }
            : {}),
        }),
      catch: () => new InternalError({ operation: "updateExpense" }),
    });

    if (updateResult.status === "notFound") {
      return yield* Effect.fail(new ExpenseNotFound());
    }
    if (updateResult.status === "currencyLocked") {
      return yield* Effect.fail(new CurrencyLockedBySettlements());
    }
    if (updateResult.status === "currencyConflict") {
      return yield* Effect.fail(new CurrencyChangedConcurrently());
    }

    return updateResult.expense;
  });
