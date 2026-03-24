import type { IGroupMemberRepository, IExpenseRepository } from "@rakoi/domain/repositories";
import type { Expense, Result } from "@rakoi/domain/types";
import {
  SPLIT_TYPES,
  splitEvenly,
  validateSplitAmounts,
  validateExtras,
} from "@rakoi/domain/constants";
import type { SplitType } from "@rakoi/domain/constants";

export type UpdateExpenseInput = {
  expenseId: string;
  groupId: string;
  description: string;
  amount: number;
  splitType?: SplitType;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
};

export type UpdateExpenseError =
  | { code: "NOT_MEMBER"; message: string }
  | { code: "EXPENSE_NOT_FOUND"; message: string }
  | { code: "NO_ACTIVE_MEMBERS"; message: string }
  | { code: "INVALID_PAYERS"; message: string }
  | { code: "INVALID_SPLITS"; message: string }
  | { code: "INVALID_EXTRAS"; message: string }
  | { code: "INTERNAL_ERROR"; message: string };

export async function updateExpense(
  repos: {
    memberRepo: IGroupMemberRepository;
    expenseRepo: IExpenseRepository;
  },
  data: UpdateExpenseInput,
  userId: string,
): Promise<Result<Expense, UpdateExpenseError>> {
  const { expenseId, groupId, description, amount, payers, splits } = data;
  const splitType = data.splitType ?? SPLIT_TYPES.EVEN;

  try {
    const membership = await repos.memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
    }

    const existingExpense = await repos.expenseRepo.findByIdAndGroup(expenseId, groupId);
    if (!existingExpense) {
      return { data: null, error: { code: "EXPENSE_NOT_FOUND", message: "Expense not found" } };
    }

    const activeMembers = await repos.memberRepo.getActiveMembers(groupId);
    if (activeMembers.length === 0) {
      return {
        data: null,
        error: { code: "NO_ACTIVE_MEMBERS", message: "No active members in group" },
      };
    }

    const activeMemberIds = new Set(activeMembers.map((m) => m.memberId));

    if (payers.some((p) => !activeMemberIds.has(p.memberId))) {
      return {
        data: null,
        error: { code: "INVALID_PAYERS", message: "Payers include non-active members" },
      };
    }

    let resolvedSplits: { memberId: string; amount: number; extraAmount?: number }[];
    if (splits) {
      if (splits.some((s) => !activeMemberIds.has(s.memberId))) {
        return {
          data: null,
          error: { code: "INVALID_SPLITS", message: "Split includes non-active members" },
        };
      }

      const validation = validateSplitAmounts(
        amount,
        splits.map((s) => s.amount),
      );
      if (!validation.valid) {
        return {
          data: null,
          error: {
            code: "INVALID_SPLITS",
            message: `Split sum doesn't match total (off by ${validation.difference})`,
          },
        };
      }

      if (splitType === SPLIT_TYPES.EXTRAS) {
        const totalExtras = splits.reduce((s, sp) => s + (sp.extraAmount ?? 0), 0);
        const extrasValidation = validateExtras(amount, totalExtras);
        if (!extrasValidation.valid) {
          return {
            data: null,
            error: { code: "INVALID_EXTRAS", message: "Extras exceed total amount" },
          };
        }
      }

      resolvedSplits = splits;
    } else {
      resolvedSplits = splitEvenly(
        amount,
        activeMembers.map((m) => m.memberId),
      );
    }

    const updatedExpense = await repos.expenseRepo.update({
      expenseId,
      description: description.trim(),
      amount,
      splitType,
      payers,
      splits: resolvedSplits,
    });

    return { data: updatedExpense, error: null };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:updateExpense",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to update expense" },
    };
  }
}
