---
title: "Multi-currency — 06 — Rates: infrastructure (Phase 2)"
---

> Rates are a convenience service. If they go down, the app keeps working: the exact ledger doesn't need them (D1).

## Architecture

```
[Daily Cron Worker] → fetch provider → upsert Neon (exchange_rates) → write KV (rates:latest)
[Hot reads]         → KV hit → response
                    → KV miss → Neon → repopulate KV
```

## Port (package `domain`)

```ts
interface ExchangeRateProvider {
  fetchDaily(
    base: 'USD',
    quotes: CurrencyCode[],
  ): Effect<ExchangeRate[], RateFetchError>;
}

interface ExchangeRateRepo {
  latestFor(quote: CurrencyCode): Effect<ExchangeRate, RateNotFoundError>;
  latestAll(): Effect<ExchangeRate[], RateNotFoundError>;   // for rates.latest and KV
  forDate(quote: CurrencyCode, date: string): Effect<ExchangeRate, RateNotFoundError>;
  // forDate with FALLBACK: if there is no exact rate that day (weekend/holiday),
  // return the most recent one PRIOR to that date. The real rateDate travels
  // in the response so the UI can display it.
}
```

## Adapter (package `infra-cloudflare`)

### Providers

| Priority | Provider              | Note                                                                                                                                    |
| -------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Primary  | **exchangerate.host** | Covers PEN and all the LATAM currencies in the enum. Verify current terms/API key                                                       |
| Fallback | **Frankfurter** (ECB) | ⚠️ ECB does not publish PEN → Frankfurter probably only serves majors (USD/EUR/JPY/GBP). **Verify coverage in Phase 2** before assuming |
| Manual   | one-off seed/fix      | `source='manual'`, for emergencies or backfill                                                                                          |

Strategy: try primary; if it fails or pairs are missing, complete with the fallback whatever pairs it covers; log the pairs without coverage.

### Cron (Scheduled Worker)

- Daily, e.g. **06:00 UTC** (after the relevant markets close).
- Fetch `USD → [entire enum]` → upsert into `exchange_rates` (unique per pair+date) → write the full set to KV.
- **KV:** key `rates:latest`, value = JSON of the set, TTL 26h (margin over the daily cycle).
- Retry with backoff within the execution; if everything fails, alert (log level error) and the system stays in "stale rates" mode.

### Degradation

- **Fetch fails for N days:** the consolidated view and prefill use the last available rate, showing `rateDate` ("rate from 08/01"). Nothing is blocked.
- **Pair without coverage:** the consolidated view omits that currency with a warning in the payload; a cross settlement for that pair requires a manual rate.

## Endpoint `rates.latest`

```
GET /api/v1/rates/latest
→ { base: 'USD', rates: [{ quote, rate, rateDate, source }], fetchedAt }
```

- Public for authenticated clients; serves the settlements prefill and the client-side consolidated view if applicable.
- Aggressively cacheable (rates change 1×/day).

## Offline (mobile, Phase 5)

- **Per-currency ledger: 100% functional with no network** — it doesn't need rates. (Core reason for the D1 design.)
- **Consolidated "≈":** uses the local `cached_rates` table (SQLite), refreshed when there is network via `rates.latest`. Staleness badge mandatory: "≈ S/128 · rate from 08/01".
- **Cross settlement offline:** allowed with a cached or manual rate. The rate travels **frozen inside the settlement** when syncing → zero sync conflicts (the server recomputes nothing).

## Security / limits

- The closed enum (D13) limits the fetch to ~10 pairs → one daily call, zero cost.
- Rate `positive()` validated at ingest; anomalous rows (rate 0, >50% day-over-day jump) are logged and discarded from the upsert (protection against corrupt provider responses).
