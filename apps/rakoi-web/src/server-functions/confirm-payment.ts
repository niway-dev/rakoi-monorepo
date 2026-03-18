import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupMemberRepository,
  SettlementRepository,
  PaymentRepository,
  NotificationRepository,
  GroupRepository,
} from "@rakoi/infra-db/repositories";
import { PAYMENT_STATUSES, SETTLEMENT_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

type ConfirmPaymentInput = {
  paymentId: string;
};

export const confirmPayment = createServerFn({ method: "POST" })
  .inputValidator((input: ConfirmPaymentInput) => {
    if (!input.paymentId) throw new Error("Payment ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const settlementRepo = new SettlementRepository(db);
    const paymentRepo = new PaymentRepository(db);
    const notificationRepo = new NotificationRepository(db);
    const groupRepo = new GroupRepository(db);

    const { paymentId } = ctx.data;

    const payment = await paymentRepo.findById(paymentId);
    if (!payment) return { data: null, error: { message: "Payment not found" } };
    if (payment.status !== PAYMENT_STATUSES.PAYMENT_SUBMITTED) {
      return { data: null, error: { message: "Only submitted payments can be confirmed" } };
    }

    const settlement = await settlementRepo.findById(payment.settlementId);
    if (!settlement) return { data: null, error: { message: "Settlement not found" } };

    const membership = await memberRepo.verifyActiveMembership(settlement.groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member of this group" } };
    if (membership.id !== settlement.creditorId) {
      return { data: null, error: { message: "Only the creditor can confirm payments" } };
    }

    // Check payment doesn't exceed current remaining (may have changed)
    if (payment.amount > settlement.remainingAmount) {
      return {
        data: null,
        error: { message: "This settlement has been fully paid since you submitted this payment" },
      };
    }

    // Confirm the payment
    await paymentRepo.updateStatus(paymentId, PAYMENT_STATUSES.CONFIRMED, {
      confirmedAt: new Date(),
    });

    // Recalculate settlement
    const newRemaining = settlement.remainingAmount - payment.amount;
    const newStatus =
      newRemaining === 0 ? SETTLEMENT_STATUSES.SETTLED : SETTLEMENT_STATUSES.PARTIALLY_PAID;
    await settlementRepo.updateRemainingAmount(
      settlement.id,
      newRemaining,
      newStatus,
      newRemaining === 0 ? new Date() : undefined,
    );

    // Notify debtor
    const activeMembers = await memberRepo.getActiveMembers(settlement.groupId);
    const debtor = activeMembers.find((m) => m.memberId === settlement.debtorId);
    if (debtor?.userId && !debtor.isOffline) {
      const group = await groupRepo.findById(settlement.groupId);
      const displayAmount = (payment.amount / 100).toFixed(2);
      await notificationRepo.create({
        userId: debtor.userId,
        type: NOTIFICATION_TYPES.PAYMENT_CONFIRMED,
        title: `${session.user.name} confirmed your S/${displayAmount} payment`,
        body: `In ${group?.name ?? "a group"}`,
        data: JSON.stringify({
          group_id: settlement.groupId,
          settlement_id: settlement.id,
          payment_id: paymentId,
        }),
      });
    }

    return { data: { success: true }, error: null };
  });
