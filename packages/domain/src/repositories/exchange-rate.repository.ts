import type { ExchangeRate } from "../types/entities";

/**
 * Reads/writes stored exchange rates (doc 06). Convenience layer: the balance
 * engine never depends on it (D1). `forDate` falls back to the most recent rate
 * on/before the requested date (weekend/holiday gap) — see doc 06.
 */
export interface IExchangeRateRepository {
  /** Latest rate for a quote currency against the pivot base (default 'USD'). */
  getLatest(quoteCurrency: string, baseCurrency?: string): Promise<ExchangeRate | null>;
  /** Latest rate for every quote currency (for `rates.latest` + KV cache). */
  getLatestAll(baseCurrency?: string): Promise<ExchangeRate[]>;
  /** Rate on/before `rateDate` (YYYY-MM-DD) for a quote currency. */
  getForDate(
    quoteCurrency: string,
    rateDate: string,
    baseCurrency?: string,
  ): Promise<ExchangeRate | null>;
  /** Idempotent upsert of a batch of rates (unique by base+quote+date). */
  upsertMany(
    rates: ReadonlyArray<Omit<ExchangeRate, "id">>,
  ): Promise<{ inserted: number; updated: number }>;
}
