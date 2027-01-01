import { text, timestamp, numeric, date, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createTable } from "../utils/table-creator";

/**
 * Exchange rates (doc 03/06). USD-pivot: only `USD → X` pairs are stored; any
 * cross-rate is derived (PEN→JPY = USD→JPY / USD→PEN). `rate` is numeric (never
 * float) — the conversion arithmetic scales it to integers (doc 05). This table
 * is a convenience service: if empty/stale, the exact per-currency ledger still
 * works offline (D1).
 */
export const exchangeRateTable = createTable(
  "exchange_rate",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    baseCurrency: text("base_currency").notNull(), // 'USD' pivot for now
    quoteCurrency: text("quote_currency").notNull(),
    rate: numeric("rate", { precision: 18, scale: 8 }).notNull(),
    rateDate: date("rate_date").notNull(), // date of the rate, not the fetch
    fetchedAt: timestamp("fetched_at").notNull(),
    source: text("source").notNull(), // 'exchangerate_host' | 'frankfurter' | 'manual'
  },
  (table) => [
    uniqueIndex("exchangeRate_pair_date_uq").on(
      table.baseCurrency,
      table.quoteCurrency,
      table.rateDate,
    ),
    index("exchangeRate_lookup_idx").on(table.quoteCurrency, table.rateDate),
  ],
);
