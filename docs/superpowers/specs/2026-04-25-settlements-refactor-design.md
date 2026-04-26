# Settlements section refactor — design

| Field    | Value                                                             |
| -------- | ----------------------------------------------------------------- |
| Date     | 2026-04-25                                                        |
| Author   | Cristian + Claude                                                 |
| Status   | Approved (pending implementation plan)                            |
| Scope    | `apps/rakoi-web` only — backend untouched                         |
| Replaces | `SettlementCard`, `AccumulatedDebtsSection`, `PendingPaymentCard` |

## 1. Problem

The current "Who owes who?" section in the group detail page is built on top of `simplifiedDebts` (min-transfers algorithm) but the cards do not explain how each debt was constructed. Users cannot audit a debt back to the expenses that produced it. Three separate components (`SettlementCard`, `AccumulatedDebtsSection`, `PendingPaymentCard`) overlap in responsibility and produce a visually busy, hard-to-reason-about page.

We want a single, coherent settlements section that:

- Defaults to a **mathematically auditable** view: every debt is per-pair, every row in its chain is a real expense (positive contribution) or a real compensation (negative contribution), and every chain sums exactly to the displayed amount.
- Optionally exposes the **simplified (optimized) view** for users who prefer fewer transfers, with a transparent mapping back to the per-pair debts that compose each consolidated transfer.
- Does not require any backend or DB schema changes.

## 2. Concept

Two equivalent views over the same balance state, switchable via a dropdown:

- **Detailed (default)** — per-pair direct debts. For each ordered pair `(debtor, creditor)`, show `forward − reverse`. Skip pairs that net to zero.
- **Optimized** — `simplifiedDebts` already returned by `getGroupBalances`. Each card explains itself as a sum of per-pair components (some "direct", some "redirected by Rakoi") so the user can trace the consolidated number back to real flows.

User preference is persisted per group in `localStorage`.

### Worked example (canonical fixture)

Used as the test fixture and as the reference for understanding the algorithms.

**Members:** Ana, Beto, Cris, Dani.

**Expenses:**

| #   | Description | Amount | Paid by | Splits               |
| --- | ----------- | ------ | ------- | -------------------- |
| 1   | Pizza       | S/80   | Ana     | A20 B20 C20 D20      |
| 2   | Taxi        | S/60   | Beto    | A15 B15 C15 D15      |
| 3   | Cervezas    | S/60   | Cris    | A20 B20 C20 (Dani 0) |
| 4   | Hostal      | S/200  | Dani    | A50 B50 C50 D50      |
| 5   | Desayuno    | S/48   | Ana     | A16 B16 D16 (Cris 0) |
| 6   | Heladería   | S/30   | Beto    | C15 D15 (A 0, B 0)   |

**Balances (paid − consumed):** Ana +7, Beto −31, Cris −60, Dani +84. Sum = 0.

**Per-pair net debts (Detailed view, 5 cards):**

- Beto → Ana S/21 (pizza 20 + desayuno 16 − taxi 15)
- Ana → Dani S/14 (hostal 50 − pizza 20 − desayuno 16)
- Cris → Beto S/10 (taxi 15 + heladería 15 − cervezas 20)
- Beto → Dani S/20 (hostal 50 − taxi 15 − heladería 15)
- Cris → Dani S/50 (hostal 50)

**Simplified debts (Optimized view, 3 cards), produced by the existing backend min-transfers algorithm:**

- Cris → Dani S/60
- Beto → Dani S/24
- Beto → Ana S/7

**Consolidation mapping (Optimized → Detailed components):**

- Cris → Dani S/60 = Cris→Dani S/50 (direct) + Cris→Beto S/10 (redirected via Dani)
- Beto → Dani S/24 = Beto→Dani S/20 (direct) + Beto→Ana S/4 (redirected via Dani)
- Beto → Ana S/7 = Beto→Ana S/7 (direct, partial)

## 3. Out of scope

- Public share view (`apps/rakoi-web/src/routes/s/$slug.tsx`) keeps using `simplifiedDebts` as today. A separate spec will revisit it.
- Mobile app (`apps/mobile/`) — not affected.
- Recurring expenses page — not affected.
- Backend (`getGroupBalances`, repositories, schema) — no changes.
- Drawer "Details" (`details-drawer.tsx`) — kept as-is; opens unchanged.
- Animation library — keep MVP simple, CSS transitions only.

