import { and, desc, eq, lte } from "drizzle-orm";
import type { ExchangeRate } from "@rakoi/domain/types";
import type { IExchangeRateRepository } from "@rakoi/domain/repositories";
import { exchangeRateTable } from "../schema";
import type { DatabaseClient } from "../client";

const DEFAULT_BASE = "USD";

type Row = typeof exchangeRateTable.$inferSelect;

function toEntity(row: Row): ExchangeRate {
  return {
    id: row.id,
    baseCurrency: row.baseCurrency,
    quoteCurrency: row.quoteCurrency,
    rate: row.rate, // numeric → string (drizzle keeps decimals as string)
    rateDate: row.rateDate,
    fetchedAt: row.fetchedAt,
    source: row.source,
  };
}

export class ExchangeRateRepository implements IExchangeRateRepository {
  constructor(private db: DatabaseClient) {}

  async getLatest(
    quoteCurrency: string,
    baseCurrency = DEFAULT_BASE,
  ): Promise<ExchangeRate | null> {
    const rows = await this.db
      .select()
      .from(exchangeRateTable)
      .where(
        and(
          eq(exchangeRateTable.baseCurrency, baseCurrency),
          eq(exchangeRateTable.quoteCurrency, quoteCurrency),
        ),
      )
      .orderBy(desc(exchangeRateTable.rateDate))
      .limit(1);
    return rows[0] ? toEntity(rows[0]) : null;
  }

  async getLatestAll(baseCurrency = DEFAULT_BASE): Promise<ExchangeRate[]> {
    // Most recent row per quote currency (DISTINCT ON quote, ordered by date desc).
    const rows = await this.db
      .selectDistinctOn([exchangeRateTable.quoteCurrency])
      .from(exchangeRateTable)
      .where(eq(exchangeRateTable.baseCurrency, baseCurrency))
      .orderBy(exchangeRateTable.quoteCurrency, desc(exchangeRateTable.rateDate));
    return rows.map(toEntity);
  }

  async getForDate(
    quoteCurrency: string,
    rateDate: string,
    baseCurrency = DEFAULT_BASE,
  ): Promise<ExchangeRate | null> {
    // Fallback: the most recent rate on/before the requested date (weekend/holiday gap).
    const rows = await this.db
      .select()
      .from(exchangeRateTable)
      .where(
        and(
          eq(exchangeRateTable.baseCurrency, baseCurrency),
          eq(exchangeRateTable.quoteCurrency, quoteCurrency),
          lte(exchangeRateTable.rateDate, rateDate),
        ),
      )
      .orderBy(desc(exchangeRateTable.rateDate))
      .limit(1);
    return rows[0] ? toEntity(rows[0]) : null;
  }

  async upsertMany(
    rates: ReadonlyArray<Omit<ExchangeRate, "id">>,
  ): Promise<{ inserted: number; updated: number }> {
    if (rates.length === 0) return { inserted: 0, updated: 0 };
    let affected = 0;
    for (const r of rates) {
      await this.db
        .insert(exchangeRateTable)
        .values({
          baseCurrency: r.baseCurrency,
          quoteCurrency: r.quoteCurrency,
          rate: r.rate,
          rateDate: r.rateDate,
          fetchedAt: r.fetchedAt,
          source: r.source,
        })
        .onConflictDoUpdate({
          target: [
            exchangeRateTable.baseCurrency,
            exchangeRateTable.quoteCurrency,
            exchangeRateTable.rateDate,
          ],
          set: { rate: r.rate, fetchedAt: r.fetchedAt, source: r.source },
        });
      affected += 1;
    }
    // Neon http driver doesn't distinguish insert vs update per row here; report total.
    return { inserted: affected, updated: 0 };
  }
}
