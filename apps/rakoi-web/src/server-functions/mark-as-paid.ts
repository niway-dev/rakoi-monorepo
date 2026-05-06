import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupMemberRepository,
  GroupRepository,
  NotificationRepository,
  SettlementRepository,
  PaymentRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES, PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  debtorId: z.string().min(1, "Debtor ID is required"),
  creditorId: z.string().min(1, "Creditor ID is required"),
  amount: z.number().int().positive("Amount must be positive"),
  method: z.string().min(1, "Payment method is required"),
});

export const markAsPaid = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("markAsPaid", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const settlementRepo = new SettlementRepository(db);
      const paymentRepo = new PaymentRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const groupRepo = new GroupRepository(db);

      const { groupId, debtorId, creditorId, amount, method } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");

      if (membership.id !== creditorId) {
        throw Errors.forbidden("Only the creditor can mark a payment as received");
      }

      const settlement = await settlementRepo.create({
        groupId,
        debtorId,
        creditorId,
        originalAmount: amount,
        remainingAmount: 0,
        status: SETTLEMENT_STATUSES.SETTLED,
      });

      await paymentRepo.create({
        settlementId: settlement.id,
        amount,
        method,
        status: PAYMENT_STATUSES.CONFIRMED,
        submittedBy: creditorId,
        confirmedAt: new Date(),
      });

      await settlementRepo.updateRemainingAmount(
        settlement.id,
        0,
        SETTLEMENT_STATUSES.SETTLED,
        new Date(),
      );

      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const debtor = activeMembers.find((m) => m.memberId === debtorId);
      if (debtor?.userId && !debtor.isOffline) {
        const group = await groupRepo.findById(groupId);
        const displayAmount = (amount / 100).toFixed(2);
        await notificationRepo.create({
          userId: debtor.userId,
          type: NOTIFICATION_TYPES.CREDITOR_MARKED_PAID,
          title: `${session.user.name} marked S/${displayAmount} as paid`,
          body: `Payment marked in ${group?.name ?? "a group"}`,
          data: JSON.stringify({ group_id: groupId, settlement_id: settlement.id }),
        });
      }

      return settlement;
    }),
  );
