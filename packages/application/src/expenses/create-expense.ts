import { Effect } from "effect";
import { SPLIT_TYPES, validateSplitAmounts, validateExtras } from "@rakoi/domain/constants";
import type { Currency, SplitType } from "@rakoi/domain/constants";
import type { Expense } from "@rakoi/domain/types";
import { GroupRepo, MemberRepo, ExpenseRepo, NotificationRepo } from "../services";
import {
  NotMember,
  GroupNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
  InternalError,
} from "../errors";
import { notifyExpenseAdded } from "./notify-expense-added";

export type CreateExpenseInput = {
  groupId: string;
  description: string;
  amount: number;
  splitType?: SplitType;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
  imageUrl?: string;
  currencyCode?: Currency;
};

export const createExpense = (
  data: CreateExpenseInput,
  userId: string,
): Effect.Effect<
  Expense,
  NotMember | GroupNotFound | InvalidPayers | InvalidSplits | InvalidExtras | InternalError,
  GroupRepo | MemberRepo | ExpenseRepo | NotificationRepo
> =>
  Effect.gen(function* () {
    const groupRepo = yield* GroupRepo;
    const memberRepo = yield* MemberRepo;
    const expenseRepo = yield* ExpenseRepo;

    const { groupId, description, amount, payers, splits, imageUrl, currencyCode } = data;
    const splitType = data.splitType ?? SPLIT_TYPES.EVEN;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "createExpense" }),
    });
    if (!membership) yield* Effect.fail(new NotMember());

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(groupId),
      catch: () => new InternalError({ operation: "createExpense" }),
    });
    if (!group) yield* Effect.fail(new GroupNotFound());

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(groupId),
      catch: () => new InternalError({ operation: "createExpense" }),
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
      // Auto-compute equal splits
      const memberCount = activeMembers.length;
      const baseShare = Math.floor(amount / memberCount);
      const remainder = amount - baseShare * memberCount;
      resolvedSplits = activeMembers.map((member, index) => ({
        memberId: member.memberId,
        amount: baseShare + (index < remainder ? 1 : 0),
      }));
    }

    const expense = yield* Effect.tryPromise({
      try: () =>
        expenseRepo.create({
          groupId,
          description: description.trim(),
          amount,
          currencyCode: currencyCode ?? group!.currencyCode,
          splitType,
          imageUrl: imageUrl ?? null,
          createdById: userId,
          payers,
          splits: resolvedSplits,
        }),
      catch: () => new InternalError({ operation: "createExpense" }),
    });

    yield* notifyExpenseAdded({
      expense,
      groupName: group!.name,
      members: activeMembers,
      splits: resolvedSplits,
      actorId: userId,
    });

    return expense;
  });
