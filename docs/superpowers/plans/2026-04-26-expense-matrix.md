# Expense Matrix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "Recent Expenses" section on the group detail page with a 2D matrix view (expenses × members) showing every expense, every member's share, payer indicators, and a derivation panel that proves the math for the selected member.

**Architecture:** A single new client component `ExpensesMatrix` consumes data already loaded on the route via `settlementsBalancesQueryOptions`. A small helper module assigns deterministic per-member colors via a hash of `memberId`. The legacy `RecentExpense` type and its fetch are removed from the application layer; the rakoi-api contract is updated in the same pass to keep the public schema consistent.

**Tech Stack:** TypeScript + React 19 + TanStack Router/Query, `@rakoi/web-ui` (`@base-ui/react`-based), Tailwind, lucide-react, vitest + @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-04-26-expense-matrix-design.md`

---

## File Structure

### Create

| Path                                                               | Responsibility                         |
| ------------------------------------------------------------------ | -------------------------------------- |
| `apps/rakoi-web/src/lib/member-color.ts`                           | Deterministic palette + hash helper.   |
| `apps/rakoi-web/src/lib/__tests__/member-color.test.ts`            | Hash determinism + palette bound.      |
| `apps/rakoi-web/src/components/expenses-matrix.tsx`                | The component.                         |
| `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx` | Component behavior tests.              |
| `apps/rakoi-web/src/lib/__tests__/format.test.ts`                  | Tests for the new `formatDate` helper. |

### Modify

| Path                                                                 | Change                                                                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `apps/rakoi-web/src/lib/format.ts`                                   | Add `formatDate(date: Date): string`.                                                           |
| `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx` | Replace recent-expenses block with `<ExpensesMatrix>`; drop unused `formatDate`/`PaidByAvatar`. |
| `packages/application/src/groups/get-group-detail.ts`                | Remove `RecentExpense` type, `recentExpenses` field, fetch block, privacy filter.               |
| `packages/application/src/groups/index.ts`                           | Drop `RecentExpense` re-export.                                                                 |
| `apps/rakoi-web/src/server-functions/get-group.ts`                   | Drop `RecentExpense` re-export.                                                                 |
| `apps/rakoi-api/src/contract/groups.contract.ts`                     | Drop `recentExpenseSchema` and `recentExpenses` from `groupDetailResultSchema`.                 |

---

## Conventions used in this plan

- **Tests run with:** `bun run test:web` (everything) or `bun run test:web -- <name-pattern>` (filtered). Vitest auto-discovers `src/**/__tests__/**/*.test.{ts,tsx}`.
- **Type-check:** `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` for the web app, `bun run check-types` from the package directory for the application package.
- **Commit style:** matches existing repo (`feat(web): ...`, `chore(application): ...`, etc.). Each task ends with a single commit.
- **Out-of-order safety:** every "implement" step shows the **full file content** at that point, not a diff, since these tasks may be read out of order.

---

### Task 1: `formatDate` helper in `@/lib/format`

**Files:**

- Modify: `apps/rakoi-web/src/lib/format.ts`
- Create: `apps/rakoi-web/src/lib/__tests__/format.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/rakoi-web/src/lib/__tests__/format.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { formatDate } from "../format";

describe("formatDate", () => {
  it("formats a date in es-PE locale: short month + numeric day", () => {
    // Use mid-day UTC to avoid timezone-flips on the date boundary.
    const date = new Date("2026-04-08T12:00:00Z");
    const formatted = formatDate(date);
    expect(formatted.toLowerCase()).toContain("abr");
    expect(formatted).toContain("8");
  });
});
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `bun run test:web -- format`

Expected: FAIL with `formatDate is not a function` or "no exported member" error.

- [ ] **Step 3: Implement `formatDate`**

Replace `apps/rakoi-web/src/lib/format.ts` with:

```ts
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";

/**
 * Format centimos amount to display string with symbol and thousand separators.
 * e.g. formatAmount(1000025, "PEN") → "S/10,000.25"
 */
export function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  const [intPart, decPart] = value.split(".");
  const formatted = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${info.symbol}${formatted}${decPart !== undefined ? `.${decPart}` : ""}`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}
```

- [ ] **Step 4: Run the test — verify it passes**

Run: `bun run test:web -- format`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/format.ts apps/rakoi-web/src/lib/__tests__/format.test.ts
git commit -m "feat(web): add formatDate helper to lib/format"
```

---

### Task 2: `member-color` helper

**Files:**

- Create: `apps/rakoi-web/src/lib/member-color.ts`
- Create: `apps/rakoi-web/src/lib/__tests__/member-color.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/rakoi-web/src/lib/__tests__/member-color.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { getMemberColor, MEMBER_COLOR_PALETTE } from "../member-color";

describe("getMemberColor", () => {
  it("returns the same color for the same memberId", () => {
    const id = "0192ed40-1234-7000-aaaa-deadbeefcafe";
    expect(getMemberColor(id)).toEqual(getMemberColor(id));
  });

  it("returns a palette entry with text/bg/border/ring tailwind classes", () => {
    const color = getMemberColor("any-id");
    expect(typeof color.hex).toBe("string");
    expect(color.hex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(typeof color.tw.text).toBe("string");
    expect(typeof color.tw.bg).toBe("string");
    expect(typeof color.tw.border).toBe("string");
    expect(typeof color.tw.ring).toBe("string");
  });

  it("only ever returns members of the exported palette", () => {
    for (const id of ["a", "b", "c", "longer-id", "00000000-0000-0000-0000-000000000000"]) {
      expect(MEMBER_COLOR_PALETTE).toContain(getMemberColor(id));
    }
  });

  it("handles an empty string deterministically", () => {
    expect(getMemberColor("")).toEqual(getMemberColor(""));
  });
});
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `bun run test:web -- member-color`

Expected: FAIL — file does not exist.

- [ ] **Step 3: Implement the helper**

Create `apps/rakoi-web/src/lib/member-color.ts`:

```ts
export interface MemberColor {
  /** Lower-case 6-digit hex (e.g. "#60a5fa") for inline tints (border, ring on cards). */
  hex: string;
  /** Tailwind utility classes derived from the same palette entry. */
  tw: {
    /** e.g. "text-blue-400" */
    text: string;
    /** e.g. "bg-blue-400/15" — translucent background for selected/highlighted cells. */
    bg: string;
    /** e.g. "border-blue-400/40" — used on the VIEWING panel border. */
    border: string;
    /** e.g. "ring-blue-400/40" */
    ring: string;
  };
}

export const MEMBER_COLOR_PALETTE: ReadonlyArray<MemberColor> = [
  {
    hex: "#60a5fa",
    tw: { text: "text-blue-400", bg: "bg-blue-400/15", border: "border-blue-400/40", ring: "ring-blue-400/40" },
  },
  {
    hex: "#a78bfa",
    tw: { text: "text-violet-400", bg: "bg-violet-400/15", border: "border-violet-400/40", ring: "ring-violet-400/40" },
  },
  {
    hex: "#34d399",
    tw: { text: "text-emerald-400", bg: "bg-emerald-400/15", border: "border-emerald-400/40", ring: "ring-emerald-400/40" },
  },
  {
    hex: "#fbbf24",
    tw: { text: "text-amber-400", bg: "bg-amber-400/15", border: "border-amber-400/40", ring: "ring-amber-400/40" },
  },
  {
    hex: "#f472b6",
    tw: { text: "text-pink-400", bg: "bg-pink-400/15", border: "border-pink-400/40", ring: "ring-pink-400/40" },
  },
  {
    hex: "#22d3ee",
    tw: { text: "text-cyan-400", bg: "bg-cyan-400/15", border: "border-cyan-400/40", ring: "ring-cyan-400/40" },
  },
  {
    hex: "#a3e635",
    tw: { text: "text-lime-400", bg: "bg-lime-400/15", border: "border-lime-400/40", ring: "ring-lime-400/40" },
  },
  {
    hex: "#e879f9",
    tw: { text: "text-fuchsia-400", bg: "bg-fuchsia-400/15", border: "border-fuchsia-400/40", ring: "ring-fuchsia-400/40" },
  },
];

/**
 * Deterministically map a memberId to a palette entry.
 * Same `memberId` → same color across sessions and devices.
 */
