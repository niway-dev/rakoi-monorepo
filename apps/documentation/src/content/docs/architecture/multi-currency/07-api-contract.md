---
title: "Multi-currency — 07 — API Contract (Phases 1–3)"
---

> Breaking changes in `/api/v1` without a new version: mobile does not consume balances in production yet → **breaking now is free, breaking later is not.**

## Shared Zod schemas (`api-contract`)

```ts
import { SUPPORTED_CURRENCIES } from '@rakoi/domain';

export const currencyCodeSchema = z.enum(SUPPORTED_CURRENCIES);   // D13: closed enum

export const moneySchema = z.object({
  amountMinor: z.number().int().safe(),   // .safe() → isSafeInteger
  currency: currencyCodeSchema,
});

export const rateStringSchema = z.string().regex(/^\d+\.\d{1,8}$/)
  .refine(s => parseFloat(s) > 0, 'rate must be positive');
```

## Changes by contract

### `groups` (19 endpoints)

| Endpoint                      | Change                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `getBalances`                 | **New shape** (doc 04): array per currency + optional `?consolidate=XXX` → `consolidated` block with `asOfRateDate` |
| `create`                      | + `baseCurrency` (default `'PEN'`)                                                                                  |
| `update`                      | + `baseCurrency` editable (D7)                                                                                      |
| rest (invites, pin, members…) | Unchanged                                                                                                           |

### `expenses` (within groups, 3 use-cases)

| Endpoint | Change                                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `create` | `currencyCode` **required**, validated against the enum. Splits in minor units of that currency                                         |
| `update` | Same + rule **D14**: changing currency → 409 with code `CURRENCY_LOCKED_BY_SETTLEMENTS` if there are later settlements in that currency |
| `delete` | Response includes `warning?: 'SETTLEMENTS_AFTER_EXPENSE'` when applicable (doc 09)                                                      |

### `payments` / settlements (3+4)

| Endpoint                   | Change                                                                                                                                                                                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settlements.create`       | + `fromCurrency`, `toCurrency`, `rate?` (rateString), `amountFromMinor`, `amountToMinor`. Same-currency: `rate` omitted, `amountFrom == amountTo`. Cross: all three present; server validates coherence `amountTo ≈ convert(amountFrom, rate)` with rounding tolerance ±1 minor unit of the destination exponent |
| `payments.create`          | Amount + explicit `currency` (= settlement's `toCurrency`)                                                                                                                                                                                                                                                       |
| `payments.confirm/dispute` | No shape changes; dispute reverses the `fromCurrency` reduction (server-side). A cross settlement reduces the debt only in `fromCurrency`; the `toCurrency` amount and rate are metadata                                                                                                                         |

### `wallet` (14 endpoints)

- `bills.*`: + `currencyCode` in create/update/response.
- `dashboard`: totals **grouped by currency** (array, not scalar).
- `ledger entries` / `billing periods` / `pending cards`: `currencyCode` in responses (inherited from the bill).

### `recurring` (5)

- `config.create/update`: + `currencyCode`.
- Period generation: inherits; no additional contract change.

### `friends` (6) / `notifications` (5)

- No structural shape changes. Notifications: amounts in notification payloads become `{ amountMinor, currency }` — the text is formatted client-side with `formatMoney` (correct i18n per recipient's locale).

### `sharing` (3)

- `ShareSummary` per currency (D12): `debts: Array<{ from, to, amountMinor, currency }>`. No consolidated view on the public page.

### New contract: `rates` (1)

```
GET rates.latest → { base: 'USD', rates: [{ quote, rate, rateDate, source }], fetchedAt }
```

## New errors (catalog)

| Code                                  | When                                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| `CURRENCY_NOT_SUPPORTED`              | currency outside the enum (422)                                                         |
| `CURRENCY_MISMATCH`                   | operation between different currencies where it does not apply (422)                    |
| `CURRENCY_LOCKED_BY_SETTLEMENTS`      | D14 in expense.update (409)                                                             |
| `RATE_NOT_FOUND`                      | prefill without coverage for the pair (404 in rates; in settlement → allow manual rate) |
| `SETTLEMENT_AMOUNT_RATE_INCONSISTENT` | amountTo does not match amountFrom×rate ± tolerance (422)                               |

### Settlement currency before Phase 3 (Phases 1–2)

`settlements.create` has no currency fields until Phase 3. The rule the code implements:

- A settlement created without `fromCurrency` is stored with `from_currency = NULL`, which **means the group currency** (`groups.currency_code`). The balance engine books its payments as `fromCurrency ?? group currency`.
- So in Phases 1–2 only debts in the group currency can be settled. Debts in other currencies appear in the per-currency balances but stay open until Phase 3; the UI must not offer to settle them before then.
- From Phase 3 the fields are additive and optional: omit them all for the legacy path (group currency); send `fromCurrency` alone (or with `toCurrency == fromCurrency`) to settle a debt in that currency; send `toCurrency` ≠ `fromCurrency` plus `rate` for a cross settlement. `toCurrency` without `fromCurrency` is rejected. The server checks that `fromCurrency` is a currency the pair owes in and that the amount does not exceed the open balance in it, and reuses an open settlement only when it is in the same `fromCurrency`.

## Deployment order

1. **Phase 1:** new `groups.getBalances` + expenses with currency → deploy API + web together (same monorepo release; the SPA consumes the new shape immediately).
2. **Phase 2:** `rates.latest` (additive, breaks nothing).
3. **Phase 3:** settlements in any currency + cross settlements (additive over the contract: new optional fields; omitted = group currency, see above).
4. Mobile adopts the contract in Phase 5 (it will already be stable).
