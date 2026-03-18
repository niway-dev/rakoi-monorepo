import type { Payment } from "../types/entities";

export interface IPaymentRepository {
  create(data: {
    settlementId: string;
    amount: number;
    method: string;
    status: string;
    submittedBy: string;
    note?: string | null;
    confirmedAt?: Date | null;
  }): Promise<Payment>;
  findById(paymentId: string): Promise<Payment | null>;
  findBySettlementId(settlementId: string): Promise<Payment[]>;
  updateStatus(
    paymentId: string,
    status: string,
    extra?: { confirmedAt?: Date; disputedAt?: Date; disputeReason?: string },
  ): Promise<void>;
  findPendingForCreditor(creditorMemberId: string): Promise<
    {
      payment: Payment;
      settlementId: string;
      groupId: string;
    }[]
  >;
}
