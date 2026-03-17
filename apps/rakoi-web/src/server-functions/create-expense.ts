import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { createExpense as createExpenseUseCase } from "@rakoi/application/expenses";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type CreateExpenseInput = {
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number }[];
  imageUrl?: string;
};

export const createExpense = createServerFn({ method: "POST" })
  .inputValidator((input: CreateExpenseInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.description || input.description.trim().length === 0)
      throw new Error("Description is required");
    if (input.description.length > 500)
      throw new Error("Description must be 500 characters or less");
    if (!input.amount || input.amount <= 0) throw new Error("Amount must be greater than 0");
    if (!input.payers || input.payers.length === 0)
      throw new Error("At least one payer is required");

    const payerTotal = input.payers.reduce((sum, p) => sum + p.amount, 0);
    if (payerTotal !== input.amount)
      throw new Error("Payer amounts must equal the total expense amount");

    if (input.splits) {
      if (input.splits.length === 0) throw new Error("At least one split member is required");
      const splitTotal = input.splits.reduce((sum, s) => sum + s.amount, 0);
      if (splitTotal !== input.amount)
        throw new Error("Split amounts must equal the total expense amount");
    }

    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const result = await createExpenseUseCase(
      {
        groupRepo: new GroupRepository(db),
        memberRepo: new GroupMemberRepository(db),
        expenseRepo: new ExpenseRepository(db),
      },
      ctx.data,
      session.user.id,
    );

    if (result.error) {
      return { data: null, error: { message: result.error.message } };
    }

    // Notify registered members (except the creator)
    const memberRepo = new GroupMemberRepository(db);
    const groupRepo = new GroupRepository(db);
    const notificationRepo = new NotificationRepository(db);
    const activeMembers = await memberRepo.getActiveMembers(ctx.data.groupId);
    const group = await groupRepo.findById(ctx.data.groupId);
    const amount = (ctx.data.amount / 100).toFixed(2);

    const notifications = activeMembers
      .filter((m) => m.userId && m.userId !== session.user.id && !m.isOffline)
      .map((m) => ({
        userId: m.userId!,
        type: NOTIFICATION_TYPES.EXPENSE_ADDED,
        title: `New expense: ${ctx.data.description} S/${amount}`,
        body: `${session.user.name} added an expense in ${group?.name ?? "a group"}`,
        data: JSON.stringify({
          group_id: ctx.data.groupId,
          expense_id: result.data!.id,
          amount: ctx.data.amount,
          description: ctx.data.description,
        }),
      }));

    if (notifications.length > 0) {
      await notificationRepo.createMany(notifications);
    }

    return { data: result.data, error: null };
  });
