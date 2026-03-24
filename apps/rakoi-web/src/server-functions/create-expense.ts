import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES, SPLIT_TYPES, isValidSplitType } from "@rakoi/domain/constants";
import { createExpense as createExpenseUseCase } from "@rakoi/application/expenses";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type CreateExpenseInput = {
  groupId: string;
  description: string;
  amount: number; // in smallest unit (centimos)
  splitType?: string;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number; extraAmount?: number }[];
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
    withErrorHandling("createExpense", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const result = await createExpenseUseCase(
        {
          groupRepo: new GroupRepository(db),
          memberRepo: new GroupMemberRepository(db),
          expenseRepo: new ExpenseRepository(db),
        },
        {
          ...ctx.data,
          splitType: (ctx.data.splitType as "even" | "amounts" | "extras") ?? SPLIT_TYPES.EVEN,
        },
        session.user.id,
      );

      if (result.error) {
        throw Errors.forbidden(result.error.message);
      }

      // Notify registered members (except the creator) with batching
      const memberRepo = new GroupMemberRepository(db);
      const groupRepo = new GroupRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const activeMembers = await memberRepo.getActiveMembers(ctx.data.groupId);
      const group = await groupRepo.findById(ctx.data.groupId);
      const groupName = group?.name ?? "a group";
      const amount = (ctx.data.amount / 100).toFixed(2);

      const recipientUserIds = activeMembers
        .filter((m) => m.userId && m.userId !== session.user.id && !m.isOffline)
        .map((m) => m.userId!);

      if (recipientUserIds.length > 0) {
        // Check for recent unread EXPENSE_ADDED notifications for the same group (5 min window)
        const recentNotifications = await notificationRepo.findRecentUnreadByType(
          recipientUserIds,
          NOTIFICATION_TYPES.EXPENSE_ADDED,
          5,
        );

        // Build map: userId → existing notification for this group
        const existingByUser = new Map<string, { id: string; count: number }>();
        for (const n of recentNotifications) {
          try {
            const parsed = JSON.parse(n.data ?? "{}");
            if (parsed.group_id === ctx.data.groupId) {
              existingByUser.set(n.userId, {
                id: n.id,
                count: parsed.count ?? 1,
              });
            }
          } catch {
            // ignore malformed data
          }
        }

        // Update existing batched notifications
        for (const [, existing] of existingByUser) {
          const newCount = existing.count + 1;
          await notificationRepo.update(existing.id, {
            title: `${newCount} new expenses in ${groupName}`,
            body: `${session.user.name} added expenses in ${groupName}`,
            data: JSON.stringify({ group_id: ctx.data.groupId, count: newCount }),
          });
        }

        // Create new notifications for users without a recent one
        const newRecipients = recipientUserIds.filter((uid) => !existingByUser.has(uid));
        if (newRecipients.length > 0) {
          await notificationRepo.createMany(
            newRecipients.map((uid) => ({
              userId: uid,
              type: NOTIFICATION_TYPES.EXPENSE_ADDED,
              title: `New expense: ${ctx.data.description} S/${amount}`,
              body: `${session.user.name} added an expense in ${groupName}`,
              data: JSON.stringify({
                group_id: ctx.data.groupId,
                expense_id: result.data!.id,
                amount: ctx.data.amount,
                description: ctx.data.description,
                count: 1,
              }),
            })),
          );
        }
      }

      return result.data;
    }),
  );
