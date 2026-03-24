import type {
  IGroupRepository,
  IGroupMemberRepository,
  IExpenseRepository,
} from "@rakoi/domain/repositories";
import type { Expense, Result } from "@rakoi/domain/types";
import { SPLIT_TYPES, validateSplitAmounts, validateExtras } from "@rakoi/domain/constants";
import type { SplitType } from "@rakoi/domain/constants";

export type CreateExpenseInput = {
  groupId: string;
  description: string;
  amount: number;
  splitType?: SplitType;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
  imageUrl?: string;
};

export type CreateExpenseError =
  | { code: "NOT_MEMBER"; message: string }
  | { code: "GROUP_NOT_FOUND"; message: string }
  | { code: "NO_ACTIVE_MEMBERS"; message: string }
  | { code: "INVALID_PAYERS"; message: string }
  | { code: "INVALID_SPLITS"; message: string }
  | { code: "INVALID_EXTRAS"; message: string }
  | { code: "INTERNAL_ERROR"; message: string };

export async function createExpense(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
    expenseRepo: IExpenseRepository;
  },
  data: CreateExpenseInput,
  userId: string,
): Promise<Result<Expense, CreateExpenseError>> {
  const { groupId, description, amount, payers, splits, imageUrl } = data;
  const splitType = data.splitType ?? SPLIT_TYPES.EVEN;

  try {
    const membership = await repos.memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
    }

    const group = await repos.groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } };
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

    // Compute equal splits if none provided (backward compat for 'even' type)
    let resolvedSplits: { memberId: string; amount: number; extraAmount?: number }[];
    if (splits) {
      if (splits.some((s) => !activeMemberIds.has(s.memberId))) {
        return {
          data: null,
          error: { code: "INVALID_SPLITS", message: "Split includes non-active members" },
        };
      }

      // Validate split amounts sum to total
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

      // Validate extras for 'extras' mode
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
      // Auto-compute equal splits (backward compat)
      const memberCount = activeMembers.length;
      const baseShare = Math.floor(amount / memberCount);
      const remainder = amount - baseShare * memberCount;
      resolvedSplits = activeMembers.map((member, index) => ({
        memberId: member.memberId,
        amount: baseShare + (index < remainder ? 1 : 0),
      }));
    }

    const expense = await repos.expenseRepo.create({
      groupId,
      description: description.trim(),
      amount,
      currencyCode: group.currencyCode,
      splitType,
      imageUrl: imageUrl ?? null,
      createdById: userId,
      payers,
      splits: resolvedSplits,
    });

    return { data: expense, error: null };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:createExpense",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to create expense" },
    };
  }
}
