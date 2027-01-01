import { eq, desc, and, ne, isNull, sql } from "drizzle-orm";
import type { ISettlementRepository } from "@rakoi/domain/repositories";
import { groupTable, settlementTable } from "../schema";
import type { DatabaseClient } from "../client";

export class SettlementRepository implements ISettlementRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    groupId: string;
    debtorId: string;
    creditorId: string;
    originalAmount: number;
    remainingAmount: number;
    status?: string;
    fromCurrency?: string | null;
    toCurrency?: string | null;
    rate?: string | null;
    rateSource?: string | null;
    toAmount?: number | null;
  }) {
    const [settlement] = await this.db
      .insert(settlementTable)
      .values({
        groupId: data.groupId,
        debtorId: data.debtorId,
        creditorId: data.creditorId,
        originalAmount: data.originalAmount,
        remainingAmount: data.remainingAmount,
        status: data.status ?? "pending",
        fromCurrency: data.fromCurrency ?? null,
        toCurrency: data.toCurrency ?? null,
        rate: data.rate ?? null,
        rateSource: data.rateSource ?? null,
        toAmount: data.toAmount ?? null,
      })
      .returning();
    if (!settlement) throw new Error("Failed to create settlement");
    return settlement;
  }

  async findById(settlementId: string) {
    const [settlement] = await this.db
      .select()
      .from(settlementTable)
      .where(eq(settlementTable.id, settlementId));
    return settlement ?? null;
  }

  async findByGroupId(groupId: string) {
    return this.db
      .select()
      .from(settlementTable)
      .where(eq(settlementTable.groupId, groupId))
      .orderBy(desc(settlementTable.createdAt));
  }

  async findOpenByPair(
    groupId: string,
    debtorId: string,
    creditorId: string,
    fromCurrency: string | null,
  ) {
    // Legacy rows (from_currency NULL) are in the group currency; `null` asks
    // for the group currency. Compare the effective currency on both sides.
    const groupCurrency = sql`(select ${groupTable.currencyCode} from ${groupTable} where ${groupTable.id} = ${groupId})`;
    const wanted = fromCurrency === null ? groupCurrency : sql`${fromCurrency}`;
    const [settlement] = await this.db
      .select()
      .from(settlementTable)
      .where(
        and(
          eq(settlementTable.groupId, groupId),
          eq(settlementTable.debtorId, debtorId),
          eq(settlementTable.creditorId, creditorId),
          ne(settlementTable.status, "settled"),
          isNull(settlementTable.deletedAt),
          sql`coalesce(${settlementTable.fromCurrency}, ${groupCurrency}) = ${wanted}`,
          // Cross settlements match one payment each and are never reused by
          // same-currency flows.
          sql`NOT (${settlementTable.fromCurrency} IS NOT NULL AND ${settlementTable.toCurrency} IS NOT NULL AND ${settlementTable.fromCurrency} <> ${settlementTable.toCurrency})`,
        ),
      )
      .orderBy(desc(settlementTable.createdAt))
      .limit(1);
    return settlement ?? null;
  }

  async updateStatus(settlementId: string, status: string) {
    await this.db
      .update(settlementTable)
      .set({ status })
      .where(eq(settlementTable.id, settlementId));
  }

  async updateRemainingAmount(
    settlementId: string,
    remainingAmount: number,
    status: string,
    resolvedAt?: Date,
  ) {
    await this.db
      .update(settlementTable)
      .set({
        remainingAmount,
        status,
        ...(resolvedAt ? { resolvedAt } : {}),
      })
      .where(eq(settlementTable.id, settlementId));
  }

  async softDelete(settlementId: string) {
    await this.db
      .update(settlementTable)
      .set({ deletedAt: new Date() })
      .where(eq(settlementTable.id, settlementId));
  }
}