export function getMemberColor(memberId: string): MemberColor {
  let hash = 0;
  for (let i = 0; i < memberId.length; i++) {
    hash = (hash * 31 + memberId.charCodeAt(i)) >>> 0;
  }
  const index = hash % MEMBER_COLOR_PALETTE.length;
  return MEMBER_COLOR_PALETTE[index]!;
}
```

> NOTE on Tailwind: the JIT must see the literal class strings to include them in the bundle. Because all classes are written out as literals here, the JIT will pick them up. Do not generate class strings dynamically (e.g., `` `text-${color}-400` ``) anywhere else.

- [ ] **Step 4: Run the test — verify it passes**

Run: `bun run test:web -- member-color`

Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/member-color.ts apps/rakoi-web/src/lib/__tests__/member-color.test.ts
git commit -m "feat(web): add deterministic member color palette helper"
```

---

### Task 3: `ExpensesMatrix` skeleton — header + empty state

**Files:**

- Create: `apps/rakoi-web/src/components/expenses-matrix.tsx`
- Create: `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`

- [ ] **Step 1: Write the failing tests for skeleton + empty state**

Create `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

import { ExpensesMatrix } from "../expenses-matrix";

const members: GroupMember[] = [
  {
    id: "m1",
    userId: "u1",
    displayName: "Alice",
    email: null,
    role: "admin",
    isOffline: false,
    inviteToken: null,
    balance: 0,
  },
  {
    id: "m2",
    userId: "u2",
    displayName: "Bob",
    email: null,
    role: "member",
    isOffline: false,
    inviteToken: null,
    balance: 0,
  },
];

describe("<ExpensesMatrix /> — skeleton", () => {
  it("renders the section heading", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={[]}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByRole("heading", { name: /expenses/i })).toBeInTheDocument();
  });

  it("renders an empty-state card when there are no expenses", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={[]}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/no expenses yet/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests — verify they fail**

Run: `bun run test:web -- expenses-matrix`

Expected: FAIL — file does not exist.

- [ ] **Step 3: Implement the skeleton component**

Create `apps/rakoi-web/src/components/expenses-matrix.tsx`:

```tsx
import { Card, CardContent } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

export function ExpensesMatrix({ expenses }: ExpensesMatrixProps) {
  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        {expenses.length > 0 && (
          <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
        )}
      </h2>
      {expenses.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `bun run test:web -- expenses-matrix`

Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/expenses-matrix.tsx apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx
git commit -m "feat(web): scaffold ExpensesMatrix component with empty state"
```

---

### Task 4: Render the matrix grid (header row + expense rows + footer + cell semantics)

**Files:**

- Modify: `apps/rakoi-web/src/components/expenses-matrix.tsx`
- Modify: `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`

- [ ] **Step 1: Add fixture and tests for the grid**

Append to `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx` (above closing line of file, after the existing `describe` block):

```tsx
const expenses: ExpenseRow[] = [
  {
    id: "e1",
    description: "Cena",
    amount: 3000,
    splitType: "equal",
    createdAt: new Date("2026-04-01T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 3000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1000, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 1000, extraAmount: 0 },
      { memberId: "m3", displayName: "Carol", amount: 1000, extraAmount: 0 },
    ],
  },
  {
    id: "e2",
    description: "Taxi",
    amount: 1500,
    splitType: "shared",
    createdAt: new Date("2026-04-02T12:00:00Z"),
    paidBy: [{ memberId: "m2", displayName: "Bob", amount: 1500 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 750, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 750, extraAmount: 0 },
      // m3 not in expense — no split entry
    ],
  },
  {
    id: "e3",
    description: "Cafe",
    amount: 1000,
    splitType: "custom",
    createdAt: new Date("2026-04-03T12:00:00Z"),
    paidBy: [{ memberId: "m1", displayName: "Alice", amount: 1000 }],
    splits: [
      { memberId: "m1", displayName: "Alice", amount: 1000, extraAmount: 0 },
      { memberId: "m2", displayName: "Bob", amount: 0, extraAmount: 0 }, // explicitly skipped
      { memberId: "m3", displayName: "Carol", amount: 0, extraAmount: 0 }, // explicitly skipped
    ],
  },
];

const threeMembers: GroupMember[] = [
  ...members,
  {
    id: "m3",
    userId: null,
    displayName: "Carol",
    email: null,
    role: "member",
    isOffline: true,
    inviteToken: null,
    balance: 0,
  },
];

describe("<ExpensesMatrix /> — grid", () => {
  it("renders one row per expense with description and date · splitType", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText("Cena")).toBeInTheDocument();
    expect(screen.getByText("Taxi")).toBeInTheDocument();
    expect(screen.getByText("Cafe")).toBeInTheDocument();
    // Date · splitType caption present (es-PE short month + day)
    expect(screen.getByText(/abr.*equal/i)).toBeInTheDocument();
    expect(screen.getByText(/abr.*shared/i)).toBeInTheDocument();
    expect(screen.getByText(/abr.*custom/i)).toBeInTheDocument();
  });

  it("shows column headers for each member", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Current user shows as "You"
    expect(screen.getByRole("button", { name: /you/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /bob/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /carol/i })).toBeInTheDocument();
  });

  it("renders cell semantics: numeric value, em-dash for skipped, dot for not-in-expense", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );

    // e1 cells: all three members participate at 10.00
    const tens = screen.getAllByText("10.00");
    expect(tens.length).toBeGreaterThanOrEqual(3);

    // e3 cells: m2 and m3 are explicitly skipped → "—" appears in their cells
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(2);

    // e2 cells: m3 has no split entry → "·" appears for that cell
    const dots = screen.getAllByText("·");
    expect(dots.length).toBeGreaterThanOrEqual(1);
  });

  it("renders the TOTAL column with each expense amount and the grand total", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Per-row totals
    expect(screen.getByText("30.00")).toBeInTheDocument();
    expect(screen.getByText("15.00")).toBeInTheDocument();
    // 1000 cents = 10.00 — same string as cell value, so just assert "55.00" grand total
    expect(screen.getByText("55.00")).toBeInTheDocument();
  });

  it("renders the COLUMN SUM footer for each member", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/column sum/i)).toBeInTheDocument();
    // m1 sum: 10 + 7.50 + 10 = 27.50
    expect(screen.getByText("27.50")).toBeInTheDocument();
    // m2 sum: 10 + 7.50 + 0 = 17.50
    expect(screen.getByText("17.50")).toBeInTheDocument();
    // m3 sum: 10 + 0 (not in e2) + 0 (skipped in e3) = 10.00 → already asserted via "10.00"
  });
});
```

- [ ] **Step 2: Run the tests — verify they fail**

Run: `bun run test:web -- expenses-matrix`

Expected: FAIL — grid renderings don't exist yet.

- [ ] **Step 3: Implement the grid**

Replace `apps/rakoi-web/src/components/expenses-matrix.tsx` with:

```tsx
import { useMemo } from "react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

export function ExpensesMatrix({
  expenses,
  members,
  currentMemberId,
}: ExpensesMatrixProps) {
  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(
    () => expenses.reduce((acc, e) => acc + e.amount, 0),
    [expenses],
  );

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      <Card className="overflow-hidden">
        <div className="overflow-auto max-h-[60vh]">
          <div
            className="grid text-xs"
            style={{ gridTemplateColumns: gridTemplate }}
          >
            {/* Header row */}
            <div className="px-3 py-2.5 bg-surface-muted border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              return (
                <button
                  key={m.id}
                  type="button"
                  className="flex flex-col items-center justify-center gap-1 py-2 bg-surface-muted border-b border-l border-border-subtle hover:bg-surface-hover"
                >
                  <Avatar size="sm">
                    <AvatarFallback className="bg-accent-muted text-accent text-[10px] font-bold">
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-[10px] font-semibold">
                    {isYou ? "You" : m.displayName}
                  </span>
                </button>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide">
              Total
            </div>

            {/* Expense rows */}
            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                expense={e}
                members={members}
              />
            ))}

            {/* Footer */}
            <div className="px-3 py-2.5 bg-surface-muted font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Column sum (= share)
            </div>
            {members.map((m) => (
              <div
                key={m.id}
                className="px-1 py-2 text-center bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-xs font-bold"
              >
                {(memberShares[m.id]! / 100).toFixed(2)}
              </div>
            ))}
            <div className="px-2 py-2 bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right">
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ExpenseGridRow({
  expense,
  members,
}: {
  expense: ExpenseRow;
  members: GroupMember[];
}) {
  return (
    <>
      {/* Description column */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border-subtle">
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
      </div>

      {/* Member cells */}
      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        return (
          <div
            key={m.id}
            className="px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs"
          >
            {has && <span>{(split!.amount / 100).toFixed(2)}</span>}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
          </div>
        );
      })}

      {/* Total column */}
      <div className="px-2 py-2.5 border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right bg-surface-muted/40">
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `bun run test:web -- expenses-matrix`

