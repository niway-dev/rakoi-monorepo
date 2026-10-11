---
title: "Multi-currency — 03 — Domain and Schema (Phases 1–2)"
---

## Entities: 16 → 17

### New: `ExchangeRate`

```ts
interface ExchangeRate {
  id: string;
  baseCurrency: CurrencyCode;   // always 'USD' for now (pivot)
  quoteCurrency: CurrencyCode;  // e.g. PEN
  rate: string;                 // decimal as a STRING, e.g. "3.75420000" — NOT float
  rateDate: string;             // YYYY-MM-DD — the rate's date, not the fetch's
  fetchedAt: Date;
  source: 'exchangerate_host' | 'frankfurter' | 'manual';
}
```

**Why a USD pivot:** only `USD → X` pairs are stored. Any cross-rate is derived:
`PEN→JPY = (USD→JPY) / (USD→PEN)`. Fewer rows, full coverage with N currencies instead of N².

**Why `rate` as a string:** the rate is data, not a computation. The conversion arithmetic (doc 05) scales it to an integer; `parseFloat` never touches the path of persisted money.

### Modified

| Entity                                                     | Change                                                              | Note                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `Group`                                                    | `baseCurrency: CurrencyCode` formalized                             | Editable (D7). Only affects picker defaults and the consolidated currency                                                  |
| `Expense`                                                  | `currencyCode` already exists → the engine **stops ignoring it**    | Validated against the enum (D13). Currency editing: rule D14 (doc 09)                                                      |
| `MemberBalance`                                            | Scalar → composite: logical key `(groupId, memberId, currencyCode)` | It's a projection of the ledger, not necessarily a new table (see doc 04)                                                  |
| `Settlement`                                               | + `fromCurrency`, `toCurrency`, `rate?: string`, `rateSource?`      | `rate NULL` = same-currency (implicit 1)                                                                                   |
| `Payment`                                                  | Amount in `toCurrency` (the currency it's paid in)                  | Inherits currencies from the settlement                                                                                    |
| `LedgerEntry`                                              | + `currencyCode` mandatory                                          | A cross settlement reduces the debt only in `fromCurrency` (one entry); `toCurrency` amount and rate are metadata (doc 05) |
| `RecurringBill`                                            | + `currencyCode`                                                    | Netflix in USD, rent in PEN                                                                                                |
| `RecurringBillEntry` / `BillingPeriod` / `PendingBillCard` | Inherit `currencyCode` from the parent bill                         | No own field if the relationship resolves it; consider denormalizing in `BillingPeriod` for dashboard queries              |
| `ShareSummary`                                             | Structured per currency                                             | D12: separated share-page                                                                                                  |

## Drizzle schema (`infra-db`)

### New table

```ts
export const exchangeRates = pgTable('exchange_rates', {
  id: text('id').primaryKey(),
  baseCurrency: text('base_currency').notNull(),   // 'USD'
  quoteCurrency: text('quote_currency').notNull(),
  rate: numeric('rate', { precision: 18, scale: 8 }).notNull(),
  rateDate: date('rate_date').notNull(),
  fetchedAt: timestamp('fetched_at').notNull(),
  source: text('source').notNull(),
}, (t) => [
  uniqueIndex('uq_rate_pair_date').on(t.baseCurrency, t.quoteCurrency, t.rateDate),
  index('ix_rate_lookup').on(t.quoteCurrency, t.rateDate),
]);
```

### Migrations on existing tables

```sql
-- groups
ALTER TABLE groups ADD COLUMN base_currency text NOT NULL DEFAULT 'PEN';
-- backfill: base_currency = the group's de facto current currency

-- settlements
ALTER TABLE settlements
  ADD COLUMN from_currency text,       -- NULL = group currency (Phase 1–2 rule, doc 05); backfill, then NOT NULL
  ADD COLUMN to_currency text,         -- NULL = group currency; backfill, then NOT NULL
  ADD COLUMN rate numeric(18,8),       -- NULL = same-currency
  ADD COLUMN rate_source text;

-- ledger_entries
ALTER TABLE ledger_entries ADD COLUMN currency_code text;
-- backfill = group currency, then NOT NULL

-- recurring_bills
ALTER TABLE recurring_bills ADD COLUMN currency_code text;
-- backfill = group currency, then NOT NULL

-- expenses.currency_code already exists → only NOT NULL + backfill NULLs if any
```

**Safe migration pattern (Neon):** add nullable → backfill → set NOT NULL, in separate migrations if the deploy is rolling.

### Backfill

Existing groups are mono-currency de facto → each table is backfilled with the group's currency. Post-migration result:

- Every old group has a ledger of exactly 1 currency.
- `get-group-balances` returns an array of 1 element per member → **balances identical to pre-migration** (mandatory regression test, doc 10).
- Zero visible changes until someone records an expense in another currency.

## Mobile (local SQLite, Phase 5)

Replicate the same columns in the local Drizzle schema:

- `expenses.currency_code`, `ledger_entries.currency_code`, `settlements.{from,to,rate,rate_source}`, `groups.base_currency`, `recurring_bills.currency_code`.
- Local `cached_rates` table (same shape as `exchange_rates`) for the offline consolidated view (doc 06 §offline).
- Sync needs no new logic: `currencyCode` travels like any other field.