## 4. Data layer (client-only, pure functions)

New module: `apps/rakoi-web/src/lib/balances/`.

```
lib/balances/
  types.ts
  per-pair-matrix.ts
  per-pair-net.ts
  consolidation-map.ts
  chain-builder.ts
  index.ts
  __tests__/
    fixtures.ts             // canonical 4-person, 6-expense scenario
    per-pair-matrix.test.ts
    per-pair-net.test.ts
    consolidation-map.test.ts
    chain-builder.test.ts
```

### 4.1 Types

```ts
// types.ts
import type { ExpenseRow, MemberBreakdown, SimplifiedDebt }
  from "@/server-functions/get-group-balances";

export type PairDebt = {
  id: string;                  // `pair-${debtorId}-${creditorId}`
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  netAmount: number;           // > 0 (only included when net is positive)
  rawForward: number;          // sum of debtor's shares in creditor-paid expenses
  rawReverse: number;          // sum of creditor's shares in debtor-paid expenses
};

export type ChainRow =
  | {
      kind: "charge";
      expenseId: string;
      description: string;
      expenseTotal: number;
      payerId: string;
      payerName: string;
      payerAmount: number;     // for the relevant payer (in case of multi-payer)
      share: number;           // > 0 — debtor's share in this expense
    }
  | {
      kind: "credit";
      expenseId: string;
      description: string;
      expenseTotal: number;
      payerId: string;         // the debtor of the PairDebt
      payerName: string;
      payerAmount: number;
      share: number;           // > 0 — creditor's share that compensates
    };

export type ConsolidationComponent = {
  pairDebt: PairDebt;          // the per-pair flow being absorbed
  amountAbsorbed: number;      // how much of that pair flows through this simplified
  isDirect: boolean;           // true iff pair (D,C) === simplified (D,C)
};

export type ConsolidationEntry = {
  simplifiedDebtId: string;    // `simp-${from}-${to}`
  components: ConsolidationComponent[];
};
```

### 4.2 `per-pair-matrix.ts`

Given `expenses: ExpenseRow[]` and `members: MemberBreakdown[]`, build a 2D map `matrix[debtorId][creditorId]` representing the raw forward debt: how much the debtor consumed in expenses paid by the creditor.

Multi-payer expenses are handled proportionally: if expense E was paid by P1 (S/40) and P2 (S/60) for a S/100 total, and member M's share is S/30, then M's contribution is split as S/12 toward P1 and S/18 toward P2 (40/100 and 60/100 of the share, respectively).

Skip diagonals (`debtor === creditor`). Skip expenses without payers or splits. Soft-deleted expenses are already filtered server-side.

### 4.3 `per-pair-net.ts`

Given the matrix, produce a `PairDebt[]` by computing `forward − reverse` for each unordered pair where the difference is non-zero. Only the positive direction is returned (debtor → creditor). Sort by:

1. Whether `currentMemberId` is debtor or creditor (own debts first).
2. `netAmount` desc.

### 4.4 `consolidation-map.ts`

Given `pairDebts: PairDebt[]` and `simplifiedDebts: SimplifiedDebt[]`, produce a `Record<string, ConsolidationEntry>` keyed by `simplifiedDebtId`.

Algorithm:

1. Track remaining capacity for each `PairDebt` (initialized to its `netAmount`).
2. For each `SimplifiedDebt` `(D → C, X)`, in input order:
   1. If a `PairDebt` `(D, C)` exists, take `min(remaining(D,C), X)` as `isDirect: true`. Subtract from both X and the pair's remaining capacity.
   2. While X > 0, find another `PairDebt` with `debtorId === D` and `remaining > 0` (sorted by remaining desc), take `min(remaining, X)` as `isDirect: false`. Repeat.
3. Assertion: at the end, every `PairDebt`'s remaining should be 0 AND every `SimplifiedDebt`'s X should be 0. If not, log via `captureException` (data integrity bug, but show a fallback "consolidation unavailable" state).

