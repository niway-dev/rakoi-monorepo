# Share Page Refresh — Design Spec

**Date:** 2026-04-30  
**Route:** `/s/$slug`  
**Goal:** Make the public share page more visually compelling to convert unauthenticated viewers into signups.

---

## Context

The share page (`/s/$slug`) is a public, unauthenticated view of a group's expense summary. It currently shows a plain stats card, a plain table for member balances, and settlement cards. The expense matrix grid was recently built for the authenticated group detail page and introduces colored member avatars, per-person columns, and a detailed breakdown view. This refresh uses those visual patterns to make the share page feel richer and more desirable.

---

## Layout (top to bottom)

1. **Header** — group name + "Shared expense summary" subtitle. No change.
2. **Total Expenses card** — total amount in gold, member count. No change.
3. **Member Breakdown** — visual refresh (see below).
4. **Expense Breakdown teaser** — new section with a blurred fake grid (see below).
5. **Settlements Needed** — no change.
6. **CTA card** — unauthenticated only. No change.
7. **Footer** — generated date + view count. No change.

---

## Member Breakdown — Visual Refresh

Replace the `<Table>` with a list of horizontal member cards. Each card is a single `<Card>` with:

- **Left:** Colored avatar (initial letter, color derived from `memberId` via `getMemberColor`)
- **Center:** Member display name (medium weight), paid/owed amounts as secondary `text-fg-muted` text below
- **Right:** Balance amount, color-coded: `text-positive` (green) for positive, `text-negative` (red) for negative, `text-fg-muted` for zero ("Settled")

Layout: `flex items-center gap-3 p-4`. Name + secondary stats stacked vertically in a `flex-col` div taking `flex-1`.

No functional change — same data, same server function. Purely visual.

---

## Expense Breakdown Teaser — New Section

### Purpose

Tease the full expense matrix to unauthenticated viewers. No real expense data is fetched or sent to the frontend.

### Rendering

A fake grid built entirely client-side from data already in the snapshot (`members` array — member IDs and display names).

**Structure:**

- Section header: `"Expense Breakdown"` with a `Lock` icon next to it
- A `<Card>` wrapping the grid + overlay, with `relative overflow-hidden`
- Grid columns: expense label column (left) + one column per member + total column (right)
- Grid rows: 5 fake expense rows
- Column headers: colored avatar + member initial, same visual as the matrix desktop headers, using `getMemberColor(memberId)`
- Fake cell values: deterministic numbers derived from a simple hash of `memberId + rowIndex` — same seed produces same values on every render, no hydration flicker. Values are formatted as currency amounts in the group's currency.
- Bottom row: column sums (sum of fake column values)

**Overlay (absolute, full coverage):**

- `backdrop-blur-sm` on the grid content
- Semi-transparent background: `bg-surface/80`
- Centered content:
  - `Lock` icon (medium, `text-fg-muted`)
  - Heading: `"See the full expense breakdown"`
  - Subtext: `"Sign up to see every expense, who paid what, and how amounts were split."`
  - `<Link to="/auth/signup">` → `<Button>Sign up free</Button>`
  - `<Link to="/auth/login">` → `<Button variant="outline">Log in</Button>`

### Data contract

No new server function or snapshot fields needed. The teaser reads only `data.members` (already in snapshot) and `data.currency` for formatting. Fake amounts are generated in a `useMemo` or a pure helper function.

### Fake amount generation

```
function fakeAmount(seed: string, row: number): number {
  // djb2-style hash of seed + row
  let h = 5381;
  const s = seed + row;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  // map to a reasonable expense share range: 500–9500 centimos (S/5.00–S/95.00)
  return 500 + (Math.abs(h) % 9000);
}
```

---

## Fake Grid Layout Detail

|                | Member A | Member B | ... | Total      |
| -------------- | -------- | -------- | --- | ---------- |
| Expense 1      | 38.50    | 38.50    | ... | 308.00     |
| Expense 2      | 25.60    | n/a      | ... | 102.40     |
| ...            |          |          |     |            |
| **Column sum** | 68.46    | 68.46    | ... | **670.02** |

- "n/a" cells: ~30% of cells are blank (also deterministic via hash)
- "PAID BY" highlight: one cell per row is the payer (deterministic via hash), shown with a different background tint
- These visual details match the real matrix appearance, making the teaser feel authentic

---

## Scope

**In scope:**

- Member Breakdown: replace table with member cards
- Add Expense Breakdown teaser section between Member Breakdown and Settlements
- Teaser uses only existing snapshot data (no new server fields)

**Out of scope:**

- Any change to the snapshot data structure or server function
- Any change to authenticated group pages
- Mobile-specific matrix layout (teaser uses same grid for all viewports — it's blurred anyway)
- The `SeeDetailsDialog` ("See details" button in header) — not touched

---

## Files Affected

- `apps/rakoi-web/src/routes/s/$slug.tsx` — main file, add teaser component, refactor member cards
- No new server functions, no new packages

---

## Testing

- Update `apps/rakoi-web/src/components/__tests__/share-summary-modal.test.tsx` if it tests the breakdown table (the table is being replaced)
- New unit test for the `fakeAmount` helper (pure function, easy to test)
- Visual verification at `http://localhost:3001/s/reunion-19-april-q37qtnmq`
