---
title: "Multi-moneda — 06 — Rates: infraestructura (Fase 2)"
---

> Los rates son un servicio de conveniencia. Si se caen, la app sigue funcionando: el ledger exacto no los necesita (D1).

## Arquitectura

```
[Cron Worker diario] → fetch provider → upsert Neon (exchange_rates) → escribir KV (rates:latest)
[Lecturas calientes]  → KV hit → respuesta
                      → KV miss → Neon → repoblar KV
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
  latestAll(): Effect<ExchangeRate[], RateNotFoundError>;   // para rates.latest y KV
  forDate(quote: CurrencyCode, date: string): Effect<ExchangeRate, RateNotFoundError>;
  // forDate con FALLBACK: si no hay rate exacto ese día (finde/feriado),
  // devuelve el más reciente ANTERIOR a esa fecha. El rateDate real viaja
  // en la respuesta para que la UI lo muestre.
}
```

## Adapter (package `infra-cloudflare`)

### Proveedores

| Prioridad | Proveedor             | Nota                                                                                                                                          |
| --------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Primario  | **exchangerate.host** | Cubre PEN y todas las LATAM del enum. Verificar términos/API key vigentes                                                                     |
| Fallback  | **Frankfurter** (ECB) | ⚠️ ECB no publica PEN → Frankfurter probablemente solo sirve para majors (USD/EUR/JPY/GBP). **Verificar cobertura en Fase 2** antes de asumir |
| Manual    | seed/fix puntual      | `source='manual'`, para emergencias o backfill                                                                                                |

Estrategia: intentar primario; si falla o faltan pares, completar con fallback los pares que cubra; loggear los pares sin cobertura.

### Cron (Scheduled Worker)

- Diario, ej. **06:00 UTC** (post-cierre de mercados relevantes).
- Fetch `USD → [todo el enum]` → upsert en `exchange_rates` (unique por par+fecha) → escribir set completo en KV.
- **KV:** key `rates:latest`, valor = JSON del set, TTL 26h (margen sobre el ciclo diario).
- Retry con backoff dentro de la ejecución; si falla todo, alerta (log level error) y el sistema queda en modo "rates viejos".

### Degradación

- **Fetch falla N días:** consolidado y prefill usan el último rate disponible mostrando `rateDate` ("rate del 01/08"). Nada se bloquea.
- **Par sin cobertura:** consolidado omite esa moneda con warning en payload; settlement cross para ese par pide rate manual.

## Endpoint `rates.latest`

```
GET /api/v1/rates/latest
→ { base: 'USD', rates: [{ quote, rate, rateDate, source }], fetchedAt }
```

- Público para clientes autenticados; sirve el prefill de settlements y el consolidado del lado cliente si aplica.
- Cacheable agresivamente (los rates cambian 1×/día).

## Offline (mobile, Fase 5)

- **Ledger por moneda: 100% funcional sin red** — no necesita rates. (Razón núcleo del diseño D1.)
- **Consolidado "≈":** usa la tabla local `cached_rates` (SQLite), refrescada cuando hay red vía `rates.latest`. Badge de antigüedad obligatorio: "≈ S/128 · rate del 01/08".
- **Settlement cross offline:** permitido con rate cacheado o manual. El rate viaja **congelado dentro del settlement** al sincronizar → cero conflictos de sync (el server no recalcula nada).

## Seguridad / límites

- El enum cerrado (D13) limita el fetch a ~10 pares → una llamada diaria, costo cero.
- Rate `positive()` validado al ingest; filas anómalas (rate 0, salto >50% día a día) se loggean y se descartan del upsert (protección contra respuestas corruptas del proveedor).
