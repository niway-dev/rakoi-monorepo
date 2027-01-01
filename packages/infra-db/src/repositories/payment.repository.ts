import { eq, desc, and, inArray, isNull, sql } from "drizzle-orm";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import type { IPaymentRepository } from "@rakoi/domain/repositories";
import { paymentTable, settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class PaymentRepository implements IPaymentRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    settlementId: string;
    amount: number;
    method: string;
    status: string;
    submittedBy: string;
    note?: string | null;
    confirmedAt?: Date | null;
  }) {
    const [payment] = await this.db
      .insert(paymentTable)
      .values({
        settlementId: data.settlementId,
        amount: data.amount,
        method: data.method,
        status: data.status,
        submittedBy: data.submittedBy,
        note: data.note ?? null,
        confirmedAt: data.confirmedAt ?? null,
      })
      .returning();
    if (!payment) throw new Error("Failed to create payment");
    return payment;
  }

  async findById(paymentId: string) {
    const [payment] = await this.db
      .select()
      .from(paymentTable)
      .where(eq(paymentTable.id, paymentId));
    return payment ?? null;
  }

  async findBySettlementId(settlementId: string) {
    return this.db
      .select()
      .from(paymentTable)
      .where(eq(paymentTable.settlementId, settlementId))
      .orderBy(desc(paymentTable.createdAt));
  }

  async updateStatus(
    paymentId: string,
    status: string,
    extra?: { confirmedAt?: Date; disputedAt?: Date; disputeReason?: string },
  ) {
    await this.db
      .update(paymentTable)
      .set({
        status,
        ...(extra?.confirmedAt ? { confirmedAt: extra.confirmedAt } : {}),
        ...(extra?.disputedAt ? { disputedAt: extra.disputedAt } : {}),
        ...(extra?.disputeReason !== undefined ? { disputeReason: extra.disputeReason } : {}),
      })
      .where(eq(paymentTable.id, paymentId));
  }

  async countAwaitingConfirmation(creditorMemberIds: string[]) {
    if (creditorMemberIds.length === 0) return 0;
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(paymentTable)
      .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
      .where(
        and(
          inArray(settlementTable.creditorId, creditorMemberIds),
          isNull(settlementTable.deletedAt),
          eq(paymentTable.status, PAYMENT_STATUSES.PAYMENT_SUBMITTED),
        ),
      );
    return row?.count ?? 0;
  }

  async findPendingForCreditor(creditorMemberId: string) {
    const rows = await this.db
      .select({
        payment: paymentTable,
        settlementId: settlementTable.id,
        groupId: settlementTable.groupId,
      })
      .from(paymentTable)
      .innerJoin(settlementTable, eq(paymentTable.settlementId, settlementTable.id))
      .where(
        and(
          eq(settlementTable.creditorId, creditorMemberId),
          eq(paymentTable.status, "payment_submitted"),
        ),
      )
      .orderBy(desc(paymentTable.createdAt));

    return rows.map((r) => ({
      payment: r.payment,
      settlementId: r.settlementId,
      groupId: r.groupId,
    }));
  }
}
