---
title: "Multi-moneda — 07 — API Contract (Fases 1–3)"
---

> Breaking changes en `/api/v1` sin versionado nuevo: mobile aún no consume balances en producción → **romper ahora es gratis, después no.**

## Schemas Zod compartidos (`api-contract`)

```ts
import { SUPPORTED_CURRENCIES } from '@rakoi/domain';

export const currencyCodeSchema = z.enum(SUPPORTED_CURRENCIES);   // D13: enum cerrado

export const moneySchema = z.object({
  amountMinor: z.number().int().safe(),   // .safe() → isSafeInteger
  currency: currencyCodeSchema,
});

export const rateStringSchema = z.string().regex(/^\d+\.\d{1,8}$/)
  .refine(s => parseFloat(s) > 0, 'rate must be positive');
```

## Cambios por contrato

### `groups` (19 endpoints)

| Endpoint                       | Cambio                                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `getBalances`                  | **Shape nuevo** (doc 04): array por moneda + `?consolidate=XXX` opcional → bloque `consolidated` con `asOfRateDate` |
| `create`                       | + `baseCurrency` (default `'PEN'`)                                                                                  |
| `update`                       | + `baseCurrency` editable (D7)                                                                                      |
| resto (invites, pin, members…) | Sin cambios                                                                                                         |

### `expenses` (dentro de groups, 3 use-cases)

| Endpoint | Cambio                                                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `create` | `currencyCode` **obligatorio**, validado contra enum. Splits en minor units de esa moneda                                           |
| `update` | Ídem + regla **D14**: cambiar moneda → 409 con código `CURRENCY_LOCKED_BY_SETTLEMENTS` si hay settlements posteriores en esa moneda |
| `delete` | Response incluye `warning?: 'SETTLEMENTS_AFTER_EXPENSE'` cuando aplica (doc 09)                                                     |

### `payments` / settlements (3+4)

| Endpoint                   | Cambio                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `settlements.create`       | + `fromCurrency`, `toCurrency`, `rate?` (rateString), `amountFromMinor`, `amountToMinor`. Same-currency: `rate` omitido, `amountFrom == amountTo`. Cross: los tres presentes; server valida coherencia `amountTo ≈ convert(amountFrom, rate)` con tolerancia de redondeo ±1 minor unit del exponente destino |
| `payments.create`          | Monto + `currency` explícita (= `toCurrency` del settlement)                                                                                                                                                                                                                                                 |
| `payments.confirm/dispute` | Sin cambios de shape; dispute revierte doble entry (server-side)                                                                                                                                                                                                                                             |

### `wallet` (14 endpoints)

- `bills.*`: + `currencyCode` en create/update/response.
- `dashboard`: totales **agrupados por moneda** (array, no escalar).
- `ledger entries` / `billing periods` / `pending cards`: `currencyCode` en responses (heredado del bill).

### `recurring` (5)

- `config.create/update`: + `currencyCode`.
- Generación de periodos: hereda; sin cambio de contrato adicional.

### `friends` (6) / `notifications` (5)

- Sin cambios de shape estructurales. Notifications: los montos en payloads de notificación pasan a `{ amountMinor, currency }` — el texto se formatea client-side con `formatMoney` (i18n correcta por locale del receptor).

### `sharing` (3)

- `ShareSummary` por moneda (D12): `debts: Array<{ from, to, amountMinor, currency }>`. Sin consolidado en la página pública.

### Nuevo contrato: `rates` (1)

```
GET rates.latest → { base: 'USD', rates: [{ quote, rate, rateDate, source }], fetchedAt }
```

## Errores nuevos (catálogo)

| Código                                | Cuándo                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| `CURRENCY_NOT_SUPPORTED`              | currency fuera del enum (422)                                                      |
| `CURRENCY_MISMATCH`                   | operación entre monedas distintas donde no aplica (422)                            |
| `CURRENCY_LOCKED_BY_SETTLEMENTS`      | D14 en expense.update (409)                                                        |
| `RATE_NOT_FOUND`                      | prefill sin cobertura del par (404 en rates; en settlement → permitir rate manual) |
| `SETTLEMENT_AMOUNT_RATE_INCONSISTENT` | amountTo no cuadra con amountFrom×rate ± tolerancia (422)                          |

## Orden de despliegue

1. **Fase 1:** `groups.getBalances` nuevo + expenses con moneda → deploy API + web juntos (misma release del monorepo; la SPA consume el shape nuevo de inmediato).
2. **Fase 2:** `rates.latest` (aditivo, no rompe nada).
3. **Fase 3:** settlements cross (aditivo sobre el contrato: campos nuevos opcionales para same-currency).
4. Mobile adopta el contrato en Fase 5 (ya estará estable).
