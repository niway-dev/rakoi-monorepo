import { Effect } from "effect";
import type { Payment } from "@rakoi/domain/types";
import { PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";
import { isCrossCurrency } from "@rakoi/domain/settlement";
import { MemberRepo, SettlementRepo, PaymentRepo, GroupRepo, ExpenseRepo } from "../services";
import {
  SettlementNotFound,
  NotMember,
  SettlementOverpaid,
  InternalError,
} from "../errors/payment.errors";
import { NotParty, AlreadySettled } from "../errors/settlements.errors";
import { openPairBalance } from "../settlements/open-pair-balance";

export type CreatePaymentInput = {
  settlementId: string;
  amount: number;
  method: string;
  note?: string;
};

export const createPayment = (
  data: CreatePaymentInput,
  userId: string,
): Effect.Effect<
  Payment,
  SettlementNotFound | NotMember | NotParty | SettlementOverpaid | AlreadySettled | InternalError,
  MemberRepo | SettlementRepo | PaymentRepo | GroupRepo | ExpenseRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const settlementRepo = yield* SettlementRepo;
    const paymentRepo = yield* PaymentRepo;
    const groupRepo = yield* GroupRepo;

    const { settlementId, amount, method, note } = data;

    const settlement = yield* Effect.tryPromise({
      try: () => settlementRepo.findById(settlementId),
      catch: () => new InternalError({ operation: "createPayment.findById" }),
    });

    if (!settlement) {
      yield* Effect.fail(new SettlementNotFound());
      return undefined as never;
    }

    if (settlement.deletedAt) {
      yield* Effect.fail(new SettlementNotFound());
      return undefined as never;
    }

    if (settlement.status === SETTLEMENT_STATUSES.SETTLED) {
      yield* Effect.fail(new AlreadySettled());
      return undefined as never;
    }

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(settlement.groupId, userId),
      catch: () => new InternalError({ operation: "createPayment.verifyMembership" }),
    });

    if (!membership) {
      yield* Effect.fail(new NotMember());
      return undefined as never;
    }

    const isDebtor = membership.id === settlement.debtorId;
    const isCreditor = membership.id === settlement.creditorId;

    if (!isDebtor && !isCreditor) {
      yield* Effect.fail(new NotParty());
      return undefined as never;
    }

    const existingPayments = yield* Effect.tryPromise({
      try: () => paymentRepo.findBySettlementId(settlementId),
      catch: () => new InternalError({ operation: "createPayment.findBySettlementId" }),
    });

    const isCross = isCrossCurrency(settlement.fromCurrency, settlement.toCurrency);
    const livePayments = existingPayments.filter((p) => !p.deletedAt);
    const pendingSum = livePayments
      .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
      .reduce((sum, p) => sum + p.amount, 0);
    const effectiveRemaining = settlement.remainingAmount - pendingSum;

    if (isCross) {
      // One cross settlement matches exactly one payment for its whole amount,
      // unless the earlier payment was disputed or deleted.
      const earlierActive = livePayments.some((p) => p.status !== PAYMENT_STATUSES.DISPUTED);
      if (earlierActive || amount !== settlement.originalAmount) {
        yield* Effect.fail(new SettlementOverpaid({ pendingSum }));
        return undefined as never;
      }
    }

    if (amount > effectiveRemaining) {
      yield* Effect.fail(new SettlementOverpaid({ pendingSum }));
      return undefined as never;
    }

    // A payment may never let the pair settle the same debt twice across
    // settlements. When a cross settlement is involved, bound it by the pair's
    // open debt in that currency minus the other live submitted payments.
    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(settlement.groupId),
      catch: () => new InternalError({ operation: "createPayment.findGroup" }),
    });
    if (!group) {
      yield* Effect.fail(new InternalError({ operation: "createPayment.findGroup" }));
      return undefined as never;
    }
    const currency = settlement.fromCurrency ?? group.currencyCode;
    const pairBalance = yield* openPairBalance(
      group,
      settlement.groupId,
      settlement.debtorId,
      settlement.creditorId,
      currency,
      { subtractSubmitted: true },
    );
    if ((isCross || pairBalance.crossInvolved) && amount > pairBalance.maxAmount) {
      yield* Effect.fail(new SettlementOverpaid({ pendingSum }));
      return undefined as never;
    }

    const isAutoConfirmed = isCreditor;
    const paymentStatus = isAutoConfirmed
      ? PAYMENT_STATUSES.CONFIRMED
      : PAYMENT_STATUSES.PAYMENT_SUBMITTED;

    const payment = yield* Effect.tryPromise({
      try: () =>
        paymentRepo.create({
          settlementId,
          amount,
          method,
          status: paymentStatus,
          submittedBy: membership.id,
          note: note ?? null,
          confirmedAt: isAutoConfirmed ? new Date() : null,
        }),
      catch: () => new InternalError({ operation: "createPayment.create" }),
    });

    if (isAutoConfirmed) {
      const newRemaining = settlement.remainingAmount - amount;
      const newStatus =
        newRemaining === 0 ? SETTLEMENT_STATUSES.SETTLED : SETTLEMENT_STATUSES.PARTIALLY_PAID;
      yield* Effect.tryPromise({
        try: () =>
          settlementRepo.updateRemainingAmount(
            settlementId,
            newRemaining,
            newStatus,
            newRemaining === 0 ? new Date() : undefined,
          ),
        catch: () => new InternalError({ operation: "createPayment.updateRemainingAmount" }),
      });
    }

    return payment;
  });
