import { Effect } from "effect";
import { PaymentRepo, SettlementRepo, MemberRepo, GroupRepo, NotificationRepo } from "../services";
import {
  PaymentNotFound,
  PaymentNotSubmitted,
  SettlementNotFound,
  NotMember,
  NotCreditor,
  InternalError,
} from "../errors/payment.errors";
import { PAYMENT_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";

export const disputePayment = (
  paymentId: string,
  reason: string | undefined,
  actorId: string,
): Effect.Effect<
  { disputed: true },
  | PaymentNotFound
  | PaymentNotSubmitted
  | SettlementNotFound
  | NotMember
  | NotCreditor
  | InternalError,
  PaymentRepo | SettlementRepo | MemberRepo | GroupRepo | NotificationRepo
> =>
  Effect.gen(function* () {
    const paymentRepo = yield* PaymentRepo;
    const settlementRepo = yield* SettlementRepo;
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const notificationRepo = yield* NotificationRepo;

    const payment = yield* Effect.tryPromise({
      try: () => paymentRepo.findById(paymentId),
      catch: () => new InternalError({ operation: "findPayment" }),
    }).pipe(
      Effect.flatMap((p) =>
        p ? Effect.succeed(p) : Effect.fail(new PaymentNotFound({ paymentId })),
      ),
    );

    if (payment.status !== PAYMENT_STATUSES.PAYMENT_SUBMITTED) {
      return yield* Effect.fail(new PaymentNotSubmitted({ status: payment.status }));
    }

    const settlement = yield* Effect.tryPromise({
      try: () => settlementRepo.findById(payment.settlementId),
      catch: () => new InternalError({ operation: "findSettlement" }),
    }).pipe(
      Effect.flatMap((s) =>
        s
          ? Effect.succeed(s)
          : Effect.fail(new SettlementNotFound({ settlementId: payment.settlementId })),
      ),
    );

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(settlement.groupId, actorId),
      catch: () => new InternalError({ operation: "verifyMembership" }),
    }).pipe(Effect.flatMap((m) => (m ? Effect.succeed(m) : Effect.fail(new NotMember()))));

    if (membership.id !== settlement.creditorId) {
      return yield* Effect.fail(new NotCreditor());
    }

    yield* Effect.tryPromise({
      try: () =>
        paymentRepo.updateStatus(paymentId, PAYMENT_STATUSES.DISPUTED, {
          disputedAt: new Date(),
          disputeReason: reason,
        }),
      catch: () => new InternalError({ operation: "updatePaymentStatus" }),
    });

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(settlement.groupId),
      catch: () => new InternalError({ operation: "getActiveMembers" }),
    });

    const debtor = activeMembers.find((m) => m.memberId === settlement.debtorId);
    if (debtor?.userId && !debtor.isOffline) {
      const debtorUserId = debtor.userId;
      const group = yield* Effect.tryPromise({
        try: () => groupRepo.findById(settlement.groupId),
        catch: () => new InternalError({ operation: "findGroup" }),
      });
      const displayAmount = (payment.amount / 100).toFixed(2);
      yield* Effect.tryPromise({
        try: () =>
          notificationRepo.create({
            userId: debtorUserId,
            type: NOTIFICATION_TYPES.PAYMENT_DISPUTED,
            title: `${membership.displayName} disputed your S/${displayAmount} payment`,
            body: reason ? `Reason: ${reason}` : `In ${group?.name ?? "a group"}`,
            data: JSON.stringify({
              group_id: settlement.groupId,
              settlement_id: settlement.id,
              payment_id: paymentId,
            }),
          }),
        catch: () => new InternalError({ operation: "createNotification" }),
      });
    }

    return { disputed: true as const };
  });
