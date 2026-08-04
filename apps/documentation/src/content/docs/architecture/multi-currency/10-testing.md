---
title: "Multi-moneda — 10 — Testing"
---

> Suite actual: application 33 · web 59 · api 10 · domain 5 · i18n 3 · infra-email 3. Este doc lista lo nuevo + regresiones por fase.

## Fase 0 — Money (domain + i18n)

| Test              | Casos                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Money ops         | add/sub misma moneda ✓; cross → `CurrencyMismatchError`; negate/isZero/compare                                         |
| Formatting matrix | {PEN, JPY, CLP} × {es-PE, en-US}: símbolo, separadores, decimales correctos (JPY/CLP sin decimales)                    |
| Parsing           | "12.50"+PEN→1250 · "1200"+JPY→1200 · "12.5"+JPY→error · "12.505"+PEN→error · separador "," normalizado · isSafeInteger |

## Fase 1 — Motor

| Test                     | Casos                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| **Regresión migración**  | Backfill mono-moneda: balances idénticos pre/post migración (golden sobre fixture de grupo real)    |
| Splits largest-remainder | even × {2,3,7 personas} × {PEN, JPY}; by-amounts con validación Σ; extras + even del resto          |
| Splits (property tests)  | ∀(total,n): Σ partes == total; max−min ≤ 1; determinismo (mismo input+orden → mismo output)         |
| Balances multi           | Grupo con 2 y 3 monedas; miembro a 0 en una y deudor en otra; invariante Σ balances == 0 por moneda |
| Greedy                   | Aislamiento por moneda (jamás sugiere cross); output etiquetado                                     |
| Salida de miembro        | Bloqueada con deuda en cualquier moneda; mensaje enumera monedas                                    |
| D14                      | expense.update de moneda: bloqueado con settlements posteriores (409), permitido sin ellos          |
| API shape                | getBalances nuevo; ?consolidate omitido → sin bloque consolidated                                   |

## Fase 2 — Rates

| Test           | Casos                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| Repo forDate   | Fecha exacta ✓; finde → fallback al anterior con rateDate real; sin datos → RateNotFoundError                        |
| Provider parse | Respuesta feliz; pares faltantes → completar con fallback; respuesta corrupta (rate 0, salto >50%) → descartar + log |
| Cron           | Upsert idempotente (unique par+fecha); KV escrito con set completo                                                   |
| Staleness      | latestFor devuelve rateDate visible; degradación N días sin fetch                                                    |

## Fase 3 — Settlements cross

| Test                             | Casos                                                                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Regresión same-currency**      | Suite actual completa con rate NULL — cero cambios de comportamiento                                                                                                                  |
| Conversión (golden)              | 10000 JPY→PEN @0.02465 = 24650 · 150 PEN→JPY @40.568 = 61 · 1 JPY→PEN = 2 (half-even) · exponentes 0↔2↔3                                                                              |
| Banker's rounding                | Bordes .5 exactos → par más cercano; sin sesgo acumulativo en lote                                                                                                                    |
| BigInt path                      | Sin floats en resultado persistido; isSafeInteger validado                                                                                                                            |
| Cross-rate pivote                | PEN→JPY derivado de USD→JPY / USD→PEN; rate efectivo del par guardado                                                                                                                 |
| Single-entry (modelo 2026-08-04) | El pago cross reduce SOLO la deuda `fromCurrency`; balance `toCurrency` intacto (sin deuda fantasma); parcial reduce por `amountFromMinor` confirmado; dispute revierte esa reducción |
| Parcial                          | Salda 4000 de 10000 JPY; monto PEN derivado; deuda restante correcta                                                                                                                  |
| Rate manual                      | Usuario edita rate → rateSource='manual'; edita ambos montos → rate efectivo recalculado y guardado                                                                                   |
| Congelamiento                    | Rates nuevos del cron no alteran settlements pasados (assert sobre fixture con fechas)                                                                                                |
| Coherencia API                   | amountTo vs convert(amountFrom, rate) ± 1 minor unit → 422 fuera de tolerancia                                                                                                        |

## Fase 4 — Web

| Test         | Casos                                                                               |
| ------------ | ----------------------------------------------------------------------------------- |
| Fixtures     | Actualizar los 59 archivos al shape nuevo de balances                               |
| Form         | Picker default = baseCurrency; JPY rechaza decimales en vivo; error D14 renderizado |
| Balances     | Filas por moneda; toggle "≈" con rateDate; moneda sin rate omitida con nota         |
| Settle cross | Flujo completo con prefill, edición de rate, resumen de confirmación, parcial       |
| Share-page   | Por moneda, sin rates                                                               |
| i18n         | MoneyText en es/en, JPY sin decimales                                               |

## Fase 5 — Mobile

| Test             | Casos                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Migración SQLite | Columnas nuevas; datos existentes intactos                                                  |
| Splits offline   | Mismo resultado que server (determinismo cross-plataforma — golden compartido entre suites) |
| Cache rates      | Refresh con red; badge de antigüedad offline; settle cross con rate manual sin cache        |
| Sync             | currencyCode viaja; settlement cross sincroniza con rate congelado sin recálculo server     |

## E2E (smoke crítico)

```
Grupo PEN → gasto S/90 entre 3 → gasto ¥3,000 entre 3
→ balances: cada deudor debe S/30 y ¥1,000 (menos el payer)
→ settle same-currency S/30 → balance PEN parcialmente saldado
→ settle cross: saldar ¥1,000 pagando en PEN con rate editado
→ balances JPY = 0 para ese par; balance PEN intacto (el pago no crea deuda en PEN)
→ share-page muestra lo restante por moneda
```

## Golden compartido web/mobile/api

Un archivo de fixtures JSON versionado (en `api-contract` o package propio) con casos de splits y conversiones + resultados esperados → las tres superficies lo consumen. Garantiza determinismo cross-plataforma (crítico para offline sync).
