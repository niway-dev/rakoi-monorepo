import { Effect } from "effect";
import {
  PaymentRepo,
  SettlementRepo,
  MemberRepo,
  GroupRepo,
  NotificationRepo,
  ExpenseRepo,
} from "../services";
import {
  PaymentNotFound,
  PaymentNotSubmitted,
  SettlementNotFound,
  NotMember,
  NotCreditor,
  SettlementOverpaid,
  InternalError,
} from "../errors/payment.errors";
import { PAYMENT_STATUSES, SETTLEMENT_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { formatMoneyForNotification } from "@rakoi/domain/money";
import type { Settlement, Payment } from "@rakoi/domain/types";
import { isCrossCurrency } from "@rakoi/domain/settlement";
import { openPairBalance } from "../settlements/open-pair-balance";

function computeSettlementUpdate(
  settlement: Settlement,
  payment: Payment,
): { newRemaining: number; newStatus: string } {
  const newRemaining = settlement.remainingAmount - payment.amount;
  return {
    newRemaining,
    newStatus:
      newRemaining === 0 ? SETTLEMENT_STATUSES.SETTLED : SETTLEMENT_STATUSES.PARTIALLY_PAID,
  };
}

export const confirmPayment = (
  paymentId: string,
  actorId: string,
): Effect.Effect<
  { confirmed: true },
  | PaymentNotFound
  | PaymentNotSubmitted
  | SettlementNotFound
  | NotMember
  | NotCreditor
  | SettlementOverpaid
  | InternalError,
  PaymentRepo | SettlementRepo | MemberRepo | GroupRepo | NotificationRepo | ExpenseRepo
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
    }).pipe(Effect.flatMap((s) => (s ? Effect.succeed(s) : Effect.fail(new SettlementNotFound()))));

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(settlement.groupId, actorId),
      catch: () => new InternalError({ operation: "verifyMembership" }),
    }).pipe(Effect.flatMap((m) => (m ? Effect.succeed(m) : Effect.fail(new NotMember()))));

    if (membership.id !== settlement.creditorId) {
      return yield* Effect.fail(new NotCreditor());
    }

    if (payment.amount > settlement.remainingAmount) {
      return yield* Effect.fail(new SettlementOverpaid({}));
    }

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(settlement.groupId),
      catch: () => new InternalError({ operation: "findGroup" }),
    }).pipe(
      Effect.flatMap((g) =>
        g ? Effect.succeed(g) : Effect.fail(new InternalError({ operation: "findGroup" })),
      ),
    );

    const isCross = isCrossCurrency(settlement.fromCurrency, settlement.toCurrency);
    const currency = settlement.fromCurrency ?? group.currencyCode;
    const pairBalance = yield* openPairBalance(
      group,
      settlement.groupId,
      settlement.debtorId,
      settlement.creditorId,
      currency,
      { subtractSubmitted: true, excludePaymentId: payment.id },
    );
    if ((isCross || pairBalance.crossInvolved) && payment.amount > pairBalance.maxAmount) {
      return yield* Effect.fail(new SettlementOverpaid({}));
    }

    const { newRemaining, newStatus } = computeSettlementUpdate(settlement, payment);

    yield* Effect.tryPromise({
      try: () =>
        paymentRepo.updateStatus(paymentId, PAYMENT_STATUSES.CONFIRMED, {
          confirmedAt: new Date(),
        }),
      catch: () => new InternalError({ operation: "updatePaymentStatus" }),
    });

    yield* Effect.tryPromise({
      try: () =>
        settlementRepo.updateRemainingAmount(
          settlement.id,
          newRemaining,
          newStatus,
          newRemaining === 0 ? new Date() : undefined,
        ),
      catch: () => new InternalError({ operation: "updateSettlement" }),
    });

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(settlement.groupId),
      catch: () => new InternalError({ operation: "getActiveMembers" }),
    });

    const debtor = activeMembers.find((m) => m.memberId === settlement.debtorId);
    if (debtor?.userId && !debtor.isOffline) {
      const debtorUserId = debtor.userId;
      // `payment.amount` is in the currency of the debt; legacy settlements have
      // none and are in the group's.
      const displayAmount = formatMoneyForNotification(
        payment.amount,
        settlement.fromCurrency ?? group.currencyCode,
      );
      yield* Effect.tryPromise({
        try: () =>
          notificationRepo.create({
            userId: debtorUserId,
            type: NOTIFICATION_TYPES.PAYMENT_CONFIRMED,
            title: `${membership.displayName} confirmed your ${displayAmount} payment`,
            body: `In ${group.name}`,
            data: JSON.stringify({
              group_id: settlement.groupId,
              settlement_id: settlement.id,
              payment_id: paymentId,
            }),
          }),
        catch: () => new InternalError({ operation: "createNotification" }),
      });
    }

    return { confirmed: true as const };
  });
