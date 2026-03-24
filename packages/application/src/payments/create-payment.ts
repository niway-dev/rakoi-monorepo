import type {
  IGroupMemberRepository,
  ISettlementRepository,
  IPaymentRepository,
} from "@rakoi/domain/repositories";
import type { Payment, Result } from "@rakoi/domain/types";
import { PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";

export type CreatePaymentInput = {
  settlementId: string;
  amount: number;
  method: string;
  note?: string;
};

export type CreatePaymentError =
  | { code: "SETTLEMENT_NOT_FOUND"; message: string }
  | { code: "SETTLEMENT_DELETED"; message: string }
  | { code: "ALREADY_SETTLED"; message: string }
  | { code: "NOT_MEMBER"; message: string }
  | { code: "NOT_PARTY"; message: string }
  | { code: "AMOUNT_EXCEEDS_REMAINING"; message: string };

export type PaymentResult = Payment;

export async function createPayment(
  repos: {
    memberRepo: IGroupMemberRepository;
    settlementRepo: ISettlementRepository;
    paymentRepo: IPaymentRepository;
  },
  data: CreatePaymentInput,
  userId: string,
): Promise<Result<PaymentResult, CreatePaymentError>> {
  const { settlementId, amount, method, note } = data;

  const settlement = await repos.settlementRepo.findById(settlementId);
  if (!settlement) {
    return { data: null, error: { code: "SETTLEMENT_NOT_FOUND", message: "Settlement not found" } };
  }
  if (settlement.deletedAt) {
    return { data: null, error: { code: "SETTLEMENT_DELETED", message: "Settlement was deleted" } };
  }
  if (settlement.status === SETTLEMENT_STATUSES.SETTLED) {
    return {
      data: null,
      error: { code: "ALREADY_SETTLED", message: "Settlement is already fully paid" },
    };
  }

  const membership = await repos.memberRepo.verifyActiveMembership(settlement.groupId, userId);
  if (!membership) {
    return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
  }

  const isDebtor = membership.id === settlement.debtorId;
  const isCreditor = membership.id === settlement.creditorId;
  if (!isDebtor && !isCreditor) {
    return {
      data: null,
      error: { code: "NOT_PARTY", message: "You are not a party to this settlement" },
    };
  }

  if (amount > settlement.remainingAmount) {
    return {
      data: null,
      error: { code: "AMOUNT_EXCEEDS_REMAINING", message: "Amount exceeds remaining balance" },
    };
  }

  const isAutoConfirmed = isCreditor;
  const paymentStatus = isAutoConfirmed
    ? PAYMENT_STATUSES.CONFIRMED
    : PAYMENT_STATUSES.PAYMENT_SUBMITTED;

  const payment = await repos.paymentRepo.create({
    settlementId,
    amount,
    method,
    status: paymentStatus,
    submittedBy: membership.id,
    note: note ?? null,
    confirmedAt: isAutoConfirmed ? new Date() : null,
  });

  if (isAutoConfirmed) {
    const newRemaining = settlement.remainingAmount - amount;
    const newStatus =
      newRemaining === 0 ? SETTLEMENT_STATUSES.SETTLED : SETTLEMENT_STATUSES.PARTIALLY_PAID;
    await repos.settlementRepo.updateRemainingAmount(
      settlementId,
      newRemaining,
      newStatus,
      newRemaining === 0 ? new Date() : undefined,
    );
  }

  return { data: payment, error: null };
}
