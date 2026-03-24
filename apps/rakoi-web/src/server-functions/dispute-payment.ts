import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupMemberRepository,
  SettlementRepository,
  PaymentRepository,
  NotificationRepository,
  GroupRepository,
} from "@rakoi/infra-db/repositories";
import { PAYMENT_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type DisputePaymentInput = {
  paymentId: string;
  reason?: string;
};

export const disputePayment = createServerFn({ method: "POST" })
  .inputValidator((input: DisputePaymentInput) => {
    if (!input.paymentId) throw new Error("Payment ID is required");
    return input;
  })
  .handler(
    withErrorHandling("disputePayment", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const settlementRepo = new SettlementRepository(db);
      const paymentRepo = new PaymentRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const groupRepo = new GroupRepository(db);

      const { paymentId, reason } = ctx.data;

      const payment = await paymentRepo.findById(paymentId);
      if (!payment) throw Errors.notFound("Payment");
      if (payment.status !== PAYMENT_STATUSES.PAYMENT_SUBMITTED) {
        throw Errors.validation("Only submitted payments can be disputed");
      }

      const settlement = await settlementRepo.findById(payment.settlementId);
      if (!settlement) throw Errors.notFound("Settlement");

      const membership = await memberRepo.verifyActiveMembership(
        settlement.groupId,
        session.user.id,
      );
      if (!membership) throw Errors.forbidden("Not a member of this group");
      if (membership.id !== settlement.creditorId) {
        throw Errors.forbidden("Only the creditor can dispute payments");
      }

      await paymentRepo.updateStatus(paymentId, PAYMENT_STATUSES.DISPUTED, {
        disputedAt: new Date(),
        disputeReason: reason,
      });

      // Notify debtor
      const activeMembers = await memberRepo.getActiveMembers(settlement.groupId);
      const debtor = activeMembers.find((m) => m.memberId === settlement.debtorId);
      if (debtor?.userId && !debtor.isOffline) {
        const group = await groupRepo.findById(settlement.groupId);
        const displayAmount = (payment.amount / 100).toFixed(2);
        await notificationRepo.create({
          userId: debtor.userId,
          type: NOTIFICATION_TYPES.PAYMENT_DISPUTED,
          title: `${session.user.name} disputed your S/${displayAmount} payment`,
          body: reason ? `Reason: ${reason}` : `In ${group?.name ?? "a group"}`,
          data: JSON.stringify({
            group_id: settlement.groupId,
            settlement_id: settlement.id,
            payment_id: paymentId,
          }),
        });
      }

      return { success: true };
    }),
  );
