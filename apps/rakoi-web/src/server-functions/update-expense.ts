import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES, SPLIT_TYPES, isValidSplitType } from "@rakoi/domain/constants";
import { updateExpense as updateExpenseUseCase } from "@rakoi/application/expenses";
import type { SplitType } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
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
  .handler(
    withErrorHandling("updateExpense", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const memberRepo = new GroupMemberRepository(db);
      const expenseRepo = new ExpenseRepository(db);

      const { expenseId, groupId, description, amount, payers, splits } = ctx.data;
      const splitType = (ctx.data.splitType ?? SPLIT_TYPES.EVEN) as SplitType;

      const result = await updateExpenseUseCase(
        { memberRepo, expenseRepo },
        { expenseId, groupId, description, amount, splitType, payers, splits },
        userId,
      );

      if (result.error) {
        const errorMap: Record<string, () => never> = {
          NOT_MEMBER: () => {
            throw Errors.forbidden("Not a member of this group");
          },
          EXPENSE_NOT_FOUND: () => {
            throw Errors.notFound("Expense");
          },
          INVALID_PAYERS: () => {
            throw Errors.validation("Invalid payer configuration");
          },
          INVALID_SPLITS: () => {
            throw Errors.validation("Invalid split configuration");
          },
          INVALID_EXTRAS: () => {
            throw Errors.validation("Invalid extras configuration");
          },
        };

        const throwError = errorMap[result.error.code];
        if (throwError) throwError();
        throw Errors.validation(result.error.message);
      }

      // Notify registered members (except the editor)
      const groupRepo = new GroupRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const group = await groupRepo.findById(groupId);
      const displayAmount = (amount / 100).toFixed(2);
      const activeMembers = await memberRepo.getActiveMembers(groupId);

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

      return result.data;
    }),
  );
