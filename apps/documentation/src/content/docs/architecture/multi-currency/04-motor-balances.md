---
title: "Multi-moneda — 04 — Motor de balances (Fase 1)"
---

> El corazón del cambio. Regla: el motor jamás ve un rate (D1).

## Balance por moneda

La fórmula actual no cambia — gana **una dimensión**:

```
balance(member, currency) = pagado − debido + enviado − recibido
                            (todo filtrado a esa currency)
```

### SQL (get-group-balances)

```sql
-- Conceptual: el query actual + GROUP BY currency_code
SELECT member_id,
       currency_code,
       SUM(paid) - SUM(owed) + SUM(sent) - SUM(received) AS balance_minor
FROM ledger  -- (la vista/CTE actual sobre expenses + settlements/payments)
WHERE group_id = $1
GROUP BY member_id, currency_code
HAVING SUM(paid) - SUM(owed) + SUM(sent) - SUM(received) != 0;
```

- Filas con balance 0 se omiten (miembro "a mano" en esa moneda).
- **Invariante por moneda:** `Σ balances de todos los miembros == 0` en cada currency, siempre. Assert en tests y opcionalmente en el use-case (log si viola → bug de ledger).

### Shape de respuesta

```ts
type GroupBalances = {
  balances: Array<{
    memberId: string;
    currency: CurrencyCode;
    amountMinor: number;   // + acreedor, − deudor
  }>;
  // Solo si el cliente lo pide con ?consolidate=PEN (display-only, D11)
  consolidated?: {
    currency: CurrencyCode;
    asOfRateDate: string;              // fecha del rate usado, visible en UI
    perMember: Array<{ memberId: string; approxAmountMinor: number }>;
  };
};
```

El consolidado se calcula en el use-case (no en SQL): toma los balances exactos + rates del repo (doc 06) + aritmética de conversión (doc 05 §aritmética). Si falta un rate → omitir el consolidado con warning en el payload, nunca fallar el request.

## Splits — largest remainder (D3)

### Algoritmo

```
split_even(totalMinor, participants[]):
  n    = participants.length
  base = floor(totalMinor / n)
  rem  = totalMinor - base * n        // 0 <= rem < n
  orden estable: payer primero, resto por joined_at asc
  → los primeros `rem` participantes reciben base + 1, el resto base
```

**Ejemplos:**

```
split_even(1000 PEN, 3) → [334, 333, 333]   ✓ Σ = 1000
split_even(1000 JPY, 3) → [334, 333, 333]   (yenes; el exponente no participa)
split_even(100, 7)      → [15, 15, 14, 14, 14, 14, 14]  ✓ Σ = 100
```

### Propiedades (property tests)

1. `Σ partes == total` — siempre, para todo (total, n).
2. `max(parte) − min(parte) <= 1`.
3. Determinismo: mismo input + mismo orden → mismo output (crítico para offline/sync: dos clientes calculan idéntico).

### Split by amounts / extras

- Validación estricta: `Σ amounts == totalMinor` en minor units → error de dominio si no cuadra. Sin auto-ajuste silencioso.
- Extras (ej. "Majo pagó su cerveza aparte"): se restan del total antes del even-split del resto; el residuo del even-split sigue la misma regla de orden.

### Multi-payer

Sin cambios: cada payer aporta un monto en **la moneda del gasto** (D2: una sola moneda por gasto). Validar `Σ pagos == totalMinor`.

## Simplificación de deudas — greedy por moneda (D4)

```
simplify(balances):
  for currency in distinct(balances.currency):
    subset = balances.filter(b => b.currency == currency)
    sugerencias += greedy_actual(subset)   // el algoritmo existente, intacto
  return sugerencias  // cada una etiquetada con su currency
```

- El algoritmo greedy actual **no se toca** — solo se invoca por subset.
- Output UI: "Le debes **S/ 45.00** y **¥3,200** a Majo" — dos deudas independientes.
- **Prohibido** sugerir neteo cross ("págale ≈S/128 y quedan a mano"). Esa operación solo existe como settlement cross-currency iniciado por el usuario (doc 05).

## Salida de miembro

El check actual "balance == 0" se convierte en:

```
puede_salir(member) = ∀ currency: balance(member, currency) == 0
```

Mensaje de error enumera las monedas pendientes: "Tienes deudas pendientes en PEN y JPY."

## Use-cases afectados (Fase 1)

| Use-case                            | Cambio                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `get-group-balances`                | GROUP BY currency + shape nuevo + consolidado opcional                               |
| `create-expense` / `edit-expense`   | `currencyCode` obligatorio validado; splits con largest remainder; regla D14 en edit |
| `delete-expense`                    | Warning si hay settlements posteriores en esa moneda (doc 09)                        |
| `remove-member` / salida            | Check multi-moneda                                                                   |
| simplificación (dentro de balances) | Loop por moneda                                                                      |

Los ~30 use-cases restantes: sin cambios de lógica; solo propagan `currencyCode` donde crean/leen entries.