Expected: PASS (existing 2 + 5 new = 7 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/expenses-matrix.tsx apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx
git commit -m "feat(web): render ExpensesMatrix grid with cell semantics"
```

---

### Task 5: VIEWING panel + member-column click selection

**Files:**

- Modify: `apps/rakoi-web/src/components/expenses-matrix.tsx`
- Modify: `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`

- [ ] **Step 1: Add tests for VIEWING panel and selection**

Append to the test file:

```tsx
import { fireEvent } from "@testing-library/react";

describe("<ExpensesMatrix /> — VIEWING panel", () => {
  it("starts focused on the current user with PAID, SHARE, NET stats", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/your breakdown/i)).toBeInTheDocument();
    expect(screen.getByText(/paid/i)).toBeInTheDocument();
    expect(screen.getByText(/share/i)).toBeInTheDocument();
    expect(screen.getByText(/net/i)).toBeInTheDocument();
    // m1 paid 30 + 10 = 40.00 → S/40.00
    expect(screen.getByText("S/40.00")).toBeInTheDocument();
    // m1 share 10 + 7.50 + 10 = 27.50 → S/27.50
    expect(screen.getByText("S/27.50")).toBeInTheDocument();
    // net = 40 - 27.50 = +12.50
    expect(screen.getByText("+S/12.50")).toBeInTheDocument();
  });

  it("switches to another member when their column header is clicked", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /bob/i }));
    expect(screen.getByText(/bob's breakdown/i)).toBeInTheDocument();
    // Bob paid 15.00, share = 7.50 + 7.50 + 0 = 17.50 → net = -2.50
    expect(screen.getByText("S/15.00")).toBeInTheDocument();
    expect(screen.getByText("S/17.50")).toBeInTheDocument();
    expect(screen.getByText("−S/2.50")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests — verify they fail**

Run: `bun run test:web -- expenses-matrix`

Expected: FAIL — no VIEWING panel rendered yet.

- [ ] **Step 3: Implement the VIEWING panel + selection state**

Replace `apps/rakoi-web/src/components/expenses-matrix.tsx` with:

```tsx
import { useMemo, useState } from "react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatAmount, formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor } from "@/lib/member-color";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

interface MemberStats {
  paid: number;
  share: number;
  net: number;
}

function computeStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}

export function ExpensesMatrix({
  expenses,
  members,
  currentMemberId,
  currencyCode,
}: ExpensesMatrixProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(currentMemberId);

  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(
    () => expenses.reduce((acc, e) => acc + e.amount, 0),
    [expenses],
  );

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sel = members.find((m) => m.id === selectedMemberId) ?? members[0]!;
  const selStats = computeStats(sel.id, expenses);
  const selColor = getMemberColor(sel.id);
  const isYouSelected = sel.id === currentMemberId;

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      {/* VIEWING panel */}
      <Card className="mb-3" style={{ borderColor: `${selColor.hex}55` }}>
        <CardContent className="flex items-center gap-3 px-4 py-3">
          <Avatar size="md">
            <AvatarFallback className={`${selColor.tw.bg} ${selColor.tw.text} font-bold`}>
              {sel.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
              Viewing · click any column to switch
            </div>
            <div className="text-sm font-semibold text-fg truncate">
              {isYouSelected ? "Your breakdown" : `${sel.displayName}'s breakdown`}
            </div>
          </div>
          <div className="flex gap-3 font-mono tabular-nums text-right shrink-0">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Paid</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.paid, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Share</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.share, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Net</div>
              <div
                className={`text-sm font-display font-bold ${
                  selStats.net > 0
                    ? "text-positive"
                    : selStats.net < 0
                    ? "text-negative"
                    : "text-fg-muted"
                }`}
              >
                {formatNet(selStats.net, currencyCode)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Matrix */}
      <Card className="overflow-hidden">
        <div className="overflow-auto max-h-[60vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            {/* Header row */}
            <div className="px-3 py-2.5 bg-surface-muted border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle ${
                    isSelected ? color.tw.bg : "bg-surface-muted hover:bg-surface-hover"
                  }`}
                >
                  <Avatar size="sm">
                    <AvatarFallback className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}>
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {isYou ? "You" : m.displayName}
                  </span>
                </button>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide">
              Total
            </div>

            {/* Expense rows */}
            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                expense={e}
                members={members}
                selectedMemberId={selectedMemberId}
              />
            ))}

            {/* Footer */}
            <div className="px-3 py-2.5 bg-surface-muted font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Column sum (= share)
            </div>
            {members.map((m) => {
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <div
                  key={m.id}
                  className={`px-1 py-2 text-center border-l border-border-subtle font-mono tabular-nums text-xs font-bold ${color.tw.text} ${
                    isSelected ? color.tw.bg : "bg-surface-muted"
                  }`}
                >
                  {(memberShares[m.id]! / 100).toFixed(2)}
                </div>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right">
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ExpenseGridRow({
  expense,
  members,
  selectedMemberId,
}: {
  expense: ExpenseRow;
  members: GroupMember[];
  selectedMemberId: string;
}) {
  return (
    <>
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border-subtle">
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
      </div>

      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        const isSelectedColumn = m.id === selectedMemberId;
        const color = getMemberColor(m.id);
        return (
          <div
            key={m.id}
            className={`px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs ${
              isSelectedColumn ? color.tw.bg : ""
            }`}
          >
            {has && (
              <span className={isSelectedColumn ? `${color.tw.text} font-bold` : ""}>
                {(split!.amount / 100).toFixed(2)}
              </span>
            )}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
          </div>
        );
      })}

      <div className="px-2 py-2.5 border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right bg-surface-muted/40">
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `bun run test:web -- expenses-matrix`

Expected: PASS (all 9 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/expenses-matrix.tsx apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx
git commit -m "feat(web): add VIEWING panel and column-click selection to ExpensesMatrix"
```

---

### Task 6: Derivation panel + Legend

**Files:**

- Modify: `apps/rakoi-web/src/components/expenses-matrix.tsx`
- Modify: `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`

- [ ] **Step 1: Add tests for derivation panel and legend**

Append to the test file:

```tsx
describe("<ExpensesMatrix /> — derivation panel", () => {
  it("renders the share = ... = total formula for the selected member", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Derivation kicker
    expect(screen.getByText(/your balance/i)).toBeInTheDocument();
    // Share chips for m1: 10.00 (Cena), 7.50 (Taxi), 10.00 (Cafe)
    // We can assert the sequence of values appears.
    expect(screen.getByText(/share =/i)).toBeInTheDocument();
    // Net line: paid - share = net
    expect(screen.getByText(/net =/i)).toBeInTheDocument();
  });

  it("renders the legend with all four cell semantics", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    expect(screen.getByText(/legend/i)).toBeInTheDocument();
    expect(screen.getByText(/participated/i)).toBeInTheDocument();
    expect(screen.getByText(/explicitly skipped/i)).toBeInTheDocument();
    expect(screen.getByText(/not in this expense/i)).toBeInTheDocument();
    expect(screen.getByText(/paid the bill/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests — verify they fail**

Run: `bun run test:web -- expenses-matrix`

Expected: FAIL — derivation panel and legend not rendered.

- [ ] **Step 3: Implement derivation panel and legend**

Replace `apps/rakoi-web/src/components/expenses-matrix.tsx` with:

```tsx
import { useMemo, useState } from "react";
import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatAmount, formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor } from "@/lib/member-color";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

interface MemberStats {
  paid: number;
  share: number;
  net: number;
}

function computeStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}

