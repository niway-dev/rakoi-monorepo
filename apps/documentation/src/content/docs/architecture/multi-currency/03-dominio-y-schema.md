---
title: "Multi-moneda — 03 — Dominio y Schema (Fases 1–2)"
---

## Entidades: 16 → 17

### Nueva: `ExchangeRate`

```ts
interface ExchangeRate {
  id: string;
  baseCurrency: CurrencyCode;   // siempre 'USD' por ahora (pivote)
  quoteCurrency: CurrencyCode;  // ej. PEN
  rate: string;                 // decimal como STRING, ej. "3.75420000" — NO float
  rateDate: string;             // YYYY-MM-DD — fecha del rate, no del fetch
  fetchedAt: Date;
  source: 'exchangerate_host' | 'frankfurter' | 'manual';
}
```

**Por qué pivote USD:** se guardan solo pares `USD → X`. Cualquier cross-rate se deriva:
`PEN→JPY = (USD→JPY) / (USD→PEN)`. Menos filas, cobertura completa con N monedas en vez de N².

**Por qué `rate` como string:** el rate es dato, no cálculo. La aritmética de conversión (doc 05) lo escala a entero; `parseFloat` jamás toca el camino del dinero persistido.

### Modificadas

| Entidad                                                    | Cambio                                                                | Nota                                                                                                            |
| ---------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Group`                                                    | `baseCurrency: CurrencyCode` formalizado                              | Editable (D7). Solo afecta defaults del picker y moneda del consolidado                                         |
| `Expense`                                                  | `currencyCode` ya existe → el motor **deja de ignorarlo**             | Validado contra enum (D13). Edición de moneda: regla D14 (doc 09)                                               |
| `MemberBalance`                                            | Escalar → compuesto: clave lógica `(groupId, memberId, currencyCode)` | Es proyección del ledger, no tabla nueva necesariamente (ver doc 04)                                            |
| `Settlement`                                               | + `fromCurrency`, `toCurrency`, `rate?: string`, `rateSource?`        | `rate NULL` = same-currency (implícito 1)                                                                       |
| `Payment`                                                  | Monto en `toCurrency` (la moneda en que se paga)                      | Hereda monedas del settlement                                                                                   |
| `LedgerEntry`                                              | + `currencyCode` obligatorio                                          | Settlement cross genera **dos** entries (doc 05)                                                                |
| `RecurringBill`                                            | + `currencyCode`                                                      | Netflix en USD, alquiler en PEN                                                                                 |
| `RecurringBillEntry` / `BillingPeriod` / `PendingBillCard` | Heredan `currencyCode` del bill padre                                 | Sin campo propio si la relación lo resuelve; evaluar denormalizar en `BillingPeriod` para queries del dashboard |
| `ShareSummary`                                             | Estructura por moneda                                                 | D12: share-page separada                                                                                        |

## Schema Drizzle (`infra-db`)

### Tabla nueva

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

### Migraciones sobre tablas existentes

```sql
-- groups
ALTER TABLE groups ADD COLUMN base_currency text NOT NULL DEFAULT 'PEN';
-- backfill: base_currency = la moneda actual de facto del grupo

-- settlements
ALTER TABLE settlements
  ADD COLUMN from_currency text,       -- backfill = moneda del grupo, luego NOT NULL
  ADD COLUMN to_currency text,         -- backfill = moneda del grupo, luego NOT NULL
  ADD COLUMN rate numeric(18,8),       -- NULL = same-currency
  ADD COLUMN rate_source text;

-- ledger_entries
ALTER TABLE ledger_entries ADD COLUMN currency_code text;
-- backfill = moneda del grupo, luego NOT NULL

-- recurring_bills
ALTER TABLE recurring_bills ADD COLUMN currency_code text;
-- backfill = moneda del grupo, luego NOT NULL

-- expenses.currency_code ya existe → solo NOT NULL + backfill de NULLs si hay
```

**Patrón de migración segura (Neon):** add nullable → backfill → set NOT NULL, en migraciones separadas si el deploy es rolling.

### Backfill

Grupos existentes son mono-moneda de facto → cada tabla se backfillea con la moneda del grupo. Resultado post-migración:

- Todo grupo viejo tiene un ledger de exactamente 1 moneda.
- `get-group-balances` devuelve un array de 1 elemento por miembro → **balances idénticos a pre-migración** (test de regresión obligatorio, doc 10).
- Cero cambios visibles hasta que alguien registra un gasto en otra divisa.

## Mobile (SQLite local, Fase 5)

Replicar las mismas columnas en el schema Drizzle local:

- `expenses.currency_code`, `ledger_entries.currency_code`, `settlements.{from,to,rate,rate_source}`, `groups.base_currency`, `recurring_bills.currency_code`.
- Tabla local `cached_rates` (mismo shape que `exchange_rates`) para el consolidado offline (doc 06 §offline).
- El sync no necesita lógica nueva: `currencyCode` viaja como cualquier campo.
