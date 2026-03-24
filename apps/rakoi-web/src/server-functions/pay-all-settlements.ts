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
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type PayAllSettlementsInput = {
  groupId: string;
  creditorId: string;
  method: string;
  note?: string;
  mode: "all" | "latest";
};

export const payAllSettlements = createServerFn({ method: "POST" })
  .inputValidator((input: PayAllSettlementsInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.creditorId) throw new Error("Creditor ID is required");
    if (!input.method) throw new Error("Payment method is required");
    if (!input.mode) throw new Error("Mode is required");
    return input;
  })
  .handler(
    withErrorHandling("payAllSettlements", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const settlementRepo = new SettlementRepository(db);
      const paymentRepo = new PaymentRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const groupRepo = new GroupRepository(db);

      const { groupId, creditorId, method, note, mode } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member of this group");

      // Find all pending/partially_paid settlements where current user is debtor
      const allSettlements = await settlementRepo.findByGroupId(groupId);
      let targetSettlements = allSettlements.filter(
        (s) =>
          s.debtorId === membership.id &&
          s.creditorId === creditorId &&
          !s.deletedAt &&
          (s.status === SETTLEMENT_STATUSES.PENDING ||
            s.status === SETTLEMENT_STATUSES.PARTIALLY_PAID) &&
          s.remainingAmount > 0,
      );

      if (mode === "latest" && targetSettlements.length > 0) {
        // Most recent settlement only
        targetSettlements = [targetSettlements[0]!];
      }

      if (targetSettlements.length === 0) {
        throw Errors.notFound("Outstanding settlements");
      }

      const payments = [];
      let totalPaid = 0;

      for (const settlement of targetSettlements) {
        const payment = await paymentRepo.create({
          settlementId: settlement.id,
          amount: settlement.remainingAmount,
          method,
          status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
          submittedBy: membership.id,
          note: note ?? null,
        });

        payments.push(payment);
        totalPaid += settlement.remainingAmount;
      }

      // Notify creditor once for all payments
      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const creditor = activeMembers.find((m) => m.memberId === creditorId);
      if (creditor?.userId && !creditor.isOffline) {
        const group = await groupRepo.findById(groupId);
        const displayAmount = (totalPaid / 100).toFixed(2);
        const count = payments.length;
        await notificationRepo.create({
          userId: creditor.userId,
          type: NOTIFICATION_TYPES.PAYMENT_SUBMITTED,
          title: `${session.user.name} submitted S/${displayAmount}`,
          body: `${count} payment${count > 1 ? "s" : ""} in ${group?.name ?? "a group"}`,
          data: JSON.stringify({
            group_id: groupId,
            payment_ids: payments.map((p) => p.id),
          }),
        });
      }

      return { payments: payments.length, totalAmount: totalPaid };
    }),
  );