export function ExpensesMatrix({
  expenses,
  members,
  currentMemberId,
  currencyCode,
}: ExpensesMatrixProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(currentMemberId);

  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(
    () => expenses.reduce((acc, e) => acc + e.amount, 0),
    [expenses],
  );

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sel = members.find((m) => m.id === selectedMemberId) ?? members[0]!;
  const selStats = computeStats(sel.id, expenses);
  const selColor = getMemberColor(sel.id);
  const isYouSelected = sel.id === currentMemberId;

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      {/* VIEWING panel */}
      <Card className="mb-3" style={{ borderColor: `${selColor.hex}55` }}>
        <CardContent className="flex items-center gap-3 px-4 py-3">
          <Avatar size="md">
            <AvatarFallback className={`${selColor.tw.bg} ${selColor.tw.text} font-bold`}>
              {sel.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
              Viewing · click any column to switch
            </div>
            <div className="text-sm font-semibold text-fg truncate">
              {isYouSelected ? "Your breakdown" : `${sel.displayName}'s breakdown`}
            </div>
          </div>
          <div className="flex gap-3 font-mono tabular-nums text-right shrink-0">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Paid</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.paid, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Share</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.share, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Net</div>
              <div
                className={`text-sm font-display font-bold ${
                  selStats.net > 0
                    ? "text-positive"
                    : selStats.net < 0
                    ? "text-negative"
                    : "text-fg-muted"
                }`}
              >
                {formatNet(selStats.net, currencyCode)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Matrix */}
      <Card className="overflow-hidden mb-3">
        <div className="overflow-auto max-h-[60vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            <div className="px-3 py-2.5 bg-surface-muted border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle ${
                    isSelected ? color.tw.bg : "bg-surface-muted hover:bg-surface-hover"
                  }`}
                >
                  <Avatar size="sm">
                    <AvatarFallback className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}>
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {isYou ? "You" : m.displayName}
                  </span>
                </button>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide">
              Total
            </div>

            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                expense={e}
                members={members}
                selectedMemberId={selectedMemberId}
              />
            ))}

            <div className="px-3 py-2.5 bg-surface-muted font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Column sum (= share)
            </div>
            {members.map((m) => {
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <div
                  key={m.id}
                  className={`px-1 py-2 text-center border-l border-border-subtle font-mono tabular-nums text-xs font-bold ${color.tw.text} ${
                    isSelected ? color.tw.bg : "bg-surface-muted"
                  }`}
                >
                  {(memberShares[m.id]! / 100).toFixed(2)}
                </div>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right">
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>

      {/* Derivation panel */}
      <Card
        className="mb-3 border-dashed"
        style={{ borderColor: `${selColor.hex}66` }}
      >
        <CardContent className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono mb-2">
            // {isYouSelected ? "Your" : `${sel.displayName}'s`} balance — derived from the column
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7">
            <span className="text-fg-muted">share =</span>
            {expenses.map((e, i) => {
              const split = e.splits.find((s) => s.memberId === sel.id);
              const v = split ? split.amount : 0;
              return (
                <span key={e.id} className="contents">
                  {i > 0 && <span className="text-fg-muted">+</span>}
                  <span
                    title={e.description}
                    className={`px-1.5 py-0.5 rounded ${
                      v > 0 ? `${selColor.tw.bg} ${selColor.tw.text}` : "bg-surface-muted text-fg-muted"
                    }`}
                  >
                    {expenseEmoji(e.description)} {(v / 100).toFixed(2)}
                  </span>
                </span>
              );
            })}
            <span className="text-fg-muted">=</span>
            <span className={`${selColor.tw.text} font-bold text-sm`}>
              {formatAmount(selStats.share, currencyCode)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7 mt-1">
            <span className="text-fg-muted">net = paid</span>
            <span className="text-fg">{formatAmount(selStats.paid, currencyCode)}</span>
            <span className="text-fg-muted">−</span>
            <span className="text-fg-muted">share</span>
            <span className="text-fg">{formatAmount(selStats.share, currencyCode)}</span>
            <span className="text-fg-muted">=</span>
            <span
              className={`font-bold text-sm ${
                selStats.net > 0
                  ? "text-positive"
                  : selStats.net < 0
                  ? "text-negative"
                  : "text-fg-muted"
              }`}
            >
              {formatNet(selStats.net, currencyCode)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Legend */}
      <div className="px-3 py-2 rounded-md bg-surface-muted border border-border-subtle text-[11px] text-fg-muted leading-relaxed">
        <strong className="text-accent">Legend:</strong>{" "}
        <span className="text-fg">2.50</span> = participated ·{" "}
        <span className="text-fg-muted">—</span> = explicitly skipped ·{" "}
        <span className="text-fg-muted opacity-50">·</span> = not in this expense ·{" "}
        <span className="text-gold-400">$</span> = paid the bill
      </div>
    </div>
  );
}

function ExpenseGridRow({
  expense,
  members,
  selectedMemberId,
}: {
  expense: ExpenseRow;
  members: GroupMember[];
  selectedMemberId: string;
}) {
  return (
    <>
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border-subtle">
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
      </div>

      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        const isSelectedColumn = m.id === selectedMemberId;
        const color = getMemberColor(m.id);
        return (
          <div
            key={m.id}
            className={`px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs ${
              isSelectedColumn ? color.tw.bg : ""
            }`}
          >
            {has && (
              <span className={isSelectedColumn ? `${color.tw.text} font-bold` : ""}>
                {(split!.amount / 100).toFixed(2)}
              </span>
            )}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
          </div>
        );
      })}

      <div className="px-2 py-2.5 border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right bg-surface-muted/40">
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `bun run test:web -- expenses-matrix`

Expected: PASS (11 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/expenses-matrix.tsx apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx
git commit -m "feat(web): add derivation panel and legend to ExpensesMatrix"
```

---

### Task 7: Edit pencil button + payer `$` indicator with tooltip

**Files:**

- Modify: `apps/rakoi-web/src/components/expenses-matrix.tsx`
- Modify: `apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx`

- [ ] **Step 1: Add tests for the edit link and payer indicator**

Append to the test file:

```tsx
describe("<ExpensesMatrix /> — edit affordance", () => {
  it("renders an edit link per expense pointing to the expense edit page", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );

    const editCena = screen.getByRole("link", { name: /edit cena/i });
    expect(editCena).toHaveAttribute("to", "/groups/$groupId/expenses/$expenseId/edit");
    // The Link mock spreads `params` as a JSON-ish attribute; assert the values are present.
    expect(editCena.getAttribute("params")).toContain("e1");

    const editTaxi = screen.getByRole("link", { name: /edit taxi/i });
    expect(editTaxi.getAttribute("params")).toContain("e2");
  });
});