This algorithm is greedy and deterministic given the input ordering. The mapping is not unique mathematically (graph reduction is not invertible in general), but it is locally consistent: the sum of components of any simplified debt equals its amount, and every per-pair debt is fully accounted for.

### 4.5 `chain-builder.ts`

Given a `PairDebt` and the `expenses: ExpenseRow[]`, produce a `ChainRow[]`:

1. **Charges**: for each expense where the debtor has `share > 0` and at least one payer is the creditor, emit one `ChainRow` of `kind: "charge"` per (expense × creditor-payer). The `share` is the debtor's portion attributable to that creditor-payer (proportional to that payer's contribution to the expense total).
2. **Credits**: for each expense where the creditor has `share > 0` and at least one payer is the debtor, emit one `ChainRow` of `kind: "credit"` per (expense × debtor-payer). The `share` is the creditor's portion attributable to that debtor-payer.
3. Sort: charges first (by expense createdAt desc), then credits (by expense createdAt desc).

Invariant: `sum(charges.share) − sum(credits.share) === pairDebt.netAmount`.

## 5. Components

New folder: `apps/rakoi-web/src/components/settlements/`.

```
components/settlements/
  settlements-section.tsx         // top-level orchestrator (replaces the old "Who owes who?" block in the route)
  view-mode-dropdown.tsx          // Detailed / Optimized selector
  pair-debt-card.tsx              // one card in Detailed view
  simplified-debt-card.tsx        // one card in Optimized view
  card-header.tsx                 // shared: avatars + names + amount + expand chevron
  chain.tsx                       // shared: lead-in sentence + chain rows + sum equation
  chain-row.tsx                   // single row (handles charge | credit)
  consolidation-summary.tsx       // Optimized view: components list + "Ver detalle por par"
  pay-actions.tsx                 // shared: Pay / Mark Paid / WhatsApp / Remind
  payment-history.tsx             // shared: existing DB payments for a debt
  empty-state.tsx                 // "All settled!"
  pending-banner.tsx              // banner for current user's pending payments to confirm
  use-view-mode.ts                // hook: localStorage-backed view preference
  use-balances-derived.ts         // hook: memoized PairDebts + ConsolidationMap from query data
  __tests__/
```

### 5.1 `settlements-section.tsx`

Top-level component used by the route.

Responsibilities:

- Receive `groupId`, `currentMemberId`, `currencyCode` as props.
- Read `getGroupBalances` query (re-uses the existing `balancesQueryOptions`).
- Use `useBalancesDerived` to compute `pairDebts` and `consolidationMap`.
- Use `useViewMode(groupId)` to read/write the preference.
- Render: header (title + dropdown), pending banner (if applicable), list of cards, empty state.
- Card list:
  - Detailed: map `pairDebts` → `PairDebtCard`.
  - Optimized: map `simplifiedDebts` → `SimplifiedDebtCard`, passing the `consolidationMap[debt.id]`.
- Sort: cards involving current user first, settled cards last.

### 5.2 `view-mode-dropdown.tsx`

Use `Select` from `@rakoi/web-ui` (already available). Two options: "Detallado (N deudas)" and "Optimizado (M pagos)". Counts come from props. Calls `onChange(mode)`.

### 5.3 `pair-debt-card.tsx` and `simplified-debt-card.tsx`

Both render `CardHeader` collapsed. On expand:

- `PairDebtCard` → `Chain` with `chainBuilder(pairDebt, expenses)` + `PaymentHistory` (if a matching DB Settlement record exists with payments) + `PayActions`. Status badge (Pending / Partial / Settled) derived from the matching Settlement record(s).
- `SimplifiedDebtCard` → `ConsolidationSummary` + `PayActions`. The chain itself is not redrawn here — instead, each component links to its own per-pair card (via toggle + scroll-into-view). Status badge is **aggregated** from underlying components: Settled iff all components fully paid; Partial iff at least one component has any payment; Pending otherwise. Total remaining amount is shown alongside the original amount when partial.

State: local `isExpanded` `useState`. No global state.

### 5.4 `chain.tsx` / `chain-row.tsx`

`Chain` renders:

