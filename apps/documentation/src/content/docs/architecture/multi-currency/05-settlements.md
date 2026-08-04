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
6. **Balance — una sola reducción, en la moneda de la deuda:**

```
El pago reduce SOLO la deuda en yenes:
  debtor  += 10000  (JPY)   // su deuda ¥ baja hacia 0
  creditor -= 10000  (JPY)
El monto en PEN (S/246.50) NO crea balance en PEN. Vive como
metadata del settlement (fromCurrency, toCurrency, rate, ambos montos).
```

7. Resultado: balance JPY entre ambos = 0 (o reducido si parcial). **En PEN nadie queda debiendo** — un settlement resuelve deuda, no genera deuda nueva.

> **Corrección al modelo original (decisión 2026-08-04).** La versión previa de este doc proponía _dos_ entries (una en JPY, otra en PEN). Es contablemente incorrecto: una entry `+24650 PEN` sobre un ledger PEN sin deuda previa crea una **deuda fantasma inversa** (el acreedor aparecería debiéndole al deudor en soles). Una entry compensatoria que netee a 0 no aportaría nada a balances — su único valor sería auditoría, que ya vive en el registro congelado del settlement. Modelo adoptado (igual que Splitwise): **el pago cross reduce la deuda solo en su moneda; el monto en la otra moneda es metadata auditable, nunca un movimiento de balance.**

### Invariantes

- **El rate congelado es inmutable.** Rates futuros del cron jamás tocan settlements pasados. Auditable para siempre.
- **Una sola reducción de balance, en `fromCurrency`.** El pago jamás toca el balance de `toCurrency`.
- **Parcial (regla anti-redondeo):** la deuda `fromCurrency` se reduce **exactamente** por el `amountFromMinor` que el usuario confirmó (entero, en su moneda). **Jamás** se deriva la reducción en JPY invirtiendo la conversión desde el monto en PEN. `deuda restante = original − Σ(amountFromMinor confirmados)`. Aritmética exacta, cero ida-vuelta tocando balances; el rate efectivo guardado puede tener redondeo, los montos no (son input directo).
- Confirm/dispute del payment: dispute revierte la reducción en `fromCurrency`.
- `rate > 0` (Zod `positive()`); imposible rate 0 o negativo por construcción.

### Payment

El `Payment` registra el monto realmente transferido (`toCurrency`: S/246.50) **y** el `amountFromMinor` que salda de la deuda (`fromCurrency`: ¥10,000). El balance solo consume `amountFromMinor`; el monto `toCurrency` + rate son metadata para el recibo/auditoría.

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

| Use-case            | Cambio                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `create-settlement` | Acepta from/to/rate; valida par y coherencia cross (±1 minor); reduce deuda solo en `fromCurrency`; parcial por `amountFromMinor` |
| `create-payment`    | Monto real en `toCurrency` + `amountFromMinor` que salda (fromCurrency)                                                           |
| `confirm-payment`   | Aplica la reducción de `amountFromMinor` a la deuda `fromCurrency`                                                                |
| `dispute-payment`   | Revierte la reducción en `fromCurrency`                                                                                           |

Nuevo helper de dominio (solo aquí): `convertForSettlement(money, to, rate)` — vive en el contexto settlement para que nadie convierta por accidente fuera de él (doc 02 §regla de oro).
