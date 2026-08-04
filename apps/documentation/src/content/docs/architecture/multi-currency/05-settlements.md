---
title: "Multi-moneda — 05 — Settlements (Fase 3)"
---

> Único lugar donde la conversión toca el ledger — y solo con la firma del usuario (D5, D9).

## Same-currency (caso mayoritario)

- `fromCurrency == toCurrency`, `rate = NULL` (implícito 1).
- Flujo actual **intacto**: create-settlement → create-payment → confirm/dispute.
- Parciales: ya soportados, sin cambios.
- La suite de tests existente corre como regresión con rate NULL (doc 10).

## Cross-currency (D5, D8, D9)

### Flujo

Escenario: Cristian debe **¥10,000** a Majo y quiere pagarle en soles.

1. **UI:** "Saldar deuda de ¥10,000 → pagar en PEN". (El selector de moneda de pago aparece solo si difiere de la moneda de la deuda.)
2. **Prefill:** backend trae el rate más reciente JPY→PEN (derivado del pivote USD, doc 06) y muestra su `rateDate`. Monto PEN sugerido = conversión (ver §aritmética).
3. **Edición:** el usuario puede editar el rate **o** el monto final en PEN (su banco/Wise cobra distinto al mercado). Si edita ambos montos, el rate efectivo se recalcula y es el que se guarda.
4. **Parcial (D8):** el usuario elige cuánto de la deuda JPY salda; el monto PEN se deriva del rate vigente en el form.
5. **Confirmación:** el settlement congela `fromCurrency='JPY'`, `toCurrency='PEN'`, `rate="0.02465000"`, `rateSource='exchangerate_host' | 'manual'` (manual si tocó el prefill).
6. **Ledger — dos entries:**

```
LedgerEntry A: Cristian→Majo, JPY, −10000   // cancela la deuda en yenes
LedgerEntry B: Cristian→Majo, PEN, +24650   // registra el pago real en soles
```

7. Resultado: balance JPY entre ambos = 0 (o reducido si parcial). El ledger PEN refleja el movimiento de plata real como una transferencia.

### Invariantes

- **El rate congelado es inmutable.** Rates futuros del cron jamás tocan settlements pasados. Auditable para siempre.
- Ambas entries se crean **atómicamente** (misma transacción). Nunca puede existir A sin B.
- Confirm/dispute del payment: sin cambios de fondo — dispute revierte **ambas** entries.
- `rate > 0` (Zod `positive()`); imposible rate 0 o negativo por construcción.

### Payment

El `Payment` registra el monto en `toCurrency` (lo que realmente se transfirió: S/ 246.50). La deuda saldada en `fromCurrency` se lee del settlement.

## Aritmética de conversión (sin floats persistidos)

```
convert(amountMinorFrom, from, to, rateString):
  # Conceptual:
  #   majorFrom = amountMinorFrom / 10^exp(from)
  #   majorTo   = majorFrom × rate
  #   result    = round_half_even(majorTo × 10^exp(to))
  #
  # Implementación con enteros escalados (scale 8 del rate):
  rateScaled = parseDecimalString(rateString, scale=8)   // "0.02465000" → 2465000n (BigInt)
  numerator  = BigInt(amountMinorFrom) * rateScaled * 10n^exp(to)
  denominator= 10n^(8 + exp(from))
  result     = divideRoundHalfEven(numerator, denominator)  // banker's rounding
  → Number(result)  // validar isSafeInteger
```

- **BigInt en el cálculo intermedio** → cero pérdida de precisión, cero floats.
- **Banker's rounding (half-even):** estándar financiero, evita sesgo acumulativo en .5.
- El resultado es **sugerencia**: el usuario confirma el monto final, así que el redondeo último es suyo (D9). Para el consolidado "≈" (display-only) la misma función sirve y la precisión no es crítica.

### Cross-rate desde pivote USD

```
rate(from → to) = rate(USD → to) / rate(USD → from)
```

Calculado también en escalado entero; guardar el rate **efectivo del par** (ya derivado) en el settlement, no los dos rates USD — lo que el usuario vio y firmó es el par directo.

### Ejemplos (golden tests)

```
convert(10000 JPY → PEN, rate 0.02465)  = 24650   // exp 0 → 2: ¥10,000 → S/246.50
convert(24650 PEN → JPY, rate 40.5680)  ≈ 10000   // exp 2 → 0 (ida y vuelta ≈, no exacto — documentar)
convert(1 JPY → PEN, rate 0.02465)      = 2       // ¥1 → S/0.02 (half-even sobre 2.465)
convert(150 PEN → JPY, rate 40.5680)    = 61      // S/1.50 → ¥61 (60.85 → 61)
```

> Nota: ida-y-vuelta no es identidad (redondeo). Es esperado y aceptable: cada conversión es una transacción independiente firmada.

## Use-cases (Fase 3)

| Use-case            | Cambio                                                                         |
| ------------------- | ------------------------------------------------------------------------------ |
| `create-settlement` | Acepta from/to/rate; valida par soportado; genera doble entry atómico; parcial |
| `create-payment`    | Monto en toCurrency                                                            |
| `confirm-payment`   | Sin cambios de fondo                                                           |
| `dispute-payment`   | Revierte ambas entries                                                         |

Nuevo helper de dominio (solo aquí): `convertForSettlement(money, to, rate)` — vive en el contexto settlement para que nadie convierta por accidente fuera de él (doc 02 §regla de oro).
