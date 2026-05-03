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
import { updateExpense as updateExpenseUseCase } from "@rakoi/application/expenses";
import { MemberRepo, ExpenseRepo } from "@rakoi/application/services";
import {
  NotMember,
  ExpenseNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
} from "@rakoi/application/errors";
import type { SplitType } from "@rakoi/domain/constants";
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
    expenseId: z.string().min(1, "Expense ID is required"),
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

export const updateExpense = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("updateExpense", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;

      const { expenseId, groupId, description, amount, payers, splits } = ctx.data;
      const splitType = (ctx.data.splitType ?? SPLIT_TYPES.EVEN) as SplitType;

      const memberRepoInstance = new GroupMemberRepository(db);
      const expenseRepoInstance = new ExpenseRepository(db);

      const layer = Layer.mergeAll(
        Layer.succeed(MemberRepo, memberRepoInstance),
        Layer.succeed(ExpenseRepo, expenseRepoInstance),
      );

      let updatedExpense;
      try {
        updatedExpense = await Effect.runPromise(
          updateExpenseUseCase(
            { expenseId, groupId, description, amount, splitType, payers, splits },
            userId,
          ).pipe(Effect.provide(layer)),
        );
      } catch (e) {
        if (e instanceof NotMember) throw Errors.forbidden("Not a member of this group");
        if (e instanceof ExpenseNotFound) throw Errors.notFound("Expense");
        if (e instanceof InvalidPayers) throw Errors.validation(e.reason);
        if (e instanceof InvalidSplits) throw Errors.validation(e.reason);
        if (e instanceof InvalidExtras) throw Errors.validation("Invalid extras configuration");
        throw e;
      }

      // Notify registered members (except the editor)
      const groupRepo = new GroupRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const group = await groupRepo.findById(groupId);
      const displayAmount = (amount / 100).toFixed(2);
      const activeMembers = await memberRepoInstance.getActiveMembers(groupId);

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

      return updatedExpense;
    }),
  );
