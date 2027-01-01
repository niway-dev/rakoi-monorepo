---
title: Multi-currency
description: Exact per-currency ledgers, display-only conversion and cross-currency settlements with a frozen rate
lastVerified: 2027-01-01
paths:
  - packages/domain/src/money
  - packages/domain/src/balances
  - packages/domain/src/constants/currency.ts
  - packages/infra-db/src/schema
  - packages/i18n/src/money.ts
  - packages/api-contract/src/groups.contract.ts
  - packages/api-contract/src/rates.contract.ts
  - apps/rakoi-api/src/modules/rates
  - apps/mobile/features/rates
---

## What it does

A group keeps one exact ledger per currency among PEN, USD, EUR, JPY, MXN, COP, CLP, BRL, ARS and GBP. Different
currencies are never added or converted in the ledger: a person's balance is per currency, and a debt is paid in its
own currency or another one at a rate the people accept and keep. A single "≈" figure with its rate date is only a
display convenience.

## How it works

On `main` today:

1. Amounts are integers in minor units: JPY and CLP use no decimals, the other eight use two (`CURRENCY_EXPONENT`).
   `Money` refuses mixed currencies; `@rakoi/i18n` has `formatMoney` and `parseMoneyInput`.
2. Expenses, ledger entries, recurring bills and groups have a currency. Settlements have nullable `from_currency`,
   `to_currency` (NULL = the group's), `rate` and `rate_source`; `groups.base_currency` exists unused.
3. `computeCurrencyBalances` projects the ledger per `(member, currency)` (confirmed payments only, zero rows
   omitted); `simplifyByCurrency` simplifies inside each currency. `getBalances` adds `balancesByCurrency` and
   `simplifiedDebtsByCurrency` beside older fields that still add currencies together. Settlement creation accepts
   debt currency, payment currency and rate and checks coherence, but does not store what was paid.
4. Wallet entries and bills carry a currency; the web wallet, balance card, settle-up and inbox show each apart;
   mobile converts totals only when every rate exists ([mobile-marea](./mobile-marea.md), [web-v2](./web-v2.md)).
5. `exchange_rate` stores USD→X as `numeric(18,8)` strings per pair and date; `ExchangeRateRepository` reads latest
   or on/before a date; `GET /rates/latest` returns the newest row per quote. Nothing writes it yet.

Planned, not on `main`: old server fields count only the group's currency and gain optional per-currency siblings,
money sums leave `::int`, inputs are capped and expenses accept an optional validated `currencyCode`; a cron loads
Frankfurter v2 rates and `convertTotals` moves to the domain; notifications, emails and reminders format and scope by
currency; cross settlements store `to_amount` and match one payment; settlement currencies become NOT NULL after a
backfill; web and mobile show each currency apart, offer the picker, record cross payments with an editable rate and
show "≈ total" only with every rate.

## Decisions

- **The engine never converts; each currency is an isolated exact sub-ledger.** Balances sum within one currency
  only, so rates create no phantom gains and offline use needs no rates. _Rejected:_ converting into a group currency
  on save. _Reopen when:_ a group's ledger must be kept in one currency.
- **One expense has one currency.** Payers, shares and extras stay in it; a purchase in two currencies is two
  expenses. _Rejected:_ an expense with lines in several currencies. _Reopen when:_ people record mixed-currency
  receipts as one expense.
- **Equal splits use the largest remainder and lose no minor unit.** The leftover goes to the first participants
  (payer first, then join order; the web form orders you first, then by name). _Rejected:_ rounding each share
  independently. _Reopen when:_ clients need another order.
- **Debt simplification is greedy per currency, never across currencies.** Each currency yields its own debts.
  _Rejected:_ netting currencies with an implicit rate. _Reopen when:_ automatic cross-currency netting is wanted.
- **Cross-currency netting exists only as an explicit settlement.** The person accepts a rate; the payment reduces
  only the debt in `fromCurrency` (NULL means the group's), while the paid `toCurrency` amount and rate are audit
  metadata. _Rejected:_ a second ledger entry in the paid currency, which creates a phantom debt. _Reopen when:_ the
  ledger must hold both legs for accounting.
- **A cross settlement matches exactly one payment (planned).** Its amount is the whole original amount; it never
  reuses an open settlement and accepts no partial or second payment unless the first is disputed or deleted, though
  it may cover only part of the pair's open debt. _Rejected:_ partial or repeated payments on one cross settlement.
  _Reopen when:_ people need installments at one frozen rate.
- **A settlement freezes a direct pair rate derived from the USD pivot.** The prefilled rate will be editable (planned: `rate_source: manual` only when edited; today it is always `manual`); only USD→X rows exist, so a pair uses `rate(USD→to) / rate(USD→from)` in BigInt
  with the currency's exponent and banker's rounding, and the reduction uses the confirmed amount in `fromCurrency`,
  never a back-conversion. _Rejected:_ the day's rate, storing every pair, or floats. _Reopen when:_ a provider
  supplies direct pair quotes or the settled rate.
- **Rates come from Frankfurter v2, keyless (planned).** It returned all nine needed quotes without a key; v1 lacks
  PEN, COP, CLP and ARS, and exchangerate.host needed a key. _Rejected:_ exchangerate.host. _Reopen when:_
  Frankfurter drops a quote or changes terms.
- **A fetched rate is rejected when not positive or moved more than tenfold from the last one (planned).** Other
  quotes still save; a rejected or missing quote keeps its old row and date. _Rejected:_ the original 50% day filter,
  which would freeze a currency after a real devaluation. _Reopen when:_ a real move exceeds tenfold or the provider
  guarantees sane data.
- **Separated by currency is the default, including the public share page.** A "≈" total is display-only with its
  rate date, and a missing rate hides the whole total rather than counting that currency as zero;
  non-users see exact debts with no unchosen rate. The share page and group "≈" totals are planned. _Rejected:_ one converted figure as a ledger total or on the share page. _Reopen when:_ people want
  one exact total in another currency.
- **The currency set is a closed list of ten, validated with a Zod enum (planned on every input).** Adding one follows a checklist: code, ISO
  4217 exponent, rate coverage, formatting tests. _Rejected:_ free-form currency strings. _Reopen when:_ a needed
  currency is missing or lacks rate coverage.
- **A group's currency cannot change, and `base_currency` is unused.** `updateGroup` takes only name and category;
  new expenses start at the group's `currency_code`, and the picker is one flat list with no "recently used" ordering
  (less state, fewer surprises). _Rejected:_ the original editable `baseCurrency` for picker and
  consolidated defaults. _Reopen when:_ a group needs another display currency.
- **An expense's currency is locked once a later payment exists in that currency (planned).** A confirmed or submitted
  payment in the old currency (settlement currency coalesced to the group's) dated on or after the expense blocks a
  change with 409 `CURRENCY_LOCKED_BY_SETTLEMENTS`; otherwise the person retypes the amount, never converted.
  _Rejected:_ allowing it or converting the number; the original rule only checked later settlements. _Reopen when:_
  a paid expense can be rebooked.

## Gotchas

- `constants/currency.ts` lists only PEN and USD while `money/currency.ts` lists ten; `wallet.updateEntry` and `payments.sendReminder` validate against the short list (so an entry created in EUR cannot be updated with `currency: "EUR"`), and `CURRENCY_INFO` only knows PEN and USD.
- Never divide money by 100. `apps/rakoi-web/src/lib/format.ts` (used by the share page) and
  `routes/s/$slug.tsx` still assume two decimals; mobile's currency limits are in [mobile-marea](./mobile-marea.md).
- Legacy fields (`memberBreakdown`, `simplifiedDebts`, `totalExpenses`, `userBalance`, share snapshot totals) still
  add currencies together; read `balancesByCurrency` and `simplifiedDebtsByCurrency` instead. The group list,
  sidebar and mobile screens still read the legacy ones.
- A settlement's NULL `from_currency`/`to_currency` means the group's currency
  (`settlement.fromCurrency ?? group.currencyCode`), never unknown.
- `rates.latest` returns the newest row per quote by `rate_date`; a source date may be a day ahead. The table stays
  empty on `main` until a writer ships.
- Round-trip conversion is not an identity; each conversion is its own signed transaction and a payment erases the
  confirmed `fromCurrency` amount, never one derived back.
- Validate a stored rate with `parseRateToScaled` (positive, at most 8 decimals, no exponent); `convertMinor` rejects
  `1e-7`-style strings and more than eight decimals.
- Changing an expense's currency never converts its number; the person retypes it. On a cross payment, editing either
  amount recomputes the rate.
