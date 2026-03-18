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

type CreatePaymentInput = {
  settlementId: string;
  amount: number;
  method: string;
  note?: string;
};

export const createPayment = createServerFn({ method: "POST" })
  .inputValidator((input: CreatePaymentInput) => {
    if (!input.settlementId) throw new Error("Settlement ID is required");
    if (!input.amount || input.amount <= 0) throw new Error("Amount must be greater than 0");
    if (!input.method) throw new Error("Payment method is required");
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

    const { settlementId, amount, method, note } = ctx.data;

    const settlement = await settlementRepo.findById(settlementId);
    if (!settlement) return { data: null, error: { message: "Settlement not found" } };
    if (settlement.deletedAt) return { data: null, error: { message: "Settlement was deleted" } };
    if (settlement.status === SETTLEMENT_STATUSES.SETTLED) {
      return { data: null, error: { message: "Settlement is already fully paid" } };
    }

    const membership = await memberRepo.verifyActiveMembership(settlement.groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member of this group" } };

    const isDebtor = membership.id === settlement.debtorId;
    const isCreditor = membership.id === settlement.creditorId;
    if (!isDebtor && !isCreditor) {
      return { data: null, error: { message: "You are not a party to this settlement" } };
    }

    if (amount > settlement.remainingAmount) {
      return { data: null, error: { message: "Amount exceeds remaining balance" } };
    }

    // If creditor creates the payment, it's auto-confirmed
    const isAutoConfirmed = isCreditor;
    const paymentStatus = isAutoConfirmed
      ? PAYMENT_STATUSES.CONFIRMED
      : PAYMENT_STATUSES.PAYMENT_SUBMITTED;

    const payment = await paymentRepo.create({
      settlementId,
      amount,
      method,
      status: paymentStatus,
      submittedBy: membership.id,
      note: note ?? null,
      confirmedAt: isAutoConfirmed ? new Date() : null,
    });

    // If auto-confirmed (creditor initiated), recalculate settlement
    if (isAutoConfirmed) {
      const newRemaining = settlement.remainingAmount - amount;
      const newStatus =
        newRemaining === 0 ? SETTLEMENT_STATUSES.SETTLED : SETTLEMENT_STATUSES.PARTIALLY_PAID;
      await settlementRepo.updateRemainingAmount(
        settlementId,
        newRemaining,
        newStatus,
        newRemaining === 0 ? new Date() : undefined,
      );

      // Notify debtor
      const activeMembers = await memberRepo.getActiveMembers(settlement.groupId);
      const debtor = activeMembers.find((m) => m.memberId === settlement.debtorId);
      if (debtor?.userId && !debtor.isOffline) {
        const group = await groupRepo.findById(settlement.groupId);
        const displayAmount = (amount / 100).toFixed(2);
        await notificationRepo.create({
          userId: debtor.userId,
          type: NOTIFICATION_TYPES.CREDITOR_MARKED_PAID,
          title: `${session.user.name} marked S/${displayAmount} as paid`,
          body: `Payment marked in ${group?.name ?? "a group"}`,
          data: JSON.stringify({
            group_id: settlement.groupId,
            settlement_id: settlementId,
            payment_id: payment.id,
          }),
        });
      }

      // If fully settled, notify both
      if (newRemaining === 0) {
        const creditorUser = activeMembers.find((m) => m.memberId === settlement.creditorId);
        const group = await groupRepo.findById(settlement.groupId);
        const displayTotal = (settlement.originalAmount / 100).toFixed(2);
        const usersToNotify = [debtor, creditorUser].filter((m) => m?.userId && !m.isOffline);
        for (const member of usersToNotify) {
          if (!member?.userId) continue;
          await notificationRepo.create({
            userId: member.userId,
            type: NOTIFICATION_TYPES.SETTLEMENT_RESOLVED,
            title: `Debt of S/${displayTotal} settled`,
            body: `In ${group?.name ?? "a group"}`,
            data: JSON.stringify({
              group_id: settlement.groupId,
              settlement_id: settlementId,
            }),
          });
        }
      }
    } else {
      // Debtor submitted — notify creditor
      const activeMembers = await memberRepo.getActiveMembers(settlement.groupId);
      const creditor = activeMembers.find((m) => m.memberId === settlement.creditorId);
      if (creditor?.userId && !creditor.isOffline) {
        const group = await groupRepo.findById(settlement.groupId);
        const displayAmount = (amount / 100).toFixed(2);
        await notificationRepo.create({
          userId: creditor.userId,
          type: NOTIFICATION_TYPES.PAYMENT_SUBMITTED,
          title: `${session.user.name} says they paid S/${displayAmount}`,
          body: `Confirm payment in ${group?.name ?? "a group"}`,
          data: JSON.stringify({
            group_id: settlement.groupId,
            settlement_id: settlementId,
            payment_id: payment.id,
          }),
        });
      }
    }

    return { data: payment, error: null };
  });
