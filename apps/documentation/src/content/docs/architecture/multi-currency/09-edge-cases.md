---
title: "Multi-currency — 09 — Edge cases and business rules"
---

## Rules

### R1 — Editing the currency of an expense (D14)

- **Blocked** if there are settlements in that group currency with a date later than the expense (the balance has already been "consumed" by payments).
- If there are none: allowed, with a recomputation of splits in the new currency (the numeric amounts are NOT converted — the user re-enters or confirms the amount, because `1200` PEN ≠ `1200` JPY in value).
- UI error: _"There are already payments recorded in JPY; create a new expense or delete the payments first."_ (code `CURRENCY_LOCKED_BY_SETTLEMENTS`, doc 07).

### R2 — Deleting an expense with later settlements in its currency

- **Allowed with a warning** (`SETTLEMENTS_AFTER_EXPENSE`): the balance of that currency may flip (a debtor becomes a creditor). The ledger absorbs it consistently; it is only flagged because the result may be surprising.

### R3 — Member leaving

- Requires a 0 balance **in all currencies** (doc 04). The message enumerates the pending ones.

### R4 — Deleting a group

- No changes (the current cascade covers the new columns).

### R5 — Changing the group's baseCurrency (D7)

- Always allowed. It only affects: the picker's default + the consolidated view's currency. Zero effect on historical data. UI copy clarifies this.

### R6 — New currency in the enum

- PR with a checklist (doc 02): code + exponent verified ISO 4217 + provider coverage + formatting tests.

### R7 — Invalid rate

- `positive()` in Zod (settlement) and at cron ingest. >50% day-over-day jumps in the fetch → discard the row + log (protection against corrupt responses).

### R8 — Amounts

- Negatives forbidden in `Expense` (a refund = a settlement or an inverted expense, as today). Allowed in `LedgerEntry`.
- `Number.isSafeInteger` in parsing and at API boundaries. A real overflow would require ~9×10^15 minor units: unrealistic, but the check is free.

## Behavioral edge cases

| Case                                                     | Behavior                                                                                                                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Single-currency group (all existing ones)                | Identical to today: 1 sub-ledger, UI without extra badges if only 1 currency is active (optional: hide badge when `distinct(currencies) == 1`) |
| Expense in currency X, then all X expenses are deleted   | Sub-ledger X disappears from balances (0 rows are omitted)                                                                                     |
| Consolidated view without a rate for some currency       | That currency is omitted from the "≈" with a note; the request never fails                                                                     |
| Cross settlement with an absurd manual rate (typo: 100x) | Allowed (the user signs off), but the UI shows the derived amount prominently before confirming — the explicit confirmation is the protection  |
| Two offline clients create a settle over the same debt   | Same as today in single-currency: both enter the ledger, the balance may end up overpaid → visible as an inverted debt; no new logic           |
| Round-trip conversion (JPY→PEN→JPY)                      | Not an identity due to rounding; expected and documented (doc 05). Each conversion is an independent signed transaction                        |
| Offline member (no account) in a cross debt              | No difference: the settlement is recorded by whoever administers, same flow                                                                    |
| Weekend/holiday without a rate for the day               | `forDate` with fallback to the most recent prior one; real `rateDate` visible (doc 06)                                                         |

## Out of scope (explicit, doc 01)

- `Expense.pinnedRate` (rate frozen per expense) — reserved, not implemented.
- Automatic cross-currency netting — never.
- Intraday rates / multi-source arbitrage — overkill.
- Crypto — no.
- Multi-currency within a single expense — no (D2): those are two expenses.