1. Lead-in sentence: "{debtor.name} consumed shares in N expenses, paid {M} compensations totalling S/X."
2. List of `ChainRow` components.
3. Sum equation footer: `+pizza +desayuno − taxi = S/21`.

`ChainRow` renders one row from the mockup: emoji (derived from description, see §5.8), expense description, expense total, payer name, payer amount, debtor's share, +/− sign and color (charge = accent/violet, credit = amber/destructive-muted). Shows the "slice within this expense" mini-bar (debtor's slice highlighted vs others).

### 5.5 `consolidation-summary.tsx`

Renders the `ConsolidationEntry`:

- Header: "Esta consolidación equivale a:"
- One row per `ConsolidationComponent`:
  - Direct: "{D} → {C} · S/X (deuda real)"
  - Redirected: "{D} → {pairDebt.creditor} · S/X (redirigido vía {C})"
  - Each row clickable → switches view to Detailed and scrolls/highlights the corresponding `PairDebtCard`.
- Footer: sum equation.
- Helper sentence: "Pagando S/{total} en una sola transferencia evitas {N − 1} pagos extra."

The "scroll/highlight" behavior on a component click: switch view to Detailed, scroll the matching `PairDebtCard` into view via `scrollIntoView({ behavior: "smooth", block: "center" })`, and apply a transient `data-highlight` attribute (CSS class adds a 2px accent ring with a 1.5s fade). Implementation uses a ref map at `SettlementsSection` level keyed by `pairDebt.id`.

### 5.6 `pay-actions.tsx`

Buttons rendered in both views:

- **Pay** (when current user is debtor) — opens the existing payment dialog (amount, method, note). On submit:
  - Detailed view: same flow as today via `createSettlement` + `createPayment`.
  - Optimized view: orchestrate N `createSettlement` + N `createPayment` calls (one per `ConsolidationComponent`). Show a single confirm dialog before, listing the components. On error in any sub-call, surface partial success to the user (toast: "Submitted X of Y payments — please review").
- **Mark Paid** (when current user is creditor): same dual flow.
- **Remind** (when current user is creditor, no pending payment): existing `sendReminder` flow.
- **WhatsApp** (creditor): existing `wa.me` link flow.

Reuse `PAYMENT_METHODS`, `PAYMENT_METHOD_LABELS`, dialog UI from current `SettlementCard`.

### 5.7 `payment-history.tsx`

Identical to the existing collapsible payments section in `SettlementCard`. Shown in Detailed view when at least one matching DB `Settlement` record exists. Lookup: from `data.settlements`, find any with `(debtorId, creditorId)` matching the current `PairDebt`.

In Optimized view, the simplified card does not render the full payment history (rows would need to be aggregated across N components, which is noisy). Instead, the card status badge reflects the aggregated state (see §5.3) and a footer link "Ver historial completo en vista Detallado →" switches mode and scrolls to the first underlying per-pair card with payments.

### 5.8 Emoji derivation

The mockup uses an emoji per expense. Real expenses do not have an emoji field. For now: derive from description by keyword matching (a small map of `pizza → 🍕`, `taxi → 🚕`, `cerveza → 🍺`, `hostal → 🏨`, etc.) with a fallback `💸`. Kept in `apps/rakoi-web/src/lib/expense-emoji.ts` for reuse and future replacement (when expenses get an explicit emoji field).

### 5.9 `pending-banner.tsx`

Replaces the top "Pending Confirmations" section. Shown above the cards when the current user has any payment with status `payment_submitted` where they are the creditor. Each row: avatar of submitter, "{debtor} dice que te pagó S/X via {method}", buttons [Confirmar] / [Disputar]. Reuses existing `confirmPayment` / `disputePayment` server functions.

When the current user is the debtor of a settlement that has a pending payment, the corresponding card shows a yellow status badge "⏳ Esperando confirmación de {creditor}" instead of the Pay button. The chain remains expandable.

## 6. Layout integration

In `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`:

- Remove lines 95–180 (the manual "enrichment" of `simplifiedDebts` with settlement records).
- Remove the `pendingPayments` flatMap and the entire "Pending Confirmations" section (lines 282–299).
- Remove the `<AccumulatedDebtsSection .../>` block (lines 400–405).
- Replace the entire "Who owes who?" `<section>` (lines 304–342) with `<SettlementsSection groupId={...} currentMemberId={...} currencyCode={...} />`.
- The two-column desktop layout (settlements left, recent expenses right) is preserved.

