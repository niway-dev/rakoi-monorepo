# Expense Matrix — replaces "Recent Expenses" section

**Status:** Design  
**Date:** 2026-04-26  
**Scope:** `apps/rakoi-web` group detail page + cleanup of `recentExpenses` in the application layer.

---

## Problem

The group detail page shows a "Recent Expenses" list of the last 10 expenses with description, payers, and amount. The list does not surface who participated in each expense or how the total was split. Users who want to verify the math have to open the Details drawer for each row.

## Goal

Replace the "Recent Expenses" section with a 2D matrix view (expenses × members) that shows every expense, who participated, how much each person owes, and lets the user pick any member column to see a derivation of their balance in plain math. The matrix uses data already loaded on the page (`balancesResponse.data.expenses`); no new server function is needed. Adopt the existing `rakoi-web` design system and only borrow elements from the prototype where they genuinely improve the result.

## Non-goals

- No new server function or API change.
- No new domain types.
- No virtualization (large groups can revisit later).
- No new design tokens unless we discover a clear shared need (e.g., a member-color palette).
- No tabs or sub-routes — the matrix replaces the existing column in place.

---

## Data

The matrix consumes data already loaded on the route:

- `expenses: ExpenseRow[]` — from `balancesResponse.data.expenses` (already fetched by `settlementsBalancesQueryOptions`).
- `members: GroupMember[]` — from `groupDetailResponse.data.members`.
- `currentMemberId: string` — from `groupDetailResponse.data.currentMemberId`.
- `currencyCode: string` — from `group.currencyCode`.

`ExpenseRow` shape (defined in `apps/rakoi-web/src/server-functions/get-group-balances.ts`):

```ts
type ExpenseRow = {
  id: string;
  description: string;
  amount: number;        // cents
  splitType: string;     // "equal" | "custom" | "shared" | ...
  createdAt: Date;
  paidBy: { memberId: string; displayName: string; amount: number }[];
  splits: { memberId: string; displayName: string; amount: number; extraAmount: number }[];
};
```

### Cleanup of `recentExpenses`

The legacy `recentExpenses` field becomes dead code and is removed:

- `packages/application/src/groups/get-group-detail.ts`:
  - Remove the `RecentExpense` type (lines 38–45).
  - Remove `recentExpenses` from `GroupDetailResult`.
  - Remove the fetch block (lines 104–119) and the privacy filtering of `recentExpenses` (lines 143, 153–155, 162).
  - `getGroupDetail` no longer needs `expenseRepo` for this code path; if `expenseRepo` is still used by `getStats`, keep the dependency, otherwise drop it.
- `packages/application/src/groups/index.ts`: remove `RecentExpense` re-export if present.
- `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`: drop `recentExpenses` from the destructuring (line 82) and remove the entire "Recent Expenses Column" block (lines 188–239), `formatDate` helper (lines 43–48) if unused elsewhere, and the `PaidByAvatar` component (lines 362–375) if no longer referenced.

A type-check (`bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` and same for the application package) verifies no orphan references.

---

## Component

### File

`apps/rakoi-web/src/components/expenses-matrix.tsx`

### Props

```ts
interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}
```

### Internal state

- `selectedMemberId: string` — initialised to `currentMemberId`.
- `hoveredExpenseId: string | null`
- `hoveredMemberId: string | null`

### Sub-sections (top to bottom)

