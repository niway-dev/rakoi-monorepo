import { eq, and, sql, gte, lt, desc, asc, isNull, inArray } from "drizzle-orm";
import type { ILedgerEntryRepository } from "@rakoi/domain/repositories";
import type { LedgerEntry } from "@rakoi/domain/types";
import { LEDGER_ENTRY_STATUS } from "@rakoi/domain/constants";
import { ledgerEntryTable } from "../schema";
import type { DatabaseClient } from "../client";

type DbLedgerEntry = typeof ledgerEntryTable.$inferSelect;

function toEntity(row: DbLedgerEntry): LedgerEntry {
  return row as unknown as LedgerEntry;
}

export function utcMonthBounds(month: string): { start: Date; end: Date } {
  const [year, mon] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(year!, mon! - 1, 1)),
    end: new Date(Date.UTC(year!, mon!, 1)),
  };
}

export class LedgerEntryRepository implements ILedgerEntryRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: Parameters<ILedgerEntryRepository["create"]>[0]) {
    const [entry] = await this.db
      .insert(ledgerEntryTable)
      .values({
        userId: data.userId,
        type: data.type,
        amount: data.amount,
        currency: data.currency,
        category: data.category,
        description: data.description,
        date: data.date,
        receiptUrl: data.receiptUrl ?? null,
        note: data.note ?? null,
        source: data.source,
        sourceId: data.sourceId ?? null,
        syncStatus: data.syncStatus,
        status: data.status,
        confirmedAt: data.confirmedAt ?? null,
      })
      .returning();
    if (!entry) throw new Error("Failed to create ledger entry");
    return toEntity(entry);
  }

  async findById(id: string) {
    const [entry] = await this.db
      .select()
      .from(ledgerEntryTable)
      .where(and(eq(ledgerEntryTable.id, id), isNull(ledgerEntryTable.deletedAt)))
      .limit(1);
    return entry ? toEntity(entry) : null;
  }

  async findByUserId(
    userId: string,
    opts?: { month?: string; limit?: number; offset?: number; status?: string },
  ) {
    const conditions = [eq(ledgerEntryTable.userId, userId), isNull(ledgerEntryTable.deletedAt)];

    if (opts?.month) {
      const [year, mon] = opts.month.split("-").map(Number);
      const start = new Date(year!, mon! - 1, 1);
      const end = new Date(year!, mon!, 1);
      conditions.push(gte(ledgerEntryTable.date, start));
      conditions.push(lt(ledgerEntryTable.date, end));
    }

    if (opts?.status !== undefined) {
      conditions.push(eq(ledgerEntryTable.status, opts.status));
    }

    let query = this.db
      .select()
      .from(ledgerEntryTable)
      .where(and(...conditions))
      .orderBy(desc(ledgerEntryTable.date));

    if (opts?.limit !== undefined) query = query.limit(opts.limit) as typeof query;
    if (opts?.offset !== undefined) query = query.offset(opts.offset) as typeof query;

    const rows = await query;
    return rows.map(toEntity);
  }

  async findBySourceId(sourceId: string) {
    const rows = await this.db
      .select()
      .from(ledgerEntryTable)
      .where(and(eq(ledgerEntryTable.sourceId, sourceId), isNull(ledgerEntryTable.deletedAt)));
    return rows.map(toEntity);
  }

  async update(id: string, data: Parameters<ILedgerEntryRepository["update"]>[1]) {
    const [entry] = await this.db
      .update(ledgerEntryTable)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(ledgerEntryTable.id, id))
      .returning();
    if (!entry) throw new Error("Ledger entry not found");
    return toEntity(entry);
  }

  async markOutOfSyncBySourceId(sourceId: string) {
    await this.db
      .update(ledgerEntryTable)
      .set({ syncStatus: "out_of_sync", updatedAt: new Date() })
      .where(
        and(eq(ledgerEntryTable.sourceId, sourceId), eq(ledgerEntryTable.syncStatus, "synced")),
      );
  }

  async getMonthlySummary(userId: string, month: string) {
    const [year, mon] = month.split("-").map(Number);
    const start = new Date(year!, mon! - 1, 1);
    const end = new Date(year!, mon!, 1);

    const [row] = await this.db
      .select({
        totalIn:
          sql<number>`COALESCE(sum(case when ${ledgerEntryTable.type} = 'income' then ${ledgerEntryTable.amount} else 0 end), 0)`.mapWith(
            Number,
          ),
        totalOut:
          sql<number>`COALESCE(sum(case when ${ledgerEntryTable.type} = 'expense' then ${ledgerEntryTable.amount} else 0 end), 0)`.mapWith(
            Number,
          ),
      })
      .from(ledgerEntryTable)
      .where(
        and(
          eq(ledgerEntryTable.userId, userId),
          eq(ledgerEntryTable.status, "confirmed"),
          isNull(ledgerEntryTable.deletedAt),
          gte(ledgerEntryTable.date, start),
          lt(ledgerEntryTable.date, end),
        ),
      );

    return { totalIn: row?.totalIn ?? 0, totalOut: row?.totalOut ?? 0 };
  }

  async getMonthlySummaryByCurrency(userId: string, month: string) {
    const { start, end } = utcMonthBounds(month);

    const rows = await this.db
      .select({
        currency: ledgerEntryTable.currency,
        totalIn:
          sql<number>`COALESCE(sum(case when ${ledgerEntryTable.type} = 'income' then ${ledgerEntryTable.amount} else 0 end), 0)`.mapWith(
            Number,
          ),
        totalOut:
          sql<number>`COALESCE(sum(case when ${ledgerEntryTable.type} = 'expense' then ${ledgerEntryTable.amount} else 0 end), 0)`.mapWith(
            Number,
          ),
      })
      .from(ledgerEntryTable)
      .where(
        and(
          eq(ledgerEntryTable.userId, userId),
          eq(ledgerEntryTable.status, "confirmed"),
          isNull(ledgerEntryTable.deletedAt),
          gte(ledgerEntryTable.date, start),
          lt(ledgerEntryTable.date, end),
        ),
      )
      .groupBy(ledgerEntryTable.currency)
      .orderBy(asc(ledgerEntryTable.currency));

    return rows;
  }

  async deleteLedgerEntry(id: string, userId: string): Promise<void> {
    await this.db
      .delete(ledgerEntryTable)
      .where(and(eq(ledgerEntryTable.id, id), eq(ledgerEntryTable.userId, userId)));
  }

  async resetLedgerEntryToPending(id: string, userId: string): Promise<void> {
    await this.db
      .update(ledgerEntryTable)
      .set({
        status: LEDGER_ENTRY_STATUS.PENDING,
        confirmedAt: null,
        updatedAt: new Date(),
      })
      .where(and(eq(ledgerEntryTable.id, id), eq(ledgerEntryTable.userId, userId)));
  }

  async softDeletePendingEntriesForBillEntries(billEntryIds: string[]): Promise<void> {
    if (billEntryIds.length === 0) return;
    await this.db
      .update(ledgerEntryTable)
      .set({ deletedAt: new Date() })
      .where(
        and(
          inArray(ledgerEntryTable.sourceId, billEntryIds),
          inArray(ledgerEntryTable.status, ["pending", "skipped"]),
        ),
      );
  }
}