## 7. View mode persistence

`useViewMode(groupId)`:

```ts
type ViewMode = "detailed" | "optimized";

function useViewMode(groupId: string): [ViewMode, (next: ViewMode) => void] {
  const key = `rakoi:settlements-view:${groupId}`;
  const [mode, setMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "detailed";
    return (window.localStorage.getItem(key) as ViewMode) ?? "detailed";
  });
  const update = (next: ViewMode) => {
    setMode(next);
    if (typeof window !== "undefined") window.localStorage.setItem(key, next);
  };
  return [mode, update];
}
```

SSR-safe (defaults to detailed during render, hydrates from localStorage on mount). Per-group key so different groups can have different preferences. No global preference.

## 8. Pay flow in Optimized view — details

When the current user clicks Pay on a `SimplifiedDebtCard` with components `[c1, c2, ..., cN]`:

1. Show a confirm dialog listing each component:
   > "Vas a pagar S/{total} a {creditor}. Esto liquida {N} deudas reales:
   > • {c1.pairDebt.debtor} → {c1.pairDebt.creditor}: S/{c1.amountAbsorbed}
   > • ... ¿Confirmar?"
2. On confirm, run `Promise.allSettled` over N pairs of:
   - `createSettlement({ debtorId, creditorId, amount: amountAbsorbed })`
   - `createPayment({ settlementId, amount: amountAbsorbed, method, note })`
3. Tally results. On all-success: toast "{N} pagos enviados — esperando confirmación", invalidate `["group-balances"]` query.
4. On partial success: toast warning with count, still invalidate query.
5. On total failure: toast error, capture exception with `source: "pay_optimized"`.

The "redirected" components create settlements with `(D → otherCreditor)` even though the user thinks they're paying the simplified creditor. This is internally consistent: the per-pair debt to the other creditor is what existed in reality, and Rakoi simply consolidated the cash flow. The other creditor will see that their per-pair debt was settled via the consolidation, as long as the UI shows it correctly in their session (the per-pair card will show as settled because the matching DB Settlement exists).

Edge case to validate: if the redirected component creates a Settlement with `(Cris, Beto, 10)` but Beto never receives those S/10 directly (because the cash went to Dani), the per-pair card on Beto's side will look "settled" even though no money moved between Cris and Beto. This is the intentional accounting fiction of the optimization. We document it in the confirm dialog ("Esta consolidación reorganiza las deudas; ningún pago se omite, solo se agrupan").

## 9. Privacy mode

`getGroupBalances` already filters and anonymizes `expenses`, `simplifiedDebts`, `settlements`, and `memberBreakdown` for non-admin members of private groups. The new components consume the filtered data unchanged. No new privacy logic required.

Validation case: in a private group with anonymized names ("Miembro" placeholder), the chain still renders sensibly because every entity is named consistently. The dropdown counts remain accurate (filtered debts only).

## 10. States

| State                                                                      | Render                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                                                                    | Skeleton: dropdown placeholder + 3 card skeletons (header + 2 lines each).                                                                                                                                                                            |
| Error (query failed)                                                       | Card with negative-tone message and Retry button (re-runs query).                                                                                                                                                                                     |
| Empty (no debts)                                                           | Card "All settled! 🎉" with subtle CTA "Add expense" linking to the existing route.                                                                                                                                                                   |
| Single member                                                              | Card "Add members to start tracking debts." (no CTA needed; settings drawer covers it).                                                                                                                                                               |
| Optimized identical to Detailed (no consolidations to make)                | Render the simplified cards normally; below the dropdown show a one-liner "Esta vista coincide con la detallada — no hay nada que consolidar."                                                                                                        |
| Pending payment (current user is creditor)                                 | Pending banner above the list.                                                                                                                                                                                                                        |
| Pending payment (current user is debtor)                                   | Card shows yellow "⏳ Esperando confirmación de {creditor}" badge in place of Pay button. Chain still expandable.                                                                                                                                     |
| Partial payment of an Optimized debt (some components settled, others not) | Card status = Partial. Header shows `S/{remaining} of S/{original} remaining`. ConsolidationSummary marks paid components with a check, unpaid ones plain. Pay button (if user is debtor) opens dialog pre-filled with the remaining components only. |

