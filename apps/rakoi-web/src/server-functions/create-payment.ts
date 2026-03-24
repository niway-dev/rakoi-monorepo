import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupMemberRepository,
  SettlementRepository,
  PaymentRepository,
  NotificationRepository,
  GroupRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { createPayment as createPaymentUseCase } from "@rakoi/application/payments";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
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
  .handler(
    withErrorHandling("createPayment", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const settlementRepo = new SettlementRepository(db);
      const paymentRepo = new PaymentRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const groupRepo = new GroupRepository(db);

      const { settlementId, amount, method, note } = ctx.data;

      const result = await createPaymentUseCase(
        { memberRepo, settlementRepo, paymentRepo },
        { settlementId, amount, method, note },
        session.user.id,
      );

      if (result.error) {
        switch (result.error.code) {
          case "NOT_MEMBER":
            throw Errors.forbidden(result.error.message);
          case "SETTLEMENT_NOT_FOUND":
            throw Errors.notFound("Settlement");
          case "PAYMENT_EXCEEDS_REMAINING":
            throw Errors.validation(result.error.message);
          default:
            throw Errors.internal(result.error.message);
        }
      }

      const payment = result.data;

      // We need settlement details for notifications — fetch after use case succeeds
      const settlement = await settlementRepo.findById(settlementId);
      if (!settlement) return payment;

      const isAutoConfirmed = payment.status === "confirmed";

      if (isAutoConfirmed) {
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
        const newRemaining = settlement.remainingAmount - amount;
        if (newRemaining === 0) {
          const activeMembers = await memberRepo.getActiveMembers(settlement.groupId);
          const debtor = activeMembers.find((m) => m.memberId === settlement.debtorId);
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

      return payment;
    }),
  );
