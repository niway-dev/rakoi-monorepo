---
title: "Multi-currency — 04 — Balance engine (Phase 1)"
---

> The heart of the change. Rule: the engine never sees a rate (D1).

## Balance per currency

The current formula doesn't change — it gains **one dimension**:

```
balance(member, currency) = paid − owed + sent − received
                            (all filtered to that currency)
```

### SQL (get-group-balances)

```sql
-- Conceptual: the current query + GROUP BY currency_code
SELECT member_id,
       currency_code,
       SUM(paid) - SUM(owed) + SUM(sent) - SUM(received) AS balance_minor
FROM ledger  -- (the current view/CTE over expenses + settlements/payments)
WHERE group_id = $1
GROUP BY member_id, currency_code
HAVING SUM(paid) - SUM(owed) + SUM(sent) - SUM(received) != 0;
```

- Rows with a 0 balance are omitted (member is "even" in that currency).
- **Per-currency invariant:** `Σ balances of all members == 0` in every currency, always. Assert in tests and optionally in the use-case (log if violated → ledger bug).

### Response shape

```ts
type GroupBalances = {
  balances: Array<{
    memberId: string;
    currency: CurrencyCode;
    amountMinor: number;   // + creditor, − debtor
  }>;
  // Only if the client requests it with ?consolidate=PEN (display-only, D11)
  consolidated?: {
    currency: CurrencyCode;
    asOfRateDate: string;              // date of the rate used, visible in the UI
    perMember: Array<{ memberId: string; approxAmountMinor: number }>;
  };
};
```

The consolidated view is computed in the use-case (not in SQL): it takes the exact balances + rates from the repo (doc 06) + conversion arithmetic (doc 05 §arithmetic). If a rate is missing → omit the consolidated view with a warning in the payload, never fail the request.

## Splits — largest remainder (D3)

### Algorithm

```
split_even(totalMinor, participants[]):
  n    = participants.length
  base = floor(totalMinor / n)
  rem  = totalMinor - base * n        // 0 <= rem < n
  stable order: payer first, rest by joined_at asc
  → the first `rem` participants get base + 1, the rest get base
```

**Examples:**

```
split_even(1000 PEN, 3) → [334, 333, 333]   ✓ Σ = 1000
split_even(1000 JPY, 3) → [334, 333, 333]   (yen; the exponent doesn't participate)
split_even(100, 7)      → [15, 15, 14, 14, 14, 14, 14]  ✓ Σ = 100
```

### Properties (property tests)

1. `Σ parts == total` — always, for every (total, n).
2. `max(part) − min(part) <= 1`.
3. Determinism: same input + same order → same output (critical for offline/sync: two clients compute identically).

### Split by amounts / extras

- Strict validation: `Σ amounts == totalMinor` in minor units → domain error if it doesn't add up. No silent auto-adjustment.
- Extras (e.g. "Majo paid for her beer separately"): they're subtracted from the total before the even-split of the rest; the remainder of the even-split follows the same ordering rule.

### Multi-payer

No changes: each payer contributes an amount in **the expense's currency** (D2: a single currency per expense). Validate `Σ payments == totalMinor`.

## Debt simplification — greedy per currency (D4)

```
simplify(balances):
  for currency in distinct(balances.currency):
    subset = balances.filter(b => b.currency == currency)
    suggestions += current_greedy(subset)   // the existing algorithm, untouched
  return suggestions  // each one tagged with its currency
```

- The current greedy algorithm is **not touched** — it's only invoked per subset.
- UI output: "You owe Majo **S/ 45.00** and **¥3,200**" — two independent debts.
- **Forbidden** to suggest cross netting ("pay them ≈S/128 and you're even"). That operation exists only as a cross-currency settlement initiated by the user (doc 05).

## Member departure

The current "balance == 0" check becomes:

```
can_leave(member) = ∀ currency: balance(member, currency) == 0
```

The error message enumerates the outstanding currencies: "You have outstanding debts in PEN and JPY."

## Affected use-cases (Phase 1)

| Use-case                          | Change                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `get-group-balances`              | GROUP BY currency + new shape + optional consolidated view                     |
| `create-expense` / `edit-expense` | mandatory validated `currencyCode`; largest-remainder splits; rule D14 on edit |
| `delete-expense`                  | Warning if there are later settlements in that currency (doc 09)               |
| `remove-member` / departure       | Multi-currency check                                                           |
| simplification (inside balances)  | Loop per currency                                                              |

The remaining ~30 use-cases: no logic changes; they only propagate `currencyCode` where they create/read entries.
