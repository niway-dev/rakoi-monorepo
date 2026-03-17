import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import {
  NOTIFICATION_TYPES,
  SPLIT_TYPES,
  isValidSplitType,
  splitEvenly,
  validateSplitAmounts,
  validateExtras,
} from "@rakoi/domain/constants";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type UpdateExpenseInput = {
  expenseId: string;
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  splitType?: string;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
};

export const updateExpense = createServerFn({ method: "POST" })
  .inputValidator((input: UpdateExpenseInput) => {
    if (!input.expenseId) throw new Error("Expense ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.description || input.description.trim().length === 0)
      throw new Error("Description is required");
    if (input.description.length > 500)
      throw new Error("Description must be 500 characters or less");
    if (!input.amount || input.amount <= 0) throw new Error("Amount must be greater than 0");
    if (!input.payers || input.payers.length === 0)
      throw new Error("At least one payer is required");

    if (input.splitType && !isValidSplitType(input.splitType)) {
      throw new Error("Invalid split type");
    }

    const payerTotal = input.payers.reduce((sum, p) => sum + p.amount, 0);
    if (payerTotal !== input.amount)
      throw new Error("Payer amounts must equal the total expense amount");

    if (input.splits) {
      if (input.splits.length === 0) throw new Error("At least one split member is required");
      const splitTotal = input.splits.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(splitTotal - input.amount) > 1)
        throw new Error("Split amounts must equal the total expense amount");

      if (input.splitType === SPLIT_TYPES.EXTRAS) {
        const totalExtras = input.splits.reduce((sum, s) => sum + (s.extraAmount ?? 0), 0);
        if (totalExtras >= input.amount) throw new Error("Extras exceed total amount");
      }
    }

    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const memberRepo = new GroupMemberRepository(db);
    const expenseRepo = new ExpenseRepository(db);

    const { expenseId, groupId, description, amount, payers, splits } = ctx.data;
    const splitType = ctx.data.splitType ?? SPLIT_TYPES.EVEN;

    const membership = await memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { message: "Not a member of this group" } };
    }

    const existingExpense = await expenseRepo.findByIdAndGroup(expenseId, groupId);
    if (!existingExpense) {
      return { data: null, error: { message: "Expense not found" } };
    }

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    if (activeMembers.length === 0) {
      return { data: null, error: { message: "No active members in group" } };
    }

    const activeMemberIds = new Set(activeMembers.map((m) => m.memberId));

    // Validate payer memberIds reference active members
    const invalidPayers = payers.filter((p) => !activeMemberIds.has(p.memberId));
    if (invalidPayers.length > 0) {
      return { data: null, error: { message: "Payer includes non-active members" } };
    }

    // Validate custom splits reference active members
    if (splits) {
      const invalidMembers = splits.filter((s) => !activeMemberIds.has(s.memberId));
      if (invalidMembers.length > 0) {
        return { data: null, error: { message: "Split includes non-active members" } };
      }

      const validation = validateSplitAmounts(
        amount,
        splits.map((s) => s.amount),
      );
      if (!validation.valid) {
        return { data: null, error: { message: "Split amounts don't match total" } };
      }

      if (splitType === SPLIT_TYPES.EXTRAS) {
        const totalExtras = splits.reduce((s, sp) => s + (sp.extraAmount ?? 0), 0);
        const extrasValidation = validateExtras(amount, totalExtras);
        if (!extrasValidation.valid) {
          return { data: null, error: { message: "Extras exceed total amount" } };
        }
      }
    }

    // Compute equal splits if none provided
    const resolvedSplits = splits
      ? splits
      : splitEvenly(
          amount,
          activeMembers.map((m) => m.memberId),
        );

    const updatedExpense = await expenseRepo.update({
      expenseId,
      description: description.trim(),
      amount,
      splitType,
      payers,
      splits: resolvedSplits,
    });

    // Notify registered members (except the editor)
    const groupRepo = new GroupRepository(db);
    const notificationRepo = new NotificationRepository(db);
    const group = await groupRepo.findById(groupId);
    const displayAmount = (amount / 100).toFixed(2);

    const notifications = activeMembers
      .filter((m) => m.userId && m.userId !== session.user.id && !m.isOffline)
      .map((m) => ({
        userId: m.userId!,
        type: NOTIFICATION_TYPES.EXPENSE_UPDATED,
        title: `Expense updated: ${description.trim()} S/${displayAmount}`,
        body: `${session.user.name} edited an expense in ${group?.name ?? "a group"}`,
        data: JSON.stringify({
          group_id: groupId,
          expense_id: expenseId,
          amount,
          description: description.trim(),
        }),
      }));

    if (notifications.length > 0) {
      await notificationRepo.createMany(notifications);
    }

    return { data: updatedExpense, error: null };
  });