1. **Section header** — `<h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>` with the count next to it (mirrors the existing settlements section heading style).
2. **Empty state** — when `expenses.length === 0`, render the same `Card`/`CardContent` empty state used today ("No expenses yet. Add your first one!"). Skip the rest of the matrix.
3. **VIEWING panel** — Card with the selected member's avatar, name (`Your breakdown` if `selectedMemberId === currentMemberId`, else `${displayName}'s breakdown`), and three numeric stats: `PAID`, `SHARE`, `NET`. Copy is in English to match the rest of the page (line 134 "Total spent", line 218 "Paid by"). Border-color tinted with the member's assigned color (subtle — opacity ~33%). Numbers use `tabular-nums` and `font-display` for the stat values. Sign-coloured `NET`: positive → `text-positive`, negative → `text-negative`, zero → `text-fg-muted`.
4. **Matrix** — see "Matrix layout" below.
5. **Derivation panel** — dashed-bordered card showing:
   - First line: `share = <cell> + <cell> + … = <total>`. Each `<cell>` is a chip with the expense description and the member's share amount; chips with `amount === 0` rendered muted. The chip's background is tinted with the member's color when there is a non-zero share.
   - Second line: `net = paid <amount> − share <amount> = <net>`.
   - All numbers `tabular-nums` + `font-mono`.
6. **Legend** — small caption row: `<value> = participated · — = explicitly skipped · · = not in this expense · $ = paid the bill`.

### Matrix layout

A CSS grid wrapped in a horizontally + vertically scrollable container:

- Outer wrapper: `<Card>` with `overflow-auto` and a sensible `max-h` (e.g., `max-h-[60vh]` on desktop, `max-h-[50vh]` on mobile) so vertical scroll engages with many rows.
- Inner element: `display: grid; grid-template-columns: minmax(200px, 1fr) repeat(N, minmax(72px, 1fr)) minmax(80px, auto)` where `N = members.length`.
- **Sticky first column** — every cell in column 0 (header, expense rows, footer) uses `position: sticky; left: 0` with the surface background colour so it occludes content scrolling underneath. A subtle right-shadow or right-border indicates the sticky boundary.
- **Sticky last column** — same pattern with `right: 0` for the TOTAL column.
- **Sticky header row** — top `position: sticky; top: 0` so column headers stay visible during vertical scroll. Corner cells (top-left and top-right) get `z-index` raised so they remain above other sticky cells when both axes scroll.
- **Sticky footer row** — bottom `position: sticky; bottom: 0` for the column-sum / total row.

Three "layers" of sticky in CSS:

- Body sticky (`z: 1`): single-axis sticky cells.
- Edge sticky (`z: 2`): header row, footer row, sticky columns when on a non-corner cell.
- Corner sticky (`z: 3`): four corners (top-left, top-right, bottom-left, bottom-right).

#### Header row

- Column 0: `EXPENSE ↓ / PERSON →` label, monospaced, `text-fg-muted`, uppercase tracked.
- Member columns: a button per member, vertical layout: avatar (24px), display name (truncated, with `You` when `member.id === currentMemberId`, mirroring the existing `PaidByAvatar` convention on line 364). Background: `selectedMemberId === m.id` → `member.color/15`; hovered → `bg-surface-hover`; otherwise `bg-surface-muted`. Click sets `selectedMemberId = m.id`.
- Last column: `TOTAL` label, monospaced, `text-gold-400` (matching the "Total spent" stat tone above the page).

#### Expense rows

For each expense:

- **Column 0 (description)** — flex row with the expense info on the left and an edit affordance on the right end of the cell. The edit affordance is a TanStack `<Link>` wrapping a `<Button variant="ghost" size="icon-sm">` (the same pattern used elsewhere in `index.tsx`, e.g., lines 92–96 and 157–162 — `@rakoi/web-ui` is `@base-ui/react`-based and does not support `asChild`), with a `Pencil` icon (lucide-react) and an `aria-label="Edit ${description}"`. The pencil is `text-fg-muted` by default and `text-accent` on row hover (achieved with a Tailwind `group`/`group-hover` pair on the row container). The rest of the cell is **not** a link — clicking the description does not navigate (matches the new interaction model).
  - Top line: description (truncate with ellipsis).
  - Bottom line: `${formatDate(createdAt)} · ${splitType}` in muted/mono caption.
- **Member columns (cells)** — three states:
  - **Has share** (`split.amount > 0`): show `(amount/100).toFixed(2)`. When `selectedMemberId === m.id`, value is bolder and tinted with the member's colour.
  - **Skipped** (split entry exists with `amount === 0`): show `—` in `text-fg-muted`.
  - **Not in expense** (no split entry for that member): show `·` in `text-fg-muted` with reduced opacity.
  - **Payer indicator**: if `m.id ∈ paidBy.map(p => p.memberId)`, render a small `$` glyph in the top-right corner of the cell, `text-gold-400`. Wrap the cell in a tooltip (hover/focus) that says `Paid S/X.XX` (using `formatAmount` and the matching `paidBy[].amount`). When the same member is in `paidBy` more than once, sum the amounts. Tooltip uses the same pattern as `PaidByAvatar` (CSS-only positioned span with `group-hover` opacity transition) — no new dependency.
- **TOTAL column** — `(amount/100).toFixed(2)` in `text-gold-400`, mono, right-aligned. Background `bg-surface-muted` or similar to set it apart.

Hovering a cell sets both `hoveredExpenseId` and `hoveredMemberId`, which highlight the entire row and column in `bg-surface-hover`.

#### Footer row

- Column 0: `COLUMN SUM (= share)` caption, mono, `text-fg-muted`.
- Per member: `(memberShare/100).toFixed(2)` tinted with the member's colour. When that column is selected, background `member.color/15`.
- Last column: total of all expenses (`expenses.reduce((s,e)=>s+e.amount,0)`), `text-gold-400`, mono, right-aligned.

`memberShare` for column sums is computed inline from `expenses.flatMap(e => e.splits).filter(s => s.memberId === m.id).reduce((acc,s)=>acc+s.amount, 0)` — a small `useMemo` keeps it stable across hover state changes.

### Member colour assignment

Deterministic hash: a pure helper `getMemberColor(memberId: string): MemberColor` that hashes the UUID to an index in a fixed palette of ~8 colours. Same `memberId` always maps to the same colour, across sessions and devices.

- Helper file: `apps/rakoi-web/src/lib/member-color.ts`.
- Palette: 8 entries, each with `{ name: string, hex: string, tw: { text: string, bg: string, border: string, ring: string } }`. Tailwind classes use existing tokens where possible (e.g., `text-blue-400`, `bg-blue-400/15`, `border-blue-400/40`); hex is for the rare inline-tint usage on the VIEWING panel border. Concrete palette: blue, violet, emerald, amber, pink, cyan, lime, fuchsia (chosen for sufficient hue separation in dark mode; tuned during implementation).
- Hash: `[...memberId].reduce((acc, c) => acc * 31 + c.charCodeAt(0), 0) >>> 0` then `% palette.length`.
- Exposed as a memoised function (the hash is cheap; memoising avoids identity churn in renders).

If we later find a need for these colours elsewhere (charts, member badges), the palette can graduate to `@rakoi/web-ui`. For now it lives in `rakoi-web`.

### Currency formatting

Reuse `formatAmount(amount, currencyCode)` from `@/lib/format` for the VIEWING panel and tooltip values. The matrix cells themselves intentionally show only `(amount/100).toFixed(2)` (no currency prefix) to keep columns narrow — the currency is implied by the page-level "Total spent" stat and the `TOTAL` column header. The legend or a caption above the matrix can spell out "Amounts in `<currencyCode>`" once.

### Date formatting

Extract the existing `formatDate` helper from `index.tsx` (lines 43–48) into `@/lib/format` as part of this work, so the matrix can import it without re-defining: `Intl.DateTimeFormat("es-PE", { month: "short", day: "numeric" })`.

### Privacy mode

`getGroupBalances` already filters `expenses` for non-admin members of private groups: only expenses they paid for or are in the splits of are returned, and other members' names are anonymised to `"Miembro"`. The matrix simply renders whatever it receives:

- The columns will still show all members (they need to render the splits for the visible expenses), but most will be "Miembro" with the same fallback initial. Their colours are still deterministic by `memberId`, so two distinct anonymised members are visually distinguishable.
- Selecting another member's column in private mode is allowed (the user can still see what shares the matrix shows), but most columns will sum to a partial share number relative only to the visible-to-them expenses. This is acceptable — the same constraint applies to the existing Details drawer.

No matrix-specific privacy code is needed.

---

## Page integration

In `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`:

- Drop `recentExpenses` from the destructure on line 82.
- Replace the entire `{/* Recent Expenses Column */}` block (lines 188–239) with:

  ```tsx
  <ExpensesMatrix
    groupId={groupId}
    expenses={expenses}
    members={members}
    currentMemberId={currentMemberId}
    currencyCode={group.currencyCode}
  />
  ```

The two-column grid layout (`lg:grid-cols-2`) stays as-is. On mobile (single column) the matrix takes full width and its internal scroll engages.

The loader does not change — both `groupDetailQueryOptions` and `settlementsBalancesQueryOptions` are already pre-fetched.

---

## Tests

`apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`, mirroring the pattern of `details-drawer.test.tsx` (mock `@tanstack/react-router`'s `Link`, build fixtures inline). Coverage:

- **Renders the matrix grid** — given two expenses and three members, the description of each expense is in the document, the headers for all three members are present, and the total row sums to the expense amounts.
- **Cell semantics** — for an expense where one member has `split.amount > 0`, the formatted value is in the document; for an explicit `amount === 0` split entry, `—` appears in that cell; for a member with no split entry, `·` appears.
- **Payer indicator** — a member listed in `paidBy` has the `$` glyph in their cell. Two payers → two cells have the `$`. The accessible name / `aria-label` of the cell or its tooltip element includes the formatted paid amount.
- **VIEWING panel updates on column click** — initial state shows the current user's stats; clicking another column header switches the VIEWING panel name and the derivation formula.
- **Derivation panel math** — the formula's `share` chips sum to the displayed total, and `paid − share = net`. A member with zero participation across all visible expenses still renders a coherent derivation (`share = 0`, `net = paid`).
- **Empty state** — `expenses.length === 0` renders the empty-state card and does NOT render the matrix grid.
- **Determinism of member colour** — `getMemberColor("uuid-A")` returns the same palette entry across calls; two different ids are likely to differ but the test only asserts deterministic behaviour for a fixed id.
- **Edit button** — each expense row exposes an edit affordance with an accessible name (e.g., `aria-label="Edit <description>"`). The router-provided `<Link>` is mocked to a plain `<a>` (mirroring `details-drawer.test.tsx`); assert the rendered anchor's `to` prop / route target is `/groups/<groupId>/expenses/<id>/edit`.

A small unit test file for `member-color.ts` covers the hash determinism and palette-bound output. No tests are added for `getGroupBalances` (no behaviour changed) or `getGroupDetail` (only field removal — type-check is sufficient, plus any existing tests that referenced `recentExpenses` are updated to drop that field).

---

## Files

### Create

- `apps/rakoi-web/src/components/expenses-matrix.tsx` — the component.
- `apps/rakoi-web/src/lib/member-color.ts` — palette + hash helper.
- `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx` — component tests.
- `apps/rakoi-web/src/lib/__tests__/member-color.test.ts` — hash determinism test.

### Modify

- `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx` — remove "Recent Expenses" block, drop `recentExpenses` and `formatDate`/`PaidByAvatar` if unused, render `<ExpensesMatrix>`.
- `packages/application/src/groups/get-group-detail.ts` — remove `RecentExpense`, `recentExpenses` field, fetch + privacy filtering.
- `packages/application/src/groups/index.ts` — drop `RecentExpense` re-export if present.
- Any existing tests that read `result.data.recentExpenses` — drop those assertions.

### Delete

None directly, but if `formatDate` and `PaidByAvatar` lose their last consumer in `index.tsx`, remove them.

---

## Verification

1. `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` — clean.
2. `bun run test:web` — new tests pass, no regressions.
3. `bun run test:unit` — application-layer types still compile and existing tests pass.
4. Manual: open a group with several expenses, verify scroll behaviour (sticky first/last columns, sticky header/footer), pencil → edit page, multi-payer `$` + tooltip, column click switches VIEWING panel, derivation formula matches stats.

---

## Open questions / future work

- If the palette graduates to a shared design-system primitive, the helper moves to `@rakoi/web-ui`.
- Virtualisation of the expense rows for groups with many (50+) expenses — defer until we see the regression.
- A "compact" mode that collapses splits with `amount === 0` rows — defer.
- Switching the matrix between absolute and percentage view — out of scope.