describe("<ExpensesMatrix /> — payer indicator", () => {
  it("shows a payer marker in cells where the member is in paidBy", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // Two payers in the fixture: m1 paid e1 and e3, m2 paid e2 → 3 payer markers.
    const markers = screen.getAllByLabelText(/paid s\//i);
    expect(markers.length).toBe(3);
  });

  it("encodes the per-cell paid amount in the marker's accessible label", () => {
    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={expenses}
        members={threeMembers}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // m1 paid 30.00 on e1
    expect(screen.getByLabelText("Paid S/30.00")).toBeInTheDocument();
    // m2 paid 15.00 on e2
    expect(screen.getByLabelText("Paid S/15.00")).toBeInTheDocument();
    // m1 paid 10.00 on e3
    expect(screen.getByLabelText("Paid S/10.00")).toBeInTheDocument();
  });

  it("sums multiple paidBy entries for the same member into a single marker amount", () => {
    const multiPayer: ExpenseRow[] = [
      {
        id: "e-multi",
        description: "Split bill",
        amount: 5000,
        splitType: "shared",
        createdAt: new Date("2026-04-04T12:00:00Z"),
        paidBy: [
          { memberId: "m1", displayName: "Alice", amount: 2000 },
          { memberId: "m1", displayName: "Alice", amount: 1000 },
          { memberId: "m2", displayName: "Bob", amount: 2000 },
        ],
        splits: [
          { memberId: "m1", displayName: "Alice", amount: 2500, extraAmount: 0 },
          { memberId: "m2", displayName: "Bob", amount: 2500, extraAmount: 0 },
        ],
      },
    ];

    render(
      <ExpensesMatrix
        groupId="g1"
        expenses={multiPayer}
        members={members}
        currentMemberId="m1"
        currencyCode="PEN"
      />,
    );
    // m1's two paidBy rows summed: 2000 + 1000 = 30.00
    expect(screen.getByLabelText("Paid S/30.00")).toBeInTheDocument();
    // m2 alone: 20.00
    expect(screen.getByLabelText("Paid S/20.00")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests — verify they fail**

Run: `bun run test:web -- expenses-matrix`

Expected: FAIL — no edit link or payer indicator yet.

- [ ] **Step 3: Implement edit link and payer indicator**

Replace `apps/rakoi-web/src/components/expenses-matrix.tsx` with:

```tsx
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Card, CardContent, Avatar, AvatarFallback, Button } from "@rakoi/web-ui";
import { Pencil } from "lucide-react";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatAmount, formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor } from "@/lib/member-color";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

interface MemberStats {
  paid: number;
  share: number;
  net: number;
}

function computeStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

function paidByMember(expense: ExpenseRow, memberId: string): number {
  let total = 0;
  for (const p of expense.paidBy) if (p.memberId === memberId) total += p.amount;
  return total;
}

function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}

export function ExpensesMatrix({
  groupId,
  expenses,
  members,
  currentMemberId,
  currencyCode,
}: ExpensesMatrixProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(currentMemberId);

  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(
    () => expenses.reduce((acc, e) => acc + e.amount, 0),
    [expenses],
  );

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sel = members.find((m) => m.id === selectedMemberId) ?? members[0]!;
  const selStats = computeStats(sel.id, expenses);
  const selColor = getMemberColor(sel.id);
  const isYouSelected = sel.id === currentMemberId;

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      {/* VIEWING panel */}
      <Card className="mb-3" style={{ borderColor: `${selColor.hex}55` }}>
        <CardContent className="flex items-center gap-3 px-4 py-3">
          <Avatar size="md">
            <AvatarFallback className={`${selColor.tw.bg} ${selColor.tw.text} font-bold`}>
              {sel.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
              Viewing · click any column to switch
            </div>
            <div className="text-sm font-semibold text-fg truncate">
              {isYouSelected ? "Your breakdown" : `${sel.displayName}'s breakdown`}
            </div>
          </div>
          <div className="flex gap-3 font-mono tabular-nums text-right shrink-0">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Paid</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.paid, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Share</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.share, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Net</div>
              <div
                className={`text-sm font-display font-bold ${
                  selStats.net > 0
                    ? "text-positive"
                    : selStats.net < 0
                    ? "text-negative"
                    : "text-fg-muted"
                }`}
              >
                {formatNet(selStats.net, currencyCode)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Matrix */}
      <Card className="overflow-hidden mb-3">
        <div className="overflow-auto max-h-[60vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            <div className="px-3 py-2.5 bg-surface-muted border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle ${
                    isSelected ? color.tw.bg : "bg-surface-muted hover:bg-surface-hover"
                  }`}
                >
                  <Avatar size="sm">
                    <AvatarFallback className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}>
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {isYou ? "You" : m.displayName}
                  </span>
                </button>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide">
              Total
            </div>

            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                groupId={groupId}
                expense={e}
                members={members}
                selectedMemberId={selectedMemberId}
                currencyCode={currencyCode}
              />
            ))}

            <div className="px-3 py-2.5 bg-surface-muted font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Column sum (= share)
            </div>
            {members.map((m) => {
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <div
                  key={m.id}
                  className={`px-1 py-2 text-center border-l border-border-subtle font-mono tabular-nums text-xs font-bold ${color.tw.text} ${
                    isSelected ? color.tw.bg : "bg-surface-muted"
                  }`}
                >
                  {(memberShares[m.id]! / 100).toFixed(2)}
                </div>
              );
            })}
            <div className="px-2 py-2 bg-surface-muted border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right">
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>

      {/* Derivation panel */}
      <Card
        className="mb-3 border-dashed"
        style={{ borderColor: `${selColor.hex}66` }}
      >
        <CardContent className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono mb-2">
            // {isYouSelected ? "Your" : `${sel.displayName}'s`} balance — derived from the column
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7">
            <span className="text-fg-muted">share =</span>
            {expenses.map((e, i) => {
              const split = e.splits.find((s) => s.memberId === sel.id);
              const v = split ? split.amount : 0;
              return (
                <span key={e.id} className="contents">
                  {i > 0 && <span className="text-fg-muted">+</span>}
                  <span
                    title={e.description}
                    className={`px-1.5 py-0.5 rounded ${
                      v > 0 ? `${selColor.tw.bg} ${selColor.tw.text}` : "bg-surface-muted text-fg-muted"
                    }`}
                  >
                    {expenseEmoji(e.description)} {(v / 100).toFixed(2)}
                  </span>
                </span>
              );
            })}
            <span className="text-fg-muted">=</span>
            <span className={`${selColor.tw.text} font-bold text-sm`}>
              {formatAmount(selStats.share, currencyCode)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7 mt-1">
            <span className="text-fg-muted">net = paid</span>
            <span className="text-fg">{formatAmount(selStats.paid, currencyCode)}</span>
            <span className="text-fg-muted">−</span>
            <span className="text-fg-muted">share</span>
            <span className="text-fg">{formatAmount(selStats.share, currencyCode)}</span>
            <span className="text-fg-muted">=</span>
            <span
              className={`font-bold text-sm ${
                selStats.net > 0
                  ? "text-positive"
                  : selStats.net < 0
                  ? "text-negative"
                  : "text-fg-muted"
              }`}
            >
              {formatNet(selStats.net, currencyCode)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Legend */}
      <div className="px-3 py-2 rounded-md bg-surface-muted border border-border-subtle text-[11px] text-fg-muted leading-relaxed">
        <strong className="text-accent">Legend:</strong>{" "}
        <span className="text-fg">2.50</span> = participated ·{" "}
        <span className="text-fg-muted">—</span> = explicitly skipped ·{" "}
        <span className="text-fg-muted opacity-50">·</span> = not in this expense ·{" "}
        <span className="text-gold-400">$</span> = paid the bill
      </div>
    </div>
  );
}

function ExpenseGridRow({
  groupId,
  expense,
  members,
  selectedMemberId,
  currencyCode,
}: {
  groupId: string;
  expense: ExpenseRow;
  members: GroupMember[];
  selectedMemberId: string;
  currencyCode: string;
}) {
  return (
    <>
      <div className="group/row flex items-center gap-2 px-3 py-2.5 border-b border-border-subtle">
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
        <Link
          to="/groups/$groupId/expenses/$expenseId/edit"
          params={{ groupId, expenseId: expense.id }}
          aria-label={`Edit ${expense.description}`}
          className="no-underline shrink-0"
        >
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-fg-muted group-hover/row:text-accent"
          >
            <Pencil />
          </Button>
        </Link>
      </div>

      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        const isSelectedColumn = m.id === selectedMemberId;
        const color = getMemberColor(m.id);
        const paid = paidByMember(expense, m.id);
        const isPayer = paid > 0;
        return (
          <div
            key={m.id}
            className={`relative px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs ${
              isSelectedColumn ? color.tw.bg : ""
            }`}
          >
            {has && (
              <span className={isSelectedColumn ? `${color.tw.text} font-bold` : ""}>
                {(split!.amount / 100).toFixed(2)}
              </span>
            )}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
            {isPayer && (
              <span
                aria-label={`Paid ${formatAmount(paid, currencyCode)}`}
                title={`Paid ${formatAmount(paid, currencyCode)}`}
                className="absolute top-0.5 right-0.5 text-[9px] text-gold-400 font-bold"
              >
                $
              </span>
            )}
          </div>
        );
      })}

      <div className="px-2 py-2.5 border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right bg-surface-muted/40">
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `bun run test:web -- expenses-matrix`

Expected: PASS (15 tests).

> If `Button` from `@rakoi/web-ui` does not accept `size="icon-sm"`, drop the `Button` wrapper and replace it with a plain `<button>` styled by Tailwind: `className="rounded-md p-1 text-fg-muted hover:text-accent hover:bg-surface-hover transition-colors"`. Adjust the test if the resulting role changes.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/expenses-matrix.tsx apps/rakoi-web/src/components/__tests__/expenses-matrix.test.tsx
git commit -m "feat(web): add edit link and payer indicator to ExpensesMatrix"
```

---

### Task 8: Sticky positioning for first/last column and header/footer

**Files:**

- Modify: `apps/rakoi-web/src/components/expenses-matrix.tsx`

This task is structural CSS only — no behavior tests added. Verify visually after Task 9 wires the route.

- [ ] **Step 1: Add sticky styling**

Sticky positioning is applied at the cell level via Tailwind utilities. Each cell needs a background color (otherwise content shows through during scroll). Apply this in `apps/rakoi-web/src/components/expenses-matrix.tsx` — replace the file with:

```tsx
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Card, CardContent, Avatar, AvatarFallback, Button } from "@rakoi/web-ui";
import { Pencil } from "lucide-react";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { formatAmount, formatDate } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import { getMemberColor } from "@/lib/member-color";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

interface MemberStats {
  paid: number;
  share: number;
  net: number;
}

function computeStats(memberId: string, expenses: ExpenseRow[]): MemberStats {
  let paid = 0;
  let share = 0;
  for (const e of expenses) {
    for (const p of e.paidBy) if (p.memberId === memberId) paid += p.amount;
    for (const s of e.splits) if (s.memberId === memberId) share += s.amount;
  }
  return { paid, share, net: paid - share };
}

function paidByMember(expense: ExpenseRow, memberId: string): number {
  let total = 0;
  for (const p of expense.paidBy) if (p.memberId === memberId) total += p.amount;
  return total;
}

function formatNet(amount: number, currencyCode: string): string {
  if (amount === 0) return formatAmount(0, currencyCode);
  if (amount > 0) return `+${formatAmount(amount, currencyCode)}`;
  return `−${formatAmount(Math.abs(amount), currencyCode)}`;
}

// Tailwind utility shorthands for sticky cells. Each sticky cell needs a
// background color and a z-index so content scrolling beneath it does not
// show through. We have four "layers":
//   - sticky-left      (z 10): first-column cells in the body
//   - sticky-right     (z 10): last-column cells in the body
//   - sticky-top       (z 20): header row, non-corner
//   - sticky-bottom    (z 20): footer row, non-corner
//   - sticky-corner    (z 30): four corners (top-left, top-right, bottom-left, bottom-right)
const STICKY_LEFT = "sticky left-0 z-10 bg-surface";
const STICKY_RIGHT = "sticky right-0 z-10 bg-surface";
const STICKY_TOP = "sticky top-0 z-20 bg-surface-muted";
const STICKY_BOTTOM = "sticky bottom-0 z-20 bg-surface-muted";
const STICKY_CORNER_TL = "sticky top-0 left-0 z-30 bg-surface-muted";
const STICKY_CORNER_TR = "sticky top-0 right-0 z-30 bg-surface-muted";
const STICKY_CORNER_BL = "sticky bottom-0 left-0 z-30 bg-surface-muted";
const STICKY_CORNER_BR = "sticky bottom-0 right-0 z-30 bg-surface-muted";

export function ExpensesMatrix({
  groupId,
  expenses,
  members,
  currentMemberId,
  currencyCode,
}: ExpensesMatrixProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(currentMemberId);

  const memberShares = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const m of members) sums[m.id] = 0;
    for (const e of expenses) {
      for (const s of e.splits) {
        if (s.memberId in sums) sums[s.memberId]! += s.amount;
      }
    }
    return sums;
  }, [members, expenses]);

  const grandTotal = useMemo(
    () => expenses.reduce((acc, e) => acc + e.amount, 0),
    [expenses],
  );

  if (expenses.length === 0) {
    return (
      <div>
        <h2 className="font-display font-bold text-base text-fg mb-2">Expenses</h2>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const sel = members.find((m) => m.id === selectedMemberId) ?? members[0]!;
  const selStats = computeStats(sel.id, expenses);
  const selColor = getMemberColor(sel.id);
  const isYouSelected = sel.id === currentMemberId;

  const gridTemplate = `minmax(200px, 1fr) repeat(${members.length}, minmax(72px, 1fr)) minmax(80px, auto)`;

  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
      </h2>

      {/* VIEWING panel */}
      <Card className="mb-3" style={{ borderColor: `${selColor.hex}55` }}>
        <CardContent className="flex items-center gap-3 px-4 py-3">
          <Avatar size="md">
            <AvatarFallback className={`${selColor.tw.bg} ${selColor.tw.text} font-bold`}>
              {sel.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono">
              Viewing · click any column to switch
            </div>
            <div className="text-sm font-semibold text-fg truncate">
              {isYouSelected ? "Your breakdown" : `${sel.displayName}'s breakdown`}
            </div>
          </div>
          <div className="flex gap-3 font-mono tabular-nums text-right shrink-0">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Paid</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.paid, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Share</div>
              <div className="text-sm text-fg font-display font-bold">
                {formatAmount(selStats.share, currencyCode)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-fg-muted">Net</div>
              <div
                className={`text-sm font-display font-bold ${
                  selStats.net > 0
                    ? "text-positive"
                    : selStats.net < 0
                    ? "text-negative"
                    : "text-fg-muted"
                }`}
              >
                {formatNet(selStats.net, currencyCode)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Matrix */}
      <Card className="overflow-hidden mb-3">
        <div className="overflow-auto max-h-[60vh] lg:max-h-[60vh] sm:max-h-[50vh]">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridTemplate }}>
            {/* Header row */}
            <div className={`px-3 py-2.5 border-b border-r border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px] ${STICKY_CORNER_TL}`}>
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const isYou = m.id === currentMemberId;
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle ${STICKY_TOP} ${
                    isSelected ? color.tw.bg : "hover:bg-surface-hover"
                  }`}
                >
                  <Avatar size="sm">
                    <AvatarFallback className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}>
                      {m.displayName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {isYou ? "You" : m.displayName}
                  </span>
                </button>
              );
            })}
            <div className={`px-2 py-2 border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide ${STICKY_CORNER_TR}`}>
              Total
            </div>

            {/* Expense rows */}
            {expenses.map((e) => (
              <ExpenseGridRow
                key={e.id}
                groupId={groupId}
                expense={e}
                members={members}
                selectedMemberId={selectedMemberId}
                currencyCode={currencyCode}
              />
            ))}

            {/* Footer */}
            <div className={`px-3 py-2.5 border-r border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px] ${STICKY_CORNER_BL}`}>
              Column sum (= share)
            </div>
            {members.map((m) => {
              const isSelected = m.id === selectedMemberId;
              const color = getMemberColor(m.id);
              return (
                <div
                  key={m.id}
                  className={`px-1 py-2 text-center border-l border-border-subtle font-mono tabular-nums text-xs font-bold ${color.tw.text} ${STICKY_BOTTOM} ${
                    isSelected ? color.tw.bg : ""
                  }`}
                >
                  {(memberShares[m.id]! / 100).toFixed(2)}
                </div>
              );
            })}
            <div className={`px-2 py-2 border-l border-border-subtle font-mono tabular-nums text-sm font-bold text-gold-400 text-right ${STICKY_CORNER_BR}`}>
              {(grandTotal / 100).toFixed(2)}
            </div>
          </div>
        </div>
      </Card>

      {/* Derivation panel */}
      <Card
        className="mb-3 border-dashed"
        style={{ borderColor: `${selColor.hex}66` }}
      >
        <CardContent className="px-4 py-3">
          <div className="text-[10px] uppercase tracking-widest text-fg-muted font-mono mb-2">
            // {isYouSelected ? "Your" : `${sel.displayName}'s`} balance — derived from the column
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7">
            <span className="text-fg-muted">share =</span>
            {expenses.map((e, i) => {
              const split = e.splits.find((s) => s.memberId === sel.id);
              const v = split ? split.amount : 0;
              return (
                <span key={e.id} className="contents">
                  {i > 0 && <span className="text-fg-muted">+</span>}
                  <span
                    title={e.description}
                    className={`px-1.5 py-0.5 rounded ${
                      v > 0 ? `${selColor.tw.bg} ${selColor.tw.text}` : "bg-surface-muted text-fg-muted"
                    }`}
                  >
                    {expenseEmoji(e.description)} {(v / 100).toFixed(2)}
                  </span>
                </span>
              );
            })}
            <span className="text-fg-muted">=</span>
            <span className={`${selColor.tw.text} font-bold text-sm`}>
              {formatAmount(selStats.share, currencyCode)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-xs leading-7 mt-1">
            <span className="text-fg-muted">net = paid</span>
            <span className="text-fg">{formatAmount(selStats.paid, currencyCode)}</span>
            <span className="text-fg-muted">−</span>
            <span className="text-fg-muted">share</span>
            <span className="text-fg">{formatAmount(selStats.share, currencyCode)}</span>
            <span className="text-fg-muted">=</span>
            <span
              className={`font-bold text-sm ${
                selStats.net > 0
                  ? "text-positive"
                  : selStats.net < 0
                  ? "text-negative"
                  : "text-fg-muted"
              }`}
            >
              {formatNet(selStats.net, currencyCode)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Legend */}
      <div className="px-3 py-2 rounded-md bg-surface-muted border border-border-subtle text-[11px] text-fg-muted leading-relaxed">
        <strong className="text-accent">Legend:</strong>{" "}
        <span className="text-fg">2.50</span> = participated ·{" "}
        <span className="text-fg-muted">—</span> = explicitly skipped ·{" "}
        <span className="text-fg-muted opacity-50">·</span> = not in this expense ·{" "}
        <span className="text-gold-400">$</span> = paid the bill
      </div>
    </div>
  );
}

