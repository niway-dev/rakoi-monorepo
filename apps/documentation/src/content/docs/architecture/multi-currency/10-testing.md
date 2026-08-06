---
title: "Multi-currency — 10 — Testing"
---

> Current suite: application 33 · web 59 · api 10 · domain 5 · i18n 3 · infra-email 3. This doc lists what is new + regressions per phase.

## Phase 0 — Money (domain + i18n)

| Test              | Cases                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| Money ops         | add/sub same currency ✓; cross → `CurrencyMismatchError`; negate/isZero/compare                                       |
| Formatting matrix | {PEN, JPY, CLP} × {es-PE, en-US}: symbol, separators, correct decimals (JPY/CLP without decimals)                     |
| Parsing           | "12.50"+PEN→1250 · "1200"+JPY→1200 · "12.5"+JPY→error · "12.505"+PEN→error · "," separator normalized · isSafeInteger |

## Phase 1 — Engine

| Test                     | Cases                                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| **Migration regression** | Single-currency backfill: identical balances pre/post migration (golden over a real group fixture)              |
| Splits largest-remainder | even × {2,3,7 people} × {PEN, JPY}; by-amounts with Σ validation; extras + even on the remainder                |
| Splits (property tests)  | ∀(total,n): Σ parts == total; max−min ≤ 1; determinism (same input+order → same output)                         |
| Multi balances           | Group with 2 and 3 currencies; member at 0 in one and debtor in another; invariant Σ balances == 0 per currency |
| Greedy                   | Per-currency isolation (never suggests cross); labeled output                                                   |
| Member leaving           | Blocked with a debt in any currency; message enumerates currencies                                              |
| D14                      | expense.update of currency: blocked with later settlements (409), allowed without them                          |
| API shape                | new getBalances; ?consolidate omitted → no consolidated block                                                   |

## Phase 2 — Rates

| Test           | Cases                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Repo forDate   | Exact date ✓; weekend → fallback to the prior one with real rateDate; no data → RateNotFoundError            |
| Provider parse | Happy response; missing pairs → complete with fallback; corrupt response (rate 0, >50% jump) → discard + log |
| Cron           | Idempotent upsert (unique pair+date); KV written with the full set                                           |
| Staleness      | latestFor returns visible rateDate; degradation over N days without fetch                                    |

## Phase 3 — Cross settlements

| Test                            | Cases                                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Same-currency regression**    | Full current suite with NULL rate — zero behavior changes                                                                                                                                  |
| Conversion (golden)             | 10000 JPY→PEN @0.02465 = 24650 · 150 PEN→JPY @40.568 = 61 · 1 JPY→PEN = 2 (half-even) · exponents 0↔2↔3                                                                                    |
| Banker's rounding               | Exact .5 boundaries → nearest even; no cumulative bias in a batch                                                                                                                          |
| BigInt path                     | No floats in the persisted result; isSafeInteger validated                                                                                                                                 |
| Cross-rate pivot                | PEN→JPY derived from USD→JPY / USD→PEN; effective rate of the pair stored                                                                                                                  |
| Single-entry (2026-08-04 model) | The cross payment reduces ONLY the `fromCurrency` debt; the `toCurrency` balance intact (no phantom debt); partial reduces by confirmed `amountFromMinor`; dispute reverses that reduction |
| Partial                         | Settles 4000 of 10000 JPY; derived PEN amount; correct remaining debt                                                                                                                      |
| Manual rate                     | User edits rate → rateSource='manual'; edits both amounts → effective rate recomputed and stored                                                                                           |
| Freezing                        | New rates from the cron do not alter past settlements (assert over a fixture with dates)                                                                                                   |
| API coherence                   | amountTo vs convert(amountFrom, rate) ± 1 minor unit → 422 outside tolerance                                                                                                               |

## Phase 4 — Web

| Test         | Cases                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| Fixtures     | Update the 59 files to the new balances shape                                            |
| Form         | Picker default = baseCurrency; JPY rejects decimals live; D14 error rendered             |
| Balances     | Rows per currency; "≈" toggle with rateDate; currency without a rate omitted with a note |
| Cross settle | Full flow with prefill, rate editing, confirmation summary, partial                      |
| Share-page   | Per currency, no rates                                                                   |
| i18n         | MoneyText in es/en, JPY without decimals                                                 |

## Phase 5 — Mobile

| Test             | Cases                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- |
| SQLite migration | New columns; existing data intact                                                            |
| Offline splits   | Same result as the server (cross-platform determinism — shared golden across suites)         |
| Rate cache       | Refresh with network; staleness badge offline; cross settle with a manual rate without cache |
| Sync             | currencyCode travels; cross settlement syncs with a frozen rate without server recomputation |

## E2E (critical smoke)

```
PEN group → S/90 expense among 3 → ¥3,000 expense among 3
→ balances: each debtor owes S/30 and ¥1,000 (except the payer)
→ same-currency settle S/30 → PEN balance partially settled
→ cross settle: settle ¥1,000 paying in PEN with an edited rate
→ balances JPY = 0 for that pair; PEN balance intact (the payment creates no debt in PEN)
→ share-page shows the remainder per currency
```

## Shared golden web/mobile/api

A versioned JSON fixtures file (in `api-contract` or its own package) with splits and conversions cases + expected results → the three surfaces consume it. Guarantees cross-platform determinism (critical for offline sync).
