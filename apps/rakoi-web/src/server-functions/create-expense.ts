import { createServerFn } from "@tanstack/react-start";
import { Effect, Layer } from "effect";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  ExpenseRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES, SPLIT_TYPES, SPLIT_TYPE_VALUES } from "@rakoi/domain/constants";
import { createExpense as createExpenseUseCase } from "@rakoi/application/expenses";
import { GroupRepo, MemberRepo, ExpenseRepo } from "@rakoi/application/services";
import {
  NotMember,
  GroupNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
} from "@rakoi/application/errors";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const memberAmountSchema = z.object({
  memberId: z.string().min(1),
  amount: z.number().int(),
});

const inputSchema = z
  .object({
    groupId: z.string().min(1, "Group ID is required"),
    description: z
      .string()
      .trim()
      .min(1, "Description is required")
      .max(500, "Description must be 500 characters or less"),
    amount: z.number().int().positive("Amount must be greater than 0"),
    splitType: z.enum(SPLIT_TYPE_VALUES).optional(),
    payers: z.array(memberAmountSchema).min(1, "At least one payer is required"),
    splits: z
      .array(memberAmountSchema.extend({ extraAmount: z.number().int().optional() }))
      .optional(),
    imageUrl: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    const payerTotal = d.payers.reduce((sum, p) => sum + p.amount, 0);
    if (payerTotal !== d.amount) {
      ctx.addIssue({
        code: "custom",
        message: "Payer amounts must equal the total expense amount",
      });
    }
    if (d.splits) {
      if (d.splits.length === 0) {
        ctx.addIssue({ code: "custom", message: "At least one split member is required" });
      }
      const splitTotal = d.splits.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(splitTotal - d.amount) > 1) {
        ctx.addIssue({
          code: "custom",
          message: "Split amounts must equal the total expense amount",
        });
      }
      if (d.splitType === SPLIT_TYPES.EXTRAS) {
        const totalExtras = d.splits.reduce((sum, s) => sum + (s.extraAmount ?? 0), 0);
        if (totalExtras >= d.amount) {
          ctx.addIssue({ code: "custom", message: "Extras exceed total amount" });
        }
      }
    }
  });

export const createExpense = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("createExpense", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);

      const layer = Layer.mergeAll(
        Layer.succeed(GroupRepo, new GroupRepository(db)),
        Layer.succeed(MemberRepo, new GroupMemberRepository(db)),
        Layer.succeed(ExpenseRepo, new ExpenseRepository(db)),
      );

      let expense;
      try {
        expense = await Effect.runPromise(
          createExpenseUseCase(
            {
              ...ctx.data,
              splitType: (ctx.data.splitType as "even" | "amounts" | "extras") ?? SPLIT_TYPES.EVEN,
            },
            session.user.id,
          ).pipe(Effect.provide(layer)),
        );
      } catch (e) {
        if (e instanceof NotMember) throw Errors.forbidden("Not a member of this group");
        if (e instanceof GroupNotFound) throw Errors.notFound("Group");
        if (e instanceof InvalidPayers) throw Errors.validation(e.reason);
        if (e instanceof InvalidSplits) throw Errors.validation(e.reason);
        if (e instanceof InvalidExtras) throw Errors.validation("Extras exceed total amount");
        throw e;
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
                expense_id: expense.id,
                amount: ctx.data.amount,
                description: ctx.data.description,
                count: 1,
              }),
            })),
          );
        }
      }

      return expense;
    }),
  );