function ExpenseGridRow({
  groupId,
  expense,
  members,
  selectedMemberId,
  currencyCode,
}: {
  groupId: string;
  expense: ExpenseRow;
  members: GroupMember[];
  selectedMemberId: string;
  currencyCode: string;
}) {
  return (
    <>
      <div className={`group/row flex items-center gap-2 px-3 py-2.5 border-b border-r border-border-subtle ${STICKY_LEFT}`}>
        <span className="text-base shrink-0">{expenseEmoji(expense.description)}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-fg truncate">{expense.description}</div>
          <div className="text-[10px] text-fg-muted font-mono">
            {formatDate(expense.createdAt)} · {expense.splitType}
          </div>
        </div>
        <Link
          to="/groups/$groupId/expenses/$expenseId/edit"
          params={{ groupId, expenseId: expense.id }}
          aria-label={`Edit ${expense.description}`}
          className="no-underline shrink-0"
        >
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-fg-muted group-hover/row:text-accent"
          >
            <Pencil />
          </Button>
        </Link>
      </div>

      {members.map((m) => {
        const split = expense.splits.find((s) => s.memberId === m.id);
        const has = split && split.amount > 0;
        const skipped = split && split.amount === 0;
        const isSelectedColumn = m.id === selectedMemberId;
        const color = getMemberColor(m.id);
        const paid = paidByMember(expense, m.id);
        const isPayer = paid > 0;
        return (
          <div
            key={m.id}
            className={`relative px-1 py-2.5 text-center border-b border-l border-border-subtle font-mono tabular-nums text-xs ${
              isSelectedColumn ? color.tw.bg : "bg-surface"
            }`}
          >
            {has && (
              <span className={isSelectedColumn ? `${color.tw.text} font-bold` : ""}>
                {(split!.amount / 100).toFixed(2)}
              </span>
            )}
            {skipped && <span className="text-fg-muted">—</span>}
            {!split && <span className="text-fg-muted opacity-50">·</span>}
            {isPayer && (
              <span
                aria-label={`Paid ${formatAmount(paid, currencyCode)}`}
                title={`Paid ${formatAmount(paid, currencyCode)}`}
                className="absolute top-0.5 right-0.5 text-[9px] text-gold-400 font-bold"
              >
                $
              </span>
            )}
          </div>
        );
      })}

      <div className={`px-2 py-2.5 border-b border-l border-border-subtle font-mono tabular-nums text-xs text-gold-400 text-right ${STICKY_RIGHT}`}>
        {(expense.amount / 100).toFixed(2)}
      </div>
    </>
  );
}
```

- [ ] **Step 2: Run all tests — verify they still pass**

Run: `bun run test:web -- expenses-matrix`

Expected: PASS (all 15 tests). Sticky positioning is CSS-only and does not change rendered text.

- [ ] **Step 3: Commit**

```bash
git add apps/rakoi-web/src/components/expenses-matrix.tsx
git commit -m "feat(web): make ExpensesMatrix grid sticky on first/last column and header/footer"
```

---

### Task 9: Wire `ExpensesMatrix` into the route + drop recent-expenses UI

**Files:**

- Modify: `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`

The route still imports `recentExpenses` from `response.data`. The application layer still returns it. We're keeping the application layer consistent for now (Task 10 cleans it up). This task only swaps the UI.

- [ ] **Step 1: Replace the recent-expenses block with `<ExpensesMatrix>`**

In `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`:

1. Remove the local `formatDate` function (lines 43–48) and the `PaidByAvatar` component (lines 362–375) — both become unused.
2. Drop `recentExpenses` from the destructuring on line 82.
3. Replace the entire "Recent Expenses Column" block (lines 188–239) with `<ExpensesMatrix>`.
4. Add the import.

The full edited file (lines 1–14, then the relevant region) should look like:

```tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Button,
  Card,
  CardContent,
  Skeleton,
  Badge,
  Drawer,
  DrawerContent,
} from "@rakoi/web-ui";
import { ArrowLeft, Plus, BarChart3, Repeat, Lock, Settings, Users } from "lucide-react";
import { useState, lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { formatAmount } from "@/lib/format";
import { ExpensesMatrix } from "@/components/expenses-matrix";
```

(Note: `Avatar` and `AvatarFallback` are dropped from `@rakoi/web-ui` imports because `PaidByAvatar` is removed.)

The two-column layout block becomes:

```tsx
{/* Two-column layout on desktop: Settlements + Expenses Matrix */}
<div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
  {/* Settlements Column */}
  <div>
    <SettlementsSection
      groupId={groupId}
      currentMemberId={currentMemberId}
      currencyCode={group.currencyCode}
    />
  </div>

  {/* Expenses Matrix */}
  <div>
    <ExpensesMatrix
      groupId={groupId}
      expenses={expenses}
      members={members}
      currentMemberId={currentMemberId}
      currencyCode={group.currencyCode}
    />
  </div>
</div>
```

The destructuring on what was line 82 becomes:

```tsx
const { group, members, currentMemberId } = response.data;
```

(Drop `recentExpenses`. `expenses`, `memberBreakdown`, `totalExpenses` from `balancesResponse.data` continue to be derived as before.)

- [ ] **Step 2: Type-check the route**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`

Expected: clean. If `recentExpenses` is referenced elsewhere in the file the engineer missed, fix it.

- [ ] **Step 3: Run all rakoi-web tests**

Run: `bun run test:web`

Expected: PASS — `<ExpensesMatrix>` tests still pass; nothing else uses `recentExpenses` UI.

- [ ] **Step 4: Manual smoke test**

Start the dev server: `bun run dev --filter rakoi-web` and open a group with several expenses. Verify:

- Matrix renders in place of the old "Recent Expenses" list.
- VIEWING panel shows the current user's stats.
- Clicking another column header switches the panel.
- Pencil icon on each row navigates to the expense edit page.
- Sticky first/last column and header/footer behave correctly during scroll.
- `$` indicator appears on payer cells, tooltip shows the paid amount.
- Empty groups show the empty-state card.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx
git commit -m "feat(web): replace Recent Expenses list with ExpensesMatrix"
```

---

### Task 10: Remove `RecentExpense` from the application layer

**Files:**

- Modify: `packages/application/src/groups/get-group-detail.ts`

- [ ] **Step 1: Type-check baseline**

Run: `bun run check-types --filter @rakoi/application` (or `bunx tsc --noEmit` from `packages/application`).

Expected: clean (baseline before changes).

- [ ] **Step 2: Remove `RecentExpense` type, fetch, and privacy filter**

Replace `packages/application/src/groups/get-group-detail.ts` with:

```ts
import type {
  IGroupRepository,
  IGroupMemberRepository,
  IBalanceRepository,
  IExpenseRepository,
  IGroupInviteRepository,
} from "@rakoi/domain/repositories";
import type { Result } from "@rakoi/domain/types";

export type GroupDetail = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  inviteCode: string | null;
  inviteMaxUses: number | null;
  inviteUseCount: number;
  inviteExpiresAt: Date | null;
  totalExpenses: number;
  expenseCount: number;
  memberCount: number;
  userBalance: number;
  type: string;
  privacyMode: string;
};

