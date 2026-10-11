---
title: "Multi-currency — 05 — Settlements (Phase 3)"
---

> The only place where conversion touches the ledger — and only with the user's signature (D5, D9).

## Same-currency (the majority case)

### Phase 1–2: the group currency only

Until Phase 3 the settlement contract has no currency (doc 07). The rule the code implements: a settlement without `fromCurrency` has `from_currency = NULL`, which means the **group currency**; its payments reduce the group-currency balance (`fromCurrency ?? group currency`). Consequence: from Phase 1 users can record JPY expenses in a PEN group and see the JPY debt, but it can only be settled from Phase 3, where `fromCurrency` names the debt's currency. A same-currency settlement always carries the currency of the debt it settles; nothing is ever guessed or converted.

### Phase 3 on

- `fromCurrency == toCurrency`, `rate = NULL` (implicit 1). Sending only `fromCurrency` means the same; omitting both = group currency.
- `fromCurrency` must be a currency the pair owes in, and the amount is bounded by the open balance in it. An open settlement for the pair is reused only if it is in the same `fromCurrency`.
- Current flow **intact**: create-settlement → create-payment → confirm/dispute.
- Partials: already supported, no changes.
- The existing test suite runs as regression with rate NULL (doc 10).

## Cross-currency (D5, D8, D9)

### Flow

Scenario: Cristian owes **¥10,000** to Majo and wants to pay her in soles.

1. **UI:** "Settle a debt of ¥10,000 → pay in PEN". (The payment-currency selector only appears if it differs from the debt's currency.)
2. **Prefill:** the backend fetches the most recent JPY→PEN rate (derived from the USD pivot, doc 06) and shows its `rateDate`. Suggested PEN amount = the conversion (see §arithmetic).
3. **Editing:** the user can edit the rate **or** the final PEN amount (their bank/Wise charges differently from the market). If they edit both amounts, the effective rate is recomputed and that is what gets stored.
4. **Partial (D8):** the user chooses how much of the JPY debt to settle; the PEN amount is derived from the rate in effect in the form.
5. **Confirmation:** the settlement freezes `fromCurrency='JPY'`, `toCurrency='PEN'`, `rate="0.02465000"`, `rateSource='exchangerate_host' | 'manual'` (manual if the prefill was edited).
6. **Balance — a single reduction, in the debt's currency:**

```
The payment reduces ONLY the yen debt:
  debtor  += 10000  (JPY)   // the ¥ debt drops toward 0
  creditor -= 10000  (JPY)
The PEN amount (S/246.50) does NOT create a PEN balance. It lives as
settlement metadata (fromCurrency, toCurrency, rate, both amounts).
```

7. Result: the JPY balance between the two = 0 (or reduced if partial). **Nobody ends up owing in PEN** — a settlement resolves a debt, it doesn't create a new one.

> **Correction to the original model (decision 2026-08-04).** The previous version of this doc proposed _two_ entries (one in JPY, another in PEN). That is accounting-wise incorrect: a `+24650 PEN` entry on a PEN ledger with no prior debt creates an **inverse phantom debt** (the creditor would appear to owe the debtor in soles). A compensating entry that nets to 0 would add nothing to balances — its only value would be audit, which already lives in the settlement's frozen record. Adopted model (same as Splitwise): **a cross payment reduces the debt only in its own currency; the amount in the other currency is auditable metadata, never a balance movement.**

### Invariants

- **The frozen rate is immutable.** Future cron rates never touch past settlements. Auditable forever.
- **A single balance reduction, in `fromCurrency`.** The payment never touches the `toCurrency` balance.
- **Partial (anti-rounding rule):** the `fromCurrency` debt is reduced **exactly** by the `amountFromMinor` the user confirmed (an integer, in their currency). The JPY reduction is **never** derived by inverting the conversion from the PEN amount. `remaining debt = original − Σ(confirmed amountFromMinor)`. Exact arithmetic, zero round-trip touching balances; the stored effective rate may carry rounding, the amounts do not (they are direct input).
- Confirm/dispute of the payment: dispute reverses the reduction in `fromCurrency`.
- `rate > 0` (Zod `positive()`); a rate of 0 or negative is impossible by construction.

### Payment

The `Payment` records the amount actually transferred (`toCurrency`: S/246.50) **and** the `amountFromMinor` that settles the debt (`fromCurrency`: ¥10,000). The balance only consumes `amountFromMinor`; the `toCurrency` amount + rate are metadata for the receipt/audit.

## Conversion arithmetic (no persisted floats)

```
convert(amountMinorFrom, from, to, rateString):
  # Conceptual:
  #   majorFrom = amountMinorFrom / 10^exp(from)
  #   majorTo   = majorFrom × rate
  #   result    = round_half_even(majorTo × 10^exp(to))
  #
  # Implementation with scaled integers (rate scale 8):
  rateScaled = parseDecimalString(rateString, scale=8)   // "0.02465000" → 2465000n (BigInt)
  numerator  = BigInt(amountMinorFrom) * rateScaled * 10n^exp(to)
  denominator= 10n^(8 + exp(from))
  result     = divideRoundHalfEven(numerator, denominator)  // banker's rounding
  → Number(result)  // validate isSafeInteger
```

- **BigInt in the intermediate computation** → zero precision loss, zero floats.
- **Banker's rounding (half-even):** the financial standard, avoids cumulative bias at .5.
- The result is a **suggestion**: the user confirms the final amount, so the last rounding is theirs (D9). For the "≈" consolidated view (display-only) the same function serves and precision is not critical.

### Cross-rate from the USD pivot

```
rate(from → to) = rate(USD → to) / rate(USD → from)
```

Also computed in scaled integers; store the **effective pair rate** (already derived) in the settlement, not the two USD rates — what the user saw and signed is the direct pair.

### Examples (golden tests)

```
convert(10000 JPY → PEN, rate 0.02465)  = 24650   // exp 0 → 2: ¥10,000 → S/246.50
convert(24650 PEN → JPY, rate 40.5680)  ≈ 10000   // exp 2 → 0 (round-trip ≈, not exact — document it)
convert(1 JPY → PEN, rate 0.02465)      = 2       // ¥1 → S/0.02 (half-even over 2.465)
convert(150 PEN → JPY, rate 40.5680)    = 61      // S/1.50 → ¥61 (60.85 → 61)
```

> Note: a round-trip is not an identity (rounding). This is expected and acceptable: each conversion is an independent, signed transaction.

## Use-cases (Phase 3)

| Use-case            | Change                                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-settlement` | Accepts from/to/rate; validates the pair and cross coherence (±1 minor); reduces the debt only in `fromCurrency`; partial by `amountFromMinor` |
| `create-payment`    | Actual amount in `toCurrency` + `amountFromMinor` that settles (fromCurrency)                                                                  |
| `confirm-payment`   | Applies the `amountFromMinor` reduction to the `fromCurrency` debt                                                                             |
| `dispute-payment`   | Reverses the reduction in `fromCurrency`                                                                                                       |

New domain helper (only here): `convertForSettlement(money, to, rate)` — it lives in the settlement context so nobody converts by accident outside it (doc 02 §golden rule).