## 11. Testing

### 11.1 Unit (`lib/balances/__tests__/`)

Use the canonical 4-person, 6-expense fixture from §2. Add edge-case fixtures:

- 2 members, 1 expense (degenerate case)
- 3 members, all-settled (empty PairDebts)
- Multi-payer expense (split a payment 50/50 between 2 members)
- Expense with `extraAmount > 0` on a split (verify it's included in the share)
- Soft-deleted expenses must already be excluded by the server (assert: missing from input)

Tests:

- `per-pair-matrix.test.ts`: matrix matches the manual computation in §2 for the canonical fixture.
- `per-pair-net.test.ts`: returns exactly the 5 PairDebts listed in §2, in the documented sort order; pairs that net to zero are absent.
- `consolidation-map.test.ts`: for the canonical fixture, the mapping matches §2 exactly. Add a stress test: random scenarios with N members and M expenses, assert sum-of-components equals simplified amount and all per-pair debts are fully consumed.
- `chain-builder.test.ts`: invariant `sum(charges.share) − sum(credits.share) === pairDebt.netAmount` for each pair in the canonical fixture; ChainRow ordering matches spec.

### 11.2 Component (`components/settlements/__tests__/`)

- `settlements-section.test.tsx`: renders dropdown + correct number of cards in each mode.
- `pair-debt-card.test.tsx`: collapsed state matches snapshot; expanded state shows chain rows in the right order; chain footer sum displayed.
- `simplified-debt-card.test.tsx`: expanded state shows consolidation components; clicking a component switches view and scrolls.
- `view-mode-dropdown.test.tsx`: persists choice to localStorage, rehydrates on mount.
- `pending-banner.test.tsx`: shown only when current user has payment_submitted as creditor.

### 11.3 E2E (`apps/rakoi-web/e2e/settlements.spec.ts`)

Augment (do not replace) the existing spec:

- Toggle from Detailed → Optimized → Detailed. Assert card counts change.
- Expand a Detailed card, verify chain rows match a known fixture group.
- Pay a Detailed debt (existing flow) — assert toast and card state update.
- Pay an Optimized debt with N=2 components — assert N settlements created (verify via API call or via subsequent Detailed view).
- As a creditor, see pending banner when debtor submits a payment; confirm it.

### 11.4 What we do not test

- Backend (`getGroupBalances`, repositories, schema) — unchanged.
- Public share route — out of scope.
- Mobile app — out of scope.

## 12. Migration plan

Sequenced for safety, with a kill switch.

1. Create `lib/balances/` with types + pure functions + unit tests (TDD: red → green).
2. Create `components/settlements/` with `pair-debt-card`, `chain`, `chain-row`, `card-header`, `pay-actions`, `payment-history`, `empty-state`, `use-balances-derived`, `use-view-mode`. Cover the Detailed view end-to-end first.
3. Wire it into the route behind a localStorage feature flag `rakoi:settlements-v2` (default off). The old code path remains by default; add a small toggle (dev-only or hidden) to flip it for testing.
4. Add `simplified-debt-card`, `consolidation-summary`, `view-mode-dropdown`. Optimized view becomes available when flag is on.
5. Migrate `PendingPaymentCard` functionality into `pending-banner`. Remove the old "Pending Confirmations" section behind the flag.
6. Migrate `AccumulatedDebtsSection` (delete behind flag — its functionality is absorbed by Optimized view).
7. Manual QA (own + at least one private group + one large group).
8. Flip the flag default to on. Ship.
9. After one stable release, remove the flag and the old files: `settlement-card.tsx`, `accumulated-debts.tsx`, `pending-payment-card.tsx`. Remove the enrichment block (lines 95–180) and pendingPayments flatMap from the route.
10. Update `apps/documentation/src/content/docs/features/expenses/balance-details.mdx` to reflect the new UI.

## 13. Observability

Add analytics events via `track()`:

- `settlements_view_mode_changed` — `{ from, to, groupId }`
- `settlements_card_expanded` — `{ mode, groupId, isOwn }`
- `settlements_pay_optimized` — `{ groupId, componentCount, totalAmount }`
- `settlements_consolidation_link_clicked` — `{ groupId }`

Keep existing payment events (`creditor_marked_paid`, `payment_submitted`, `pay_all_settlements` becomes `pay_optimized`).

`captureException` calls in every mutation `onError` with `source` tag, per existing convention.

## 14. Risks and mitigations

| Risk                                                                                                                            | Mitigation                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Per-pair matrix performance with very large groups (15+ members, 200+ expenses).                                                | Memoize aggressively. Measure with realistic data. If needed, move to Web Worker — not expected.                                                                  |
| Consolidation mapping ambiguity in complex graphs.                                                                              | The map is locally consistent by construction (sum of components = simplified). Detailed view remains the ground truth and is one click away.                     |
| User pays in Optimized then switches to Detailed — must see settled state.                                                      | All N sub-settlements are created in the same `Promise.allSettled` batch, then the query is invalidated. The Detailed view re-renders with payments attached.     |
| "Phantom" Settlement records created by Optimized pay (e.g., Cris→Beto S/10 settled with no actual cash transfer between them). | Documented in the confirm dialog. Beto's view will show the per-pair as settled, which is correct given the consolidation reorganized the flow.                   |
| Emoji derivation by keyword is fragile (Spanish vs English, typos).                                                             | Fallback `💸` always works. Future: add explicit emoji field on expenses (separate spec).                                                                         |
| LocalStorage unavailable (incognito + restricted).                                                                              | Fall back to default `"detailed"` and skip persistence; no errors thrown.                                                                                         |
| Multi-payer expenses produce many tiny ChainRows.                                                                               | Aggregate ChainRows in the chain UI by expense (collapse multi-payer into one row that shows "paid by P1 (S/x), P2 (S/y)"). Implementation detail in `chain.tsx`. |
| Chain rows with `extraAmount` on splits could double-count.                                                                     | Test fixture covers this; chain-builder uses `share = split.amount + split.extraAmount` consistently with the matrix builder.                                     |

## 15. Open questions deferred to implementation

- Should the empty state include a one-line tip about the optimized view if there are 0 debts? Probably no — keep it clean.
- Hash-based deep linking to a specific card (`#debt-{pairId}`) — defer to a follow-up if requested.
- Animation for switching between views (cross-fade vs instant). Default: instant. Revisit if jarring during QA.

## 16. Files touched (summary)

**New:**

- `apps/rakoi-web/src/lib/balances/` (8 files + tests)
- `apps/rakoi-web/src/lib/expense-emoji.ts`
- `apps/rakoi-web/src/components/settlements/` (~15 files + tests)

**Modified:**

- `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx` (delete enrichment + pending + accumulated; mount `<SettlementsSection />`)
- `apps/rakoi-web/e2e/settlements.spec.ts` (augment)
- `apps/documentation/src/content/docs/features/expenses/balance-details.mdx` (update narrative + diagrams)

**Deleted (after flag removal):**

- `apps/rakoi-web/src/components/settlement-card.tsx`
- `apps/rakoi-web/src/components/accumulated-debts.tsx`
- `apps/rakoi-web/src/components/pending-payment-card.tsx`

**Untouched:**

- `apps/rakoi-web/src/server-functions/get-group-balances.ts`
- `apps/rakoi-web/src/server-functions/create-settlement.ts`
- `apps/rakoi-web/src/server-functions/create-payment.ts`
- `apps/rakoi-web/src/server-functions/pay-all-settlements.ts` (kept for now; consider deletion in cleanup pass)
- `apps/rakoi-web/src/server-functions/collections.ts`
- `apps/rakoi-web/src/server-functions/confirm-payment.ts`
- `apps/rakoi-web/src/server-functions/dispute-payment.ts`
- `packages/infra-db/src/repositories/balance.repository.ts`
- `packages/infra-db/src/repositories/settlement.repository.ts`
- `packages/infra-db/src/repositories/payment.repository.ts`
- All `packages/domain/`, `packages/application/`, `packages/infra-*/` code