export type GroupMember = {
  id: string;
  userId: string | null;
  displayName: string;
  email: string | null;
  role: string;
  isOffline: boolean;
  inviteToken: string | null;
  balance: number;
};

export type GroupDetailResult = {
  group: GroupDetail;
  members: GroupMember[];
  currentMemberId: string;
};

export type GetGroupDetailError =
  | { code: "NOT_MEMBER"; message: string }
  | { code: "GROUP_NOT_FOUND"; message: string }
  | { code: "INTERNAL_ERROR"; message: string };

export async function getGroupDetail(
  repos: {
    groupRepo: IGroupRepository;
    memberRepo: IGroupMemberRepository;
    balanceRepo: IBalanceRepository;
    expenseRepo: IExpenseRepository;
    inviteRepo: IGroupInviteRepository;
  },
  groupId: string,
  userId: string,
): Promise<Result<GroupDetailResult, GetGroupDetailError>> {
  try {
    const membership = await repos.memberRepo.verifyActiveMembership(groupId, userId);
    if (!membership) {
      return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
    }

    const group = await repos.groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } };
    }

    const [stats, memberCount, userBalance, invite] = await Promise.all([
      repos.expenseRepo.getStats(groupId),
      repos.memberRepo.getActiveMemberCount(groupId),
      repos.balanceRepo.getMemberBalance(groupId, membership.id),
      repos.inviteRepo.findActiveByGroupId(groupId),
    ]);

    const activeMembers = await repos.memberRepo.getActiveMembersWithUserInfo(groupId);
    const memberIds = activeMembers.map((m) => m.memberId);
    const memberBalances = await repos.balanceRepo.getAllMemberBalances(groupId, memberIds);

    const members: GroupMember[] = activeMembers.map((member) => ({
      id: member.memberId,
      userId: member.userId,
      displayName: member.displayName,
      email: member.email,
      role: member.role,
      isOffline: member.isOffline,
      inviteToken: member.inviteToken,
      balance: memberBalances[member.memberId]?.balance ?? 0,
    }));

    const detail: GroupDetail = {
      id: group.id,
      name: group.name,
      description: group.description,
      currencyCode: group.currencyCode,
      inviteCode: invite?.code ?? null,
      inviteMaxUses: invite?.maxUses ?? null,
      inviteUseCount: invite?.useCount ?? 0,
      inviteExpiresAt: invite?.expiresAt ?? null,
      totalExpenses: stats.totalExpenses,
      expenseCount: stats.expenseCount,
      memberCount,
      userBalance: userBalance.balance,
      type: group.type,
      privacyMode: group.privacyMode,
    };

    // Privacy filtering: in private mode, non-admins see anonymised member names.
    const isOwnerOrAdmin = group.createdById === userId || membership.role === "admin";
    const isPrivate = group.privacyMode === "private";

    let filteredMembers = members;
    if (isPrivate && !isOwnerOrAdmin) {
      filteredMembers = members.map((m) =>
        m.id === membership.id
          ? m
          : { ...m, displayName: "Miembro", email: null, inviteToken: null },
      );
    }

    return {
      data: {
        group: detail,
        members: filteredMembers,
        currentMemberId: membership.id,
      },
      error: null,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        fn: "useCase:getGroupDetail",
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }),
    );
    return {
      data: null,
      error: { code: "INTERNAL_ERROR", message: "Failed to load group details" },
    };
  }
}
```

- [ ] **Step 3: Type-check (will fail at the index re-export)**

Run: `bun run check-types --filter @rakoi/application`

Expected: FAIL — `packages/application/src/groups/index.ts` re-exports `RecentExpense` which no longer exists.

- [ ] **Step 4: Drop the re-export**

Replace `packages/application/src/groups/index.ts` with:

```ts
export { createGroup } from "./create-group";
export type { CreateGroupInput, CreateGroupError } from "./create-group";

export { listGroups } from "./list-groups";
export type { GroupSummary, MemberPreview, ListGroupsError } from "./list-groups";

export { getGroupDetail } from "./get-group-detail";
export type {
  GroupDetail,
  GroupMember,
  GroupDetailResult,
  GetGroupDetailError,
} from "./get-group-detail";
```

- [ ] **Step 5: Type-check application package**

Run: `bun run check-types --filter @rakoi/application`

Expected: clean.

- [ ] **Step 6: Run application tests**

Run: `bun run test:unit`

Expected: PASS — no application test referenced `RecentExpense`.

- [ ] **Step 7: Commit**

```bash
git add packages/application/src/groups/get-group-detail.ts packages/application/src/groups/index.ts
git commit -m "chore(application): remove RecentExpense from getGroupDetail"
```

---

### Task 11: Drop `RecentExpense` re-export and rakoi-api contract field

**Files:**

- Modify: `apps/rakoi-web/src/server-functions/get-group.ts`
- Modify: `apps/rakoi-api/src/contract/groups.contract.ts`

- [ ] **Step 1: Drop the web re-export**

Replace `apps/rakoi-web/src/server-functions/get-group.ts` with:

```ts
import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  ExpenseRepository,
  BalanceRepository,
} from "@rakoi/infra-db/repositories";
import { getGroupDetail } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

// Re-export types from application so existing consumers don't break
export type { GroupDetail, GroupMember } from "@rakoi/application/groups";

export const getGroup = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("getGroup", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const { groupId } = ctx.data;

      const result = await getGroupDetail(
        {
          groupRepo: new GroupRepository(db),
          memberRepo: new GroupMemberRepository(db),
          balanceRepo: new BalanceRepository(db),
          expenseRepo: new ExpenseRepository(db),
          inviteRepo: new GroupInviteRepository(db),
        },
        groupId,
        userId,
      );

      if (result.error) {
        throw Errors.notFound("Group");
      }

      return result.data;
    }),
  );
```

- [ ] **Step 2: Drop the rakoi-api contract field**

Edit `apps/rakoi-api/src/contract/groups.contract.ts`. Remove the `recentExpenseSchema` declaration (lines 206–213) and remove the `recentExpenses` field from `groupDetailResultSchema` (line 218). Result for that region:

```ts
const groupDetailResultSchema = z.object({
  group: groupDetailSchema,
  members: z.array(groupMemberDetailSchema),
  currentMemberId: z.string(),
});
```

- [ ] **Step 3: Type-check both apps**

Run in parallel:

- `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
- `bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json`

Expected: both clean.

- [ ] **Step 4: Run all rakoi-web tests**

Run: `bun run test:web`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/server-functions/get-group.ts apps/rakoi-api/src/contract/groups.contract.ts
git commit -m "chore: drop RecentExpense from web re-export and api contract"
```

---

### Task 12: Final verification

**Files:** none (verification only).

- [ ] **Step 1: Full type-check across changed projects**

Run in parallel:

- `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
- `bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json`
- `bun run check-types --filter @rakoi/application`

Expected: all clean.

- [ ] **Step 2: Run unit + web test suites**

Run:

- `bun run test:unit`
- `bun run test:web`

Expected: PASS.

- [ ] **Step 3: Search for any leftover references**

Run: `grep -rn "recentExpenses\|RecentExpense" apps packages --include='*.ts' --include='*.tsx' | grep -v node_modules`

Expected: no output.

- [ ] **Step 4: Manual end-to-end check in the browser**

Start `bun run dev --filter rakoi-web`. Walk through:

- Open a group with several expenses.
- Confirm the matrix replaces the old list.
- Click a member column → VIEWING panel and derivation panel update for that member.
- Click the pencil on an expense → navigates to `/groups/<id>/expenses/<id>/edit`.
- Hover over a payer cell → tooltip shows `Paid S/X.XX` for the correct amount.
- Open a group with no expenses → empty-state card renders.
- Check sticky behavior: scroll the matrix horizontally — first column (description) and last column (TOTAL) stay in place; scroll vertically — header row and footer row stay in place.
- Open a private group as a non-admin → only the user's own data is visible; matrix still renders.

- [ ] **Step 5: No-op commit (only if the prior steps surfaced fixes)**

If the verification surfaced fixes in Step 4 that required edits, commit them with an appropriate message. Otherwise the plan is complete.

---

## Self-Review Notes (recorded after writing this plan)

- Spec coverage check:
  - "Replace recent expenses with matrix" → Tasks 3–9.
  - "VIEWING panel" → Task 5.
  - "Matrix grid with sticky first/last column + header/footer" → Tasks 4 and 8.
  - "Cell semantics (—, ·, payer $)" → Tasks 4 and 7.
  - "Derivation panel + Legend" → Task 6.
  - "Edit pencil affordance" → Task 7.
  - "Member color hash" → Task 2.
  - "Cleanup of `RecentExpense`" → Tasks 10 and 11.
  - "Tests" → Tasks 1, 2, 3, 4, 5, 6, 7.
  - "rakoi-api contract update" → Task 11 (added during plan-writing after discovering the contract reference).

- Type consistency: the component props (`groupId`, `expenses`, `members`, `currentMemberId`, `currencyCode`) are stable across Tasks 3–9; helper signatures (`computeStats`, `paidByMember`, `formatNet`) appear together starting in Task 7 and remain stable in Task 8.

- Placeholder scan: no "TBD", "TODO", or "implement later" markers in the plan. The optional fallback in Task 7 Step 4 ("If `Button` doesn't accept `size=icon-sm`...") is a concrete alternative, not a placeholder.

- File structure: each new file has one responsibility (formatter, palette helper, component, route). The component file ends at ~370 lines, which is at the upper edge of comfortable but still focused — splitting into sub-components mid-implementation would have multiplied the redundant copies in this plan without adding clarity.
