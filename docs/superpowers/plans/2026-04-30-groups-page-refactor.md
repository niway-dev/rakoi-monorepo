# `/groups` Page Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current single-column `/groups` page with a two-pane SPA — left sidebar (group list with auto-segmented sections by debt status + global summary tiles) and right pane (preview of the selected group). Mobile collapses to a full-screen sheet that swaps to the preview when a row is tapped.

**Architecture:** Thin route owns selection/filter/search state; sidebar content and preview pane are composed from focused presentational components. A purpose-built `GroupsShell` handles desktop two-pane layout + mobile sheet swap (built on `@rakoi/web-ui` `Dialog`, no new deps). All client-side filtering — no URL changes on row select. Preview balances fetched on-demand via TanStack Query keyed on `selectedId`.

**Tech Stack:** React 19, TanStack Router + Query, TanStack Start server functions, Tailwind v4 (config-in-CSS), `@rakoi/web-ui` (base-ui under the hood), Drizzle (no schema changes), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-04-30-groups-page-refactor-design.md`

**Spec deviations:**

- The spec called for vendoring shadcn's Sidebar primitive. We're building a purpose-built `GroupsShell` instead — same shadcn-style UX, ~150 LOC vs ~700, no new deps, scoped to the groups page. Generalize on second consumer per CLAUDE.md.
- The spec called for adding `expenseCount` AND `totalSpent` to `GroupSummary`. `totalSpent` already exists as `totalExpenses`. Only `expenseCount` needs to be added.

**Hard constraints from project memory:**

- TDD is the policy (CLAUDE.md). Failing test first; impl after.
- Never auto-commit — every "commit" step is a suggestion the user runs.
- No long-running processes — verify with one-shot `tsc --noEmit` and `bun run test:unit` / `bun run test:web`. Do NOT start `bun run dev` or `vitest --watch`.
- Never run `db:push` or migrations.
- Server-functions files must export only `createServerFn` results at the top level.

---

## File Structure

**Added:**

```
apps/rakoi-web/src/
├── components/groups/
│   ├── groups-shell.tsx                     Layout: desktop two-pane / mobile dialog. Owns "is open" state.
│   ├── use-groups-shell.ts                  Context + hook for shell state (open, isMobile, close).
│   ├── groups-sidebar.tsx                   Composes the entire left panel.
│   ├── groups-sidebar-header.tsx            Title + Create / Join CTA pair.
│   ├── groups-summary-tiles.tsx             Two interactive tiles (You owe / Owed to you).
│   ├── groups-search.tsx                    Search input with ⌘K hint.
│   ├── groups-segment.tsx                   Colored section header wrapper.
│   ├── groups-list-row.tsx                  Single row: emoji + name + members + balance.
│   ├── groups-preview-pane.tsx              Right-pane router (empty / preview / mobile back-header).
│   ├── groups-preview-header.tsx            Emoji + name + meta + "Open group" CTA.
│   ├── groups-preview-balance-hero.tsx      Balance + Settle/Request CTA.
│   ├── groups-preview-members.tsx           Per-member balance list (uses getGroupBalances).
│   ├── groups-preview-empty-state.tsx       Right pane when nothing selected.
│   └── __tests__/                           Co-located tests per component.
├── lib/groups/
│   ├── group-category.ts                    CATEGORY_ICONS map (moved from inline in old route).
│   ├── groups-summary.ts                    Pure: groups → { youOwe, owedToYou, ... }.
│   ├── groups-segments.ts                   Pure: groups → { actionNeeded, theyOweYou, settled }.
│   └── __tests__/                           Co-located tests.
└── hooks/
    └── use-group-balances.ts                queryOptions + hook for getGroupBalances per group.
```

**Modified:**

```
packages/application/src/groups/list-groups.ts            Add `expenseCount: number` to GroupSummary.
packages/application/src/groups/__tests__/list-groups.test.ts   Assert new field.
apps/rakoi-web/src/routes/_authenticated/groups/index.tsx       Full rewrite (thin route).
packages/web-ui/src/styles.css                            Add --color-warning + -muted + -border tokens.
```

**Reused (no changes):**

```
apps/rakoi-web/src/lib/member-color.ts        getMemberColor() — already exists with exact palette.
apps/rakoi-web/src/lib/format.ts              formatAmount, formatNet.
apps/rakoi-web/src/server-functions/get-group-balances.ts   For preview members section.
```

---

## Phase 1 — Backend: expose `expenseCount`

### Task 1: Add `expenseCount` to `GroupSummary`

**Files:**

- Modify: `packages/application/src/groups/list-groups.ts`
- Modify: `packages/application/src/groups/__tests__/list-groups.test.ts`

- [ ] **Step 1: Update the failing test first**

In `packages/application/src/groups/__tests__/list-groups.test.ts`, inside the `"returns summaries with member previews and balance"` test, add a new assertion right after the existing `expect(summary.totalExpenses).toBe(9000);`:

```ts
expect(summary.expenseCount).toBe(3);
```

The mock for `expenseRepo.getStatsByGroupIds` already returns `{ g1: { totalExpenses: 9000, expenseCount: 3 } }`, so the only thing to verify is that the use case forwards `expenseCount` to the summary.

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:unit -- list-groups
```

Expected: 1 failed test with `expect(received).toBe(expected) // received: undefined, expected: 3`.

- [ ] **Step 3: Add the field to the type and the mapping**

In `packages/application/src/groups/list-groups.ts`:

Add `expenseCount: number;` to `GroupSummary`:

```ts
export type GroupSummary = {
  id: string;
  name: string;
  description: string | null;
  currencyCode: string;
  category: string;
  memberCount: number;
  totalExpenses: number;
  expenseCount: number;
  userBalance: number;
  pinnedAt: Date | null;
  importantAt: Date | null;
  archivedAt: Date | null;
  memberPreviews: MemberPreview[];
};
```

In the `summaries` map inside `listGroups()`, after the `totalExpenses` line, add:

```ts
expenseCount: allStats[group.id]?.expenseCount ?? 0,
```

- [ ] **Step 4: Run test to verify it passes**

```bash
bun run test:unit -- list-groups
```

Expected: all tests pass.

- [ ] **Step 5: Typecheck**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

Expected: no errors. (`GroupSummary` is re-exported from the server function and consumed by the existing route — adding a non-optional field is a breaking change for any constructor of `GroupSummary` outside the use case, but no consumer constructs them.)

- [ ] **Step 6: Commit**

```bash
git add packages/application/src/groups/list-groups.ts packages/application/src/groups/__tests__/list-groups.test.ts
git commit -m "feat(application): expose expenseCount on GroupSummary"
```

---

## Phase 2 — Pure utilities (TDD)

### Task 2: `lib/groups/group-category.ts` — move CATEGORY_ICONS

**Files:**

- Create: `apps/rakoi-web/src/lib/groups/group-category.ts`
- Create: `apps/rakoi-web/src/lib/groups/__tests__/group-category.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/rakoi-web/src/lib/groups/__tests__/group-category.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { getCategoryIcon, CATEGORY_ICONS } from "../group-category";

describe("getCategoryIcon", () => {
  it("returns the icon entry for a known category", () => {
    expect(getCategoryIcon("travel")).toBe(CATEGORY_ICONS.travel);
  });

  it("falls back to 'other' when category is unknown", () => {
    expect(getCategoryIcon("not-a-real-category")).toBe(CATEGORY_ICONS.other);
  });

  it("falls back to 'other' when category is empty", () => {
    expect(getCategoryIcon("")).toBe(CATEGORY_ICONS.other);
  });

  it("each entry exposes both emoji and bg classes", () => {
    for (const key of Object.keys(CATEGORY_ICONS)) {
      const entry = CATEGORY_ICONS[key as keyof typeof CATEGORY_ICONS];
      expect(entry.emoji.length).toBeGreaterThan(0);
      expect(entry.bg.length).toBeGreaterThan(0);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:unit -- group-category
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create the module**

Create `apps/rakoi-web/src/lib/groups/group-category.ts`:

```ts
export type CategoryIcon = { emoji: string; bg: string };

export const CATEGORY_ICONS = {
  travel: { emoji: "✈️", bg: "bg-blue-950/40" },
  home: { emoji: "🏠", bg: "bg-orange-950/40" },
  food: { emoji: "🍽️", bg: "bg-amber-950/40" },
  beach: { emoji: "🏖️", bg: "bg-cyan-950/40" },
  grocery: { emoji: "🛒", bg: "bg-green-950/40" },
  other: { emoji: "💰", bg: "bg-zinc-800/60" },
} as const satisfies Record<string, CategoryIcon>;

export function getCategoryIcon(category: string): CategoryIcon {
  return (CATEGORY_ICONS as Record<string, CategoryIcon>)[category] ?? CATEGORY_ICONS.other;
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:unit -- group-category
```

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/groups/group-category.ts apps/rakoi-web/src/lib/groups/__tests__/group-category.test.ts
git commit -m "feat(web): extract CATEGORY_ICONS to lib/groups/group-category"
```

---

### Task 3: `lib/groups/groups-summary.ts` — pure aggregation

**Files:**

- Create: `apps/rakoi-web/src/lib/groups/groups-summary.ts`
- Create: `apps/rakoi-web/src/lib/groups/__tests__/groups-summary.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/rakoi-web/src/lib/groups/__tests__/groups-summary.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { computeGroupsSummary } from "../groups-summary";

const stub = (id: string, balance: number) => ({ id, userBalance: balance });

describe("computeGroupsSummary", () => {
  it("returns zeros for empty input", () => {
    expect(computeGroupsSummary([])).toEqual({
      youOwe: 0,
      owedToYou: 0,
      oweGroups: 0,
      owedGroups: 0,
      settledGroups: 0,
      totalGroups: 0,
    });
  });

  it("sums positives into owedToYou and negatives into youOwe", () => {
    const result = computeGroupsSummary([
      stub("a", 1000),
      stub("b", -500),
      stub("c", 250),
      stub("d", -750),
      stub("e", 0),
    ]);
    expect(result.owedToYou).toBe(1250);
    expect(result.youOwe).toBe(1250);
    expect(result.owedGroups).toBe(2);
    expect(result.oweGroups).toBe(2);
    expect(result.settledGroups).toBe(1);
    expect(result.totalGroups).toBe(5);
  });

  it("treats zero balance as settled, not owed/owe", () => {
    const result = computeGroupsSummary([stub("a", 0), stub("b", 0)]);
    expect(result.settledGroups).toBe(2);
    expect(result.owedToYou).toBe(0);
    expect(result.youOwe).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:unit -- groups-summary
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/lib/groups/groups-summary.ts`:

```ts
export type GroupBalanceLike = { userBalance: number };

export type GroupsSummary = {
  youOwe: number;
  owedToYou: number;
  oweGroups: number;
  owedGroups: number;
  settledGroups: number;
  totalGroups: number;
};

export function computeGroupsSummary(groups: readonly GroupBalanceLike[]): GroupsSummary {
  let youOwe = 0;
  let owedToYou = 0;
  let oweGroups = 0;
  let owedGroups = 0;
  let settledGroups = 0;
  for (const g of groups) {
    if (g.userBalance > 0) {
      owedToYou += g.userBalance;
      owedGroups++;
    } else if (g.userBalance < 0) {
      youOwe += -g.userBalance;
      oweGroups++;
    } else {
      settledGroups++;
    }
  }
  return { youOwe, owedToYou, oweGroups, owedGroups, settledGroups, totalGroups: groups.length };
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:unit -- groups-summary
```

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/groups/groups-summary.ts apps/rakoi-web/src/lib/groups/__tests__/groups-summary.test.ts
git commit -m "feat(web): add computeGroupsSummary aggregation"
```

---

### Task 4: `lib/groups/groups-segments.ts` — pure segmentation + filtering

**Files:**

- Create: `apps/rakoi-web/src/lib/groups/groups-segments.ts`
- Create: `apps/rakoi-web/src/lib/groups/__tests__/groups-segments.test.ts`

- [ ] **Step 1: Write the failing test**

Create `apps/rakoi-web/src/lib/groups/__tests__/groups-segments.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { segmentGroups, applyGroupsFilter } from "../groups-segments";

const g = (id: string, balance: number, name = id) => ({ id, name, userBalance: balance });

describe("segmentGroups", () => {
  it("buckets groups by balance sign", () => {
    const result = segmentGroups([g("a", -100), g("b", 200), g("c", 0), g("d", -50)]);
    expect(result.actionNeeded.map((x) => x.id)).toEqual(["a", "d"]);
    expect(result.theyOweYou.map((x) => x.id)).toEqual(["b"]);
    expect(result.settled.map((x) => x.id)).toEqual(["c"]);
  });

  it("returns empty arrays for empty input", () => {
    expect(segmentGroups([])).toEqual({ actionNeeded: [], theyOweYou: [], settled: [] });
  });
});

describe("applyGroupsFilter", () => {
  const groups = [g("a", -100), g("b", 200), g("c", 0)];

  it("returns all groups when filter is 'all'", () => {
    expect(applyGroupsFilter(groups, "all", "")).toEqual(groups);
  });

  it("returns only debit groups when filter is 'owe'", () => {
    expect(applyGroupsFilter(groups, "owe", "").map((x) => x.id)).toEqual(["a"]);
  });

  it("returns only credit groups when filter is 'owed'", () => {
    expect(applyGroupsFilter(groups, "owed", "").map((x) => x.id)).toEqual(["b"]);
  });

  it("filters by name substring (case-insensitive)", () => {
    const named = [g("a", 0, "Salida a Playa"), g("b", 0, "Viaje Cusco"), g("c", 0, "Almuerzo")];
    expect(applyGroupsFilter(named, "all", "playa").map((x) => x.id)).toEqual(["a"]);
    expect(applyGroupsFilter(named, "all", "CUSCO").map((x) => x.id)).toEqual(["b"]);
  });

  it("combines filter and search", () => {
    const named = [g("a", -100, "Trip A"), g("b", -200, "Trip B"), g("c", 100, "Trip A2")];
    const result = applyGroupsFilter(named, "owe", "trip a");
    expect(result.map((x) => x.id)).toEqual(["a"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:unit -- groups-segments
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/lib/groups/groups-segments.ts`:

```ts
export type GroupSegmentable = { id: string; name: string; userBalance: number };

export type GroupsFilter = "all" | "owe" | "owed";

export type GroupsSegments<T extends GroupSegmentable> = {
  actionNeeded: T[];
  theyOweYou: T[];
  settled: T[];
};

export function segmentGroups<T extends GroupSegmentable>(groups: readonly T[]): GroupsSegments<T> {
  const actionNeeded: T[] = [];
  const theyOweYou: T[] = [];
  const settled: T[] = [];
  for (const g of groups) {
    if (g.userBalance < 0) actionNeeded.push(g);
    else if (g.userBalance > 0) theyOweYou.push(g);
    else settled.push(g);
  }
  return { actionNeeded, theyOweYou, settled };
}

export function applyGroupsFilter<T extends GroupSegmentable>(
  groups: readonly T[],
  filter: GroupsFilter,
  search: string,
): T[] {
  const needle = search.trim().toLowerCase();
  return groups.filter((g) => {
    if (filter === "owe" && g.userBalance >= 0) return false;
    if (filter === "owed" && g.userBalance <= 0) return false;
    if (needle && !g.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:unit -- groups-segments
```

Expected: 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/groups/groups-segments.ts apps/rakoi-web/src/lib/groups/__tests__/groups-segments.test.ts
git commit -m "feat(web): add segmentGroups + applyGroupsFilter"
```

---

## Phase 3 — Design tokens

### Task 5: Add `warning` color tokens to web-ui

**Files:**

- Modify: `packages/web-ui/src/styles.css`

- [ ] **Step 1: Locate the existing `--color-positive` block**

```bash
grep -n "color-positive" packages/web-ui/src/styles.css
```

Note the line number of `--color-positive: ...`.

- [ ] **Step 2: Add warning tokens immediately after the `--color-negative-border` line**

In `packages/web-ui/src/styles.css`, after the existing `--color-negative-border: ...;` line and before the next group, add:

```css
  --color-warning: oklch(0.83 0.16 86);
  --color-warning-muted: oklch(0.83 0.16 86 / 12%);
  --color-warning-border: oklch(0.83 0.16 86 / 25%);
```

(`oklch(0.83 0.16 86)` is the closest perceptual match to `#fbbf24` amber from the V7 mockup.)

If a comment block lists colors above the `:root` definitions (like the existing `#34D399 → ... positive`), add a matching entry there for documentation:

```
     #FBBF24 → oklch(0.83 0.16 86)  warning (amber)
```

- [ ] **Step 3: Verify the build still works**

```bash
bun run build --filter @rakoi/web-ui
```

Expected: clean build, dist regenerated. (Tailwind v4 picks up new `--color-*` tokens automatically as utility classes `text-warning`, `bg-warning`, `bg-warning-muted`, `border-warning-border`.)

- [ ] **Step 4: Commit**

```bash
git add packages/web-ui/src/styles.css
git commit -m "feat(web-ui): add warning color tokens (amber)"
```

---

## Phase 4 — Sidebar shell + state

### Task 6: `GroupsShell` and `useGroupsShell`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-shell.tsx`
- Create: `apps/rakoi-web/src/components/groups/use-groups-shell.ts`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-shell.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `apps/rakoi-web/src/components/groups/__tests__/groups-shell.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsShell } from "../groups-shell";
import { useGroupsShell } from "../use-groups-shell";

function MockMobile({ matches }: { matches: boolean }) {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches,
      media: q,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });
  return null;
}

function ShellConsumer() {
  const { isMobile, open, close, openSidebar } = useGroupsShell();
  return (
    <div>
      <span data-testid="is-mobile">{String(isMobile)}</span>
      <span data-testid="is-open">{String(open)}</span>
      <button onClick={close}>close</button>
      <button onClick={openSidebar}>open</button>
    </div>
  );
}

describe("GroupsShell", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: false,
      media: q,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  it("renders sidebar and content side-by-side on desktop", () => {
    render(
      <GroupsShell sidebar={<aside>SIDEBAR</aside>} content={<main>CONTENT</main>} />,
    );
    expect(screen.getByText("SIDEBAR")).toBeInTheDocument();
    expect(screen.getByText("CONTENT")).toBeInTheDocument();
  });

  it("exposes shell state to descendants via useGroupsShell", () => {
    render(
      <GroupsShell sidebar={<ShellConsumer />} content={<div>main</div>} />,
    );
    expect(screen.getByTestId("is-mobile")).toHaveTextContent("false");
    expect(screen.getByTestId("is-open")).toHaveTextContent("true");
  });

  it("close() and openSidebar() toggle open state", () => {
    render(
      <GroupsShell sidebar={<ShellConsumer />} content={<div>main</div>} />,
    );
    fireEvent.click(screen.getByText("close"));
    expect(screen.getByTestId("is-open")).toHaveTextContent("false");
    fireEvent.click(screen.getByText("open"));
    expect(screen.getByTestId("is-open")).toHaveTextContent("true");
  });
});
```

(The `MockMobile` helper definition above is included as a reference for future mobile-specific tests; the desktop tests use `matchMedia` returning `matches: false`.)

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-shell
```

Expected: FAIL — modules not found.

- [ ] **Step 3: Implement the context + hook**

Create `apps/rakoi-web/src/components/groups/use-groups-shell.ts`:

```ts
import { createContext, useContext } from "react";

export type GroupsShellContextValue = {
  isMobile: boolean;
  open: boolean;
  /** Close the sidebar (only meaningful on mobile). */
  close: () => void;
  /** Open the sidebar (only meaningful on mobile). */
  openSidebar: () => void;
};

export const GroupsShellContext = createContext<GroupsShellContextValue | null>(null);

export function useGroupsShell(): GroupsShellContextValue {
  const ctx = useContext(GroupsShellContext);
  if (!ctx) throw new Error("useGroupsShell must be used inside <GroupsShell>");
  return ctx;
}
```

- [ ] **Step 4: Implement the shell**

Create `apps/rakoi-web/src/components/groups/groups-shell.tsx`:

```tsx
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { GroupsShellContext, type GroupsShellContextValue } from "./use-groups-shell";

const MOBILE_BREAKPOINT = 768;

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches;
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => setIsMobile(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}

export type GroupsShellProps = {
  sidebar: ReactNode;
  content: ReactNode;
};

export function GroupsShell({ sidebar, content }: GroupsShellProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(true);

  const close = useCallback(() => setOpen(false), []);
  const openSidebar = useCallback(() => setOpen(true), []);

  const value = useMemo<GroupsShellContextValue>(
    () => ({ isMobile, open, close, openSidebar }),
    [isMobile, open, close, openSidebar],
  );

  if (isMobile) {
    return (
      <GroupsShellContext.Provider value={value}>
        <DialogPrimitive.Root open={open} onOpenChange={setOpen} modal={false}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Popup
              className="fixed inset-0 z-40 flex flex-col bg-bg outline-none data-open:animate-in data-closed:animate-out data-open:slide-in-from-left data-closed:slide-out-to-left"
            >
              {sidebar}
            </DialogPrimitive.Popup>
          </DialogPrimitive.Portal>
          <div className="min-h-screen w-full">{content}</div>
        </DialogPrimitive.Root>
      </GroupsShellContext.Provider>
    );
  }

  return (
    <GroupsShellContext.Provider value={value}>
      <div className="flex h-[calc(100vh-var(--app-header-height,0px))] w-full">
        <aside className="w-[360px] shrink-0 border-r border-border bg-bg flex flex-col overflow-hidden">
          {sidebar}
        </aside>
        <div className="flex-1 overflow-y-auto bg-bg-deep">{content}</div>
      </div>
    </GroupsShellContext.Provider>
  );
}
```

- [ ] **Step 5: Verify tests pass**

```bash
bun run test:web -- groups-shell
```

Expected: 3 tests pass.

- [ ] **Step 6: Typecheck**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add apps/rakoi-web/src/components/groups/
git commit -m "feat(web): add GroupsShell two-pane layout primitive"
```

---

## Phase 5 — Sidebar content components

### Task 7: `groups-summary-tiles.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-summary-tiles.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-summary-tiles.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-summary-tiles.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsSummaryTiles } from "../groups-summary-tiles";

const summary = {
  youOwe: 38352,
  owedToYou: 58773,
  oweGroups: 3,
  owedGroups: 4,
  settledGroups: 1,
  totalGroups: 8,
};

describe("GroupsSummaryTiles", () => {
  it("renders both tiles with formatted amounts and group counts", () => {
    render(
      <GroupsSummaryTiles summary={summary} filter="all" onFilterChange={() => {}} currencyCode="PEN" />,
    );
    expect(screen.getByText(/You owe/i)).toBeInTheDocument();
    expect(screen.getByText("−S/383.52")).toBeInTheDocument();
    expect(screen.getByText(/Owed to you/i)).toBeInTheDocument();
    expect(screen.getByText("S/587.73")).toBeInTheDocument();
    expect(screen.getByText("3 groups")).toBeInTheDocument();
    expect(screen.getByText("4 groups")).toBeInTheDocument();
  });

  it("clicking 'You owe' tile fires onFilterChange('owe')", () => {
    const onFilterChange = vi.fn();
    render(
      <GroupsSummaryTiles summary={summary} filter="all" onFilterChange={onFilterChange} currencyCode="PEN" />,
    );
    fireEvent.click(screen.getByRole("button", { name: /You owe/i }));
    expect(onFilterChange).toHaveBeenCalledWith("owe");
  });

  it("clicking active tile clears the filter", () => {
    const onFilterChange = vi.fn();
    render(
      <GroupsSummaryTiles summary={summary} filter="owe" onFilterChange={onFilterChange} currencyCode="PEN" />,
    );
    fireEvent.click(screen.getByRole("button", { name: /You owe/i }));
    expect(onFilterChange).toHaveBeenCalledWith("all");
  });

  it("uses singular 'group' when count is 1", () => {
    render(
      <GroupsSummaryTiles
        summary={{ ...summary, oweGroups: 1, owedGroups: 1 }}
        filter="all"
        onFilterChange={() => {}}
        currencyCode="PEN"
      />,
    );
    expect(screen.getAllByText("1 group")).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-summary-tiles
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/components/groups/groups-summary-tiles.tsx`:

```tsx
import { formatAmount } from "@/lib/format";
import type { GroupsSummary } from "@/lib/groups/groups-summary";
import type { GroupsFilter } from "@/lib/groups/groups-segments";

export type GroupsSummaryTilesProps = {
  summary: GroupsSummary;
  filter: GroupsFilter;
  onFilterChange: (next: GroupsFilter) => void;
  currencyCode: string;
};

export function GroupsSummaryTiles({
  summary,
  filter,
  onFilterChange,
  currencyCode,
}: GroupsSummaryTilesProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <SummaryTile
        label="You owe"
        amount={summary.youOwe}
        sign="negative"
        groupCount={summary.oweGroups}
        active={filter === "owe"}
        onClick={() => onFilterChange(filter === "owe" ? "all" : "owe")}
        currencyCode={currencyCode}
        accent="negative"
      />
      <SummaryTile
        label="Owed to you"
        amount={summary.owedToYou}
        sign="positive"
        groupCount={summary.owedGroups}
        active={filter === "owed"}
        onClick={() => onFilterChange(filter === "owed" ? "all" : "owed")}
        currencyCode={currencyCode}
        accent="positive"
      />
    </div>
  );
}

type SummaryTileProps = {
  label: string;
  amount: number;
  sign: "positive" | "negative";
  groupCount: number;
  active: boolean;
  onClick: () => void;
  currencyCode: string;
  accent: "positive" | "negative";
};

function SummaryTile({
  label, amount, sign, groupCount, active, onClick, currencyCode, accent,
}: SummaryTileProps) {
  const formatted = formatAmount(amount, currencyCode);
  const display = sign === "negative" && amount > 0 ? `−${formatted}` : formatted;
  const accentText = accent === "positive" ? "text-positive" : "text-negative";
  const accentBgActive = accent === "positive" ? "bg-positive-muted" : "bg-negative-muted";
  const accentBorderActive = accent === "positive" ? "border-positive-border" : "border-negative-border";
  const accentBorderIdle =
    accent === "positive" ? "border-positive/20" : "border-negative/20";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "text-left rounded-xl px-3 py-2.5 transition-colors border",
        active ? `${accentBgActive} ${accentBorderActive}` : `bg-transparent ${accentBorderIdle}`,
      ].join(" ")}
    >
      <div className="text-[9px] font-mono text-fg-muted tracking-wider uppercase mb-1">
        {label}
      </div>
      <div className={`text-lg font-bold font-mono tabular-nums leading-tight ${accentText}`}>
        {display}
      </div>
      <div className="text-[10px] text-fg-muted mt-1">
        {groupCount} {groupCount === 1 ? "group" : "groups"}
      </div>
    </button>
  );
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:web -- groups-summary-tiles
```

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-summary-tiles.tsx apps/rakoi-web/src/components/groups/__tests__/groups-summary-tiles.test.tsx
git commit -m "feat(web): add GroupsSummaryTiles"
```

---

### Task 8: `groups-segment.tsx` (section header wrapper)

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-segment.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-segment.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-segment.test.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsSegment } from "../groups-segment";

describe("GroupsSegment", () => {
  it("renders title, count, and children", () => {
    render(
      <GroupsSegment title="Action needed" count={3} accent="negative">
        <div>row 1</div>
        <div>row 2</div>
      </GroupsSegment>,
    );
    expect(screen.getByText("Action needed")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("row 1")).toBeInTheDocument();
    expect(screen.getByText("row 2")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-segment.test
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/components/groups/groups-segment.tsx`:

```tsx
import type { ReactNode } from "react";

export type GroupsSegmentAccent = "negative" | "positive" | "muted";

export type GroupsSegmentProps = {
  title: string;
  count: number;
  accent: GroupsSegmentAccent;
  muted?: boolean;
  children: ReactNode;
};

const ACCENT_CLASSES: Record<GroupsSegmentAccent, { dot: string; text: string }> = {
  negative: { dot: "bg-negative", text: "text-negative" },
  positive: { dot: "bg-positive", text: "text-positive" },
  muted: { dot: "bg-fg-muted", text: "text-fg-muted" },
};

export function GroupsSegment({ title, count, accent, muted, children }: GroupsSegmentProps) {
  const cls = ACCENT_CLASSES[accent];
  return (
    <section className={muted ? "mb-2 opacity-70" : "mb-2"}>
      <header className="px-4 pt-2.5 pb-1.5 flex items-center gap-2">
        <span className={`size-1.5 rounded-full ${cls.dot}`} aria-hidden />
        <span className={`text-[10px] font-bold font-mono tracking-wider uppercase ${cls.text}`}>
          {title}
        </span>
        <span className="text-[10px] text-fg-muted font-mono">{count}</span>
      </header>
      <div>{children}</div>
    </section>
  );
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:web -- groups-segment.test
```

Expected: 1 test passes.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-segment.tsx apps/rakoi-web/src/components/groups/__tests__/groups-segment.test.tsx
git commit -m "feat(web): add GroupsSegment section wrapper"
```

---

### Task 9: `groups-list-row.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-list-row.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-list-row.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-list-row.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsListRow } from "../groups-list-row";

const baseGroup = {
  id: "g1",
  name: "salida a playa",
  category: "beach",
  memberCount: 3,
  userBalance: 8220,
  currencyCode: "PEN",
};

describe("GroupsListRow", () => {
  it("renders name, member count, and signed balance", () => {
    render(<GroupsListRow group={baseGroup} selected={false} onSelect={() => {}} />);
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByText(/3 members/)).toBeInTheDocument();
    expect(screen.getByText("+S/82.20")).toBeInTheDocument();
  });

  it("uses negative formatting for negative balance", () => {
    render(
      <GroupsListRow
        group={{ ...baseGroup, userBalance: -3336 }}
        selected={false}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByText("−S/33.36")).toBeInTheDocument();
  });

  it("clicking the row fires onSelect with the group id", () => {
    const onSelect = vi.fn();
    render(<GroupsListRow group={baseGroup} selected={false} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /salida a playa/i }));
    expect(onSelect).toHaveBeenCalledWith("g1");
  });

  it("applies selected styling when selected is true", () => {
    render(<GroupsListRow group={baseGroup} selected={true} onSelect={() => {}} />);
    const button = screen.getByRole("button", { name: /salida a playa/i });
    expect(button).toHaveAttribute("data-selected", "true");
  });

  it("falls back to 'other' icon for unknown category", () => {
    render(
      <GroupsListRow
        group={{ ...baseGroup, category: "definitely-not-real" }}
        selected={false}
        onSelect={() => {}}
      />,
    );
    // 'other' icon is the bag-of-money emoji 💰
    expect(screen.getByText("💰")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-list-row
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/components/groups/groups-list-row.tsx`:

```tsx
import { formatNet } from "@/lib/format";
import { getCategoryIcon } from "@/lib/groups/group-category";

export type GroupsListRowGroup = {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  userBalance: number;
  currencyCode: string;
};

export type GroupsListRowProps = {
  group: GroupsListRowGroup;
  selected: boolean;
  onSelect: (id: string) => void;
};

export function GroupsListRow({ group, selected, onSelect }: GroupsListRowProps) {
  const icon = getCategoryIcon(group.category);
  const balanceColor =
    group.userBalance > 0
      ? "text-positive"
      : group.userBalance < 0
        ? "text-negative"
        : "text-fg-muted";
  return (
    <button
      type="button"
      data-selected={selected}
      onClick={() => onSelect(group.id)}
      className={[
        "w-full text-left flex items-center gap-2.5 px-3.5 py-2.5",
        "transition-colors cursor-pointer",
        selected
          ? "bg-surface-hi border-l-2 border-accent"
          : "border-l-2 border-transparent hover:bg-surface/50",
      ].join(" ")}
    >
      <div
        className={[
          "size-8 rounded-lg flex items-center justify-center text-base shrink-0",
          selected ? "bg-accent/10" : icon.bg,
        ].join(" ")}
      >
        {icon.emoji}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="text-[13px] font-semibold truncate flex-1">{group.name}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-fg-muted font-mono">
            {group.memberCount} members
          </span>
          <span className={`text-[11px] font-bold font-mono tabular-nums ${balanceColor}`}>
            {formatNet(group.userBalance, group.currencyCode)}
          </span>
        </div>
      </div>
    </button>
  );
}
```

Note: this uses `bg-surface-hi`, `bg-surface` — verify these exist in `packages/web-ui/src/styles.css`. If `bg-surface-hi` is missing, fall back to `bg-surface` for both states and rely on the border-left for selection feedback. (Run a quick `grep "color-surface" packages/web-ui/src/styles.css` to confirm.)

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:web -- groups-list-row
```

Expected: 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-list-row.tsx apps/rakoi-web/src/components/groups/__tests__/groups-list-row.test.tsx
git commit -m "feat(web): add GroupsListRow"
```

---

### Task 10: `groups-search.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-search.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-search.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-search.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsSearch } from "../groups-search";

describe("GroupsSearch", () => {
  it("renders the input with the value", () => {
    render(<GroupsSearch value="abc" onChange={() => {}} />);
    expect(screen.getByPlaceholderText(/Search groups/i)).toHaveValue("abc");
  });

  it("calls onChange when typing", () => {
    const onChange = vi.fn();
    render(<GroupsSearch value="" onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText(/Search groups/i), { target: { value: "playa" } });
    expect(onChange).toHaveBeenCalledWith("playa");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-search
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/components/groups/groups-search.tsx`:

```tsx
import { Search } from "lucide-react";

export type GroupsSearchProps = {
  value: string;
  onChange: (next: string) => void;
};

export function GroupsSearch({ value, onChange }: GroupsSearchProps) {
  return (
    <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-surface-lo">
      <Search className="size-3.5 text-fg-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search groups..."
        className="bg-transparent border-none outline-none text-fg text-xs flex-1 font-sans placeholder:text-fg-muted"
      />
      <kbd className="text-[10px] px-1.5 py-px border border-border rounded text-fg-muted font-mono">
        ⌘K
      </kbd>
    </label>
  );
}
```

(`bg-surface-lo` — verify with grep; fall back to `bg-surface/50` if missing.)

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:web -- groups-search
```

Expected: 2 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-search.tsx apps/rakoi-web/src/components/groups/__tests__/groups-search.test.tsx
git commit -m "feat(web): add GroupsSearch"
```

---

### Task 11: `groups-sidebar-header.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-sidebar-header.tsx`

This component composes the title, the active-group count, and the existing `CreateGroupDialog` and `JoinGroupDialog`. The dialogs are already defined inline in the current `routes/_authenticated/groups/index.tsx`. We will extract them in the same step.

- [ ] **Step 1: Extract `CreateGroupDialog` and `JoinGroupDialog` into separate files**

Create `apps/rakoi-web/src/components/groups/create-group-dialog.tsx`:

Copy the entire `function CreateGroupDialog()` block (lines ~388–464 in the current `routes/_authenticated/groups/index.tsx`) into this file. Add at the top:

```tsx
import { useState } from "react";
import { toast } from "sonner";
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger, Input, Label, Textarea,
} from "@rakoi/web-ui";
import { Plus } from "lucide-react";
import { useCreateGroup } from "@/hooks/use-groups";
import { captureException } from "@/lib/analytics";

export function CreateGroupDialog({ trigger }: { trigger?: React.ReactNode }) {
  // ...body identical to the current inline impl, but DialogTrigger may receive a custom trigger
  // via the `trigger` prop instead of the hardcoded "Create group" button. If `trigger` is omitted,
  // render the original Button.
}
```

Repeat for `JoinGroupDialog` → `apps/rakoi-web/src/components/groups/join-group-dialog.tsx`.

Both should accept an optional `trigger` prop so the sidebar header can pass its own (smaller, inline) buttons.

- [ ] **Step 2: Implement the header**

Create `apps/rakoi-web/src/components/groups/groups-sidebar-header.tsx`:

```tsx
import { Plus, UserPlus } from "lucide-react";
import { CreateGroupDialog } from "./create-group-dialog";
import { JoinGroupDialog } from "./join-group-dialog";

export type GroupsSidebarHeaderProps = {
  totalGroups: number;
};

export function GroupsSidebarHeader({ totalGroups }: GroupsSidebarHeaderProps) {
  return (
    <div className="px-4 pt-4 pb-3 border-b border-border space-y-3">
      <div>
        <div className="text-base font-bold tracking-tight">My groups</div>
        <div className="text-[11px] text-fg-muted mt-0.5">{totalGroups} active</div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <CreateGroupDialog
          trigger={
            <button
              type="button"
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-accent/40 bg-gradient-to-br from-accent/15 to-accent/5 text-left cursor-pointer text-fg"
            >
              <span className="size-7 rounded-md bg-accent text-fg-inverse flex items-center justify-center shrink-0">
                <Plus className="size-4" strokeWidth={2.4} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-bold text-accent leading-tight">
                  Start a new group
                </span>
                <span className="block text-[10.5px] text-fg-muted mt-0.5 truncate">
                  Split a trip, dinner, or rent
                </span>
              </span>
            </button>
          }
        />
        <JoinGroupDialog
          trigger={
            <button
              type="button"
              title="Join with invite code"
              className="flex flex-col items-center justify-center gap-0.5 px-3 rounded-lg border border-border text-fg-muted cursor-pointer min-w-14"
            >
              <UserPlus className="size-3.5" />
              <span className="text-[10px]">Join</span>
            </button>
          }
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Quick render test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-sidebar-header.test.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsSidebarHeader } from "../groups-sidebar-header";

describe("GroupsSidebarHeader", () => {
  it("renders title and active group count", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GroupsSidebarHeader totalGroups={8} />
      </QueryClientProvider>,
    );
    expect(screen.getByText("My groups")).toBeInTheDocument();
    expect(screen.getByText("8 active")).toBeInTheDocument();
    expect(screen.getByText("Start a new group")).toBeInTheDocument();
    expect(screen.getByText("Join")).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Run all related tests**

```bash
bun run test:web -- groups-sidebar-header create-group-dialog join-group-dialog
```

Expected: pass. (If the existing extracted dialogs had no tests, no tests for them yet — that's fine.)

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/
git commit -m "feat(web): extract Create/JoinGroup dialogs and add GroupsSidebarHeader"
```

---

### Task 12: `groups-sidebar.tsx` — composes the entire left panel

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-sidebar.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-sidebar.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-sidebar.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsShell } from "../groups-shell";
import { GroupsSidebar } from "../groups-sidebar";

const groups = [
  { id: "g1", name: "salida a playa", category: "beach", memberCount: 3,
    userBalance: 8220, currencyCode: "PEN" },
  { id: "g2", name: "prueba 2", category: "other", memberCount: 3,
    userBalance: -33336, currencyCode: "PEN" },
  { id: "g3", name: "depa miraflores", category: "home", memberCount: 3,
    userBalance: 0, currencyCode: "PEN" },
];

beforeEach(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: false, media: q, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
    addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

describe("GroupsSidebar", () => {
  it("renders all three segments with the right counts", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GroupsShell
          sidebar={
            <GroupsSidebar
              groups={groups}
              currencyCode="PEN"
              filter="all"
              onFilterChange={() => {}}
              search=""
              onSearchChange={() => {}}
              selectedId={null}
              onSelectGroup={() => {}}
            />
          }
          content={<div />}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Action needed")).toBeInTheDocument();
    expect(screen.getByText("They owe you")).toBeInTheDocument();
    expect(screen.getByText("Settled up")).toBeInTheDocument();
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByText("depa miraflores")).toBeInTheDocument();
  });

  it("hides the settled segment when a non-all filter is active", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <GroupsShell
          sidebar={
            <GroupsSidebar
              groups={groups}
              currencyCode="PEN"
              filter="owe"
              onFilterChange={() => {}}
              search=""
              onSearchChange={() => {}}
              selectedId={null}
              onSelectGroup={() => {}}
            />
          }
          content={<div />}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByText("Settled up")).not.toBeInTheDocument();
    expect(screen.queryByText("They owe you")).not.toBeInTheDocument();
    expect(screen.getByText("Action needed")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-sidebar.test
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `apps/rakoi-web/src/components/groups/groups-sidebar.tsx`:

```tsx
import { useMemo } from "react";
import type { GroupsListRowGroup } from "./groups-list-row";
import { GroupsListRow } from "./groups-list-row";
import { GroupsSegment } from "./groups-segment";
import { GroupsSidebarHeader } from "./groups-sidebar-header";
import { GroupsSummaryTiles } from "./groups-summary-tiles";
import { GroupsSearch } from "./groups-search";
import { useGroupsShell } from "./use-groups-shell";
import {
  applyGroupsFilter,
  segmentGroups,
  type GroupsFilter,
} from "@/lib/groups/groups-segments";
import { computeGroupsSummary } from "@/lib/groups/groups-summary";

export type GroupsSidebarProps = {
  groups: readonly GroupsListRowGroup[];
  currencyCode: string;
  filter: GroupsFilter;
  onFilterChange: (next: GroupsFilter) => void;
  search: string;
  onSearchChange: (next: string) => void;
  selectedId: string | null;
  onSelectGroup: (id: string) => void;
};

export function GroupsSidebar({
  groups, currencyCode, filter, onFilterChange,
  search, onSearchChange, selectedId, onSelectGroup,
}: GroupsSidebarProps) {
  const { isMobile, close } = useGroupsShell();
  const summary = useMemo(() => computeGroupsSummary(groups), [groups]);
  const filtered = useMemo(
    () => applyGroupsFilter(groups, filter, search),
    [groups, filter, search],
  );
  const segments = useMemo(() => segmentGroups(filtered), [filtered]);

  const handleSelect = (id: string) => {
    onSelectGroup(id);
    if (isMobile) close();
  };

  return (
    <div className="flex flex-col h-full bg-bg overflow-hidden">
      <GroupsSidebarHeader totalGroups={summary.totalGroups} />

      <div className="px-4 pt-3 pb-2 space-y-2.5 border-b border-border">
        <GroupsSummaryTiles
          summary={summary}
          filter={filter}
          onFilterChange={onFilterChange}
          currencyCode={currencyCode}
        />
        <GroupsSearch value={search} onChange={onSearchChange} />
      </div>

      {filter !== "all" && (
        <div
          className={[
            "px-4 py-2 text-[11px] flex items-center justify-between border-b border-border",
            filter === "owe" ? "bg-negative/[0.05]" : "bg-positive/[0.05]",
          ].join(" ")}
        >
          <span className="text-fg-muted">
            Showing{" "}
            <span className={filter === "owe" ? "text-negative font-semibold" : "text-positive font-semibold"}>
              {filter === "owe" ? "groups you owe in" : "groups that owe you"}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onFilterChange("all")}
            className="text-[11px] text-fg-muted underline cursor-pointer bg-transparent border-none"
          >
            Clear
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-1.5 pb-4">
        {segments.actionNeeded.length > 0 && (
          <GroupsSegment title="Action needed" count={segments.actionNeeded.length} accent="negative">
            {segments.actionNeeded.map((g) => (
              <GroupsListRow key={g.id} group={g} selected={g.id === selectedId} onSelect={handleSelect} />
            ))}
          </GroupsSegment>
        )}
        {segments.theyOweYou.length > 0 && (
          <GroupsSegment title="They owe you" count={segments.theyOweYou.length} accent="positive">
            {segments.theyOweYou.map((g) => (
              <GroupsListRow key={g.id} group={g} selected={g.id === selectedId} onSelect={handleSelect} />
            ))}
          </GroupsSegment>
        )}
        {segments.settled.length > 0 && filter === "all" && (
          <GroupsSegment title="Settled up" count={segments.settled.length} accent="muted" muted>
            {segments.settled.map((g) => (
              <GroupsListRow key={g.id} group={g} selected={g.id === selectedId} onSelect={handleSelect} />
            ))}
          </GroupsSegment>
        )}
        {segments.actionNeeded.length === 0 &&
          segments.theyOweYou.length === 0 &&
          segments.settled.length === 0 && (
            <p className="px-4 py-8 text-center text-xs text-fg-muted">No groups match your search.</p>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:web -- groups-sidebar
```

Expected: 2 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-sidebar.tsx apps/rakoi-web/src/components/groups/__tests__/groups-sidebar.test.tsx
git commit -m "feat(web): add GroupsSidebar composition"
```

---

## Phase 6 — Preview pane

### Task 13: `groups-preview-empty-state.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-preview-empty-state.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-preview-empty-state.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-preview-empty-state.test.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewEmptyState } from "../groups-preview-empty-state";

describe("GroupsPreviewEmptyState", () => {
  it("renders a prompt for the user", () => {
    render(<GroupsPreviewEmptyState />);
    expect(screen.getByText(/Select a group/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-preview-empty-state
```

Expected: FAIL.

- [ ] **Step 3: Implement**

```tsx
// apps/rakoi-web/src/components/groups/groups-preview-empty-state.tsx
import { Users } from "lucide-react";

export function GroupsPreviewEmptyState() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-8 py-16">
      <div className="size-12 rounded-2xl bg-accent-muted border border-accent-border flex items-center justify-center mb-4">
        <Users className="size-5 text-accent" />
      </div>
      <h2 className="font-display font-bold text-base text-fg mb-1">
        Select a group to see balance
      </h2>
      <p className="text-fg-secondary text-xs max-w-xs">
        Pick any group from the list on the left to preview its balance, members, and recent activity.
      </p>
    </div>
  );
}
```

- [ ] **Step 4: Verify**

```bash
bun run test:web -- groups-preview-empty-state
```

Expected: 1 test passes.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-preview-empty-state.tsx apps/rakoi-web/src/components/groups/__tests__/groups-preview-empty-state.test.tsx
git commit -m "feat(web): add GroupsPreviewEmptyState"
```

---

### Task 14: `groups-preview-header.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-preview-header.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-preview-header.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-preview-header.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsPreviewHeader } from "../groups-preview-header";

const group = {
  id: "g1",
  name: "prueba 2",
  category: "other",
  memberCount: 3,
  expenseCount: 15,
  totalExpenses: 145000,
  currencyCode: "PEN",
};

describe("GroupsPreviewHeader", () => {
  it("renders name + meta + open CTA", () => {
    render(<GroupsPreviewHeader group={group} onOpen={() => {}} />);
    expect(screen.getByText("prueba 2")).toBeInTheDocument();
    expect(screen.getByText(/3 members/)).toBeInTheDocument();
    expect(screen.getByText(/15 expenses/)).toBeInTheDocument();
    expect(screen.getByText(/S\/1,450\.00/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open group/i })).toBeInTheDocument();
  });

  it("clicking Open group fires onOpen with the group id", () => {
    const onOpen = vi.fn();
    render(<GroupsPreviewHeader group={group} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole("button", { name: /Open group/i }));
    expect(onOpen).toHaveBeenCalledWith("g1");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-preview-header
```

Expected: FAIL.

- [ ] **Step 3: Implement**

```tsx
// apps/rakoi-web/src/components/groups/groups-preview-header.tsx
import { ArrowRight } from "lucide-react";
import { Button } from "@rakoi/web-ui";
import { formatAmount } from "@/lib/format";
import { getCategoryIcon } from "@/lib/groups/group-category";

export type GroupsPreviewHeaderGroup = {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  expenseCount: number;
  totalExpenses: number;
  currencyCode: string;
};

export type GroupsPreviewHeaderProps = {
  group: GroupsPreviewHeaderGroup;
  onOpen: (id: string) => void;
};

export function GroupsPreviewHeader({ group, onOpen }: GroupsPreviewHeaderProps) {
  const icon = getCategoryIcon(group.category);
  return (
    <div className="flex items-center gap-3.5 mb-4">
      <div
        className={`size-12 rounded-xl flex items-center justify-center text-2xl shrink-0 ${icon.bg}`}
      >
        {icon.emoji}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xl font-bold tracking-tight">{group.name}</div>
        <div className="text-[11px] text-fg-muted mt-0.5">
          {group.memberCount} members · {group.expenseCount} expenses ·{" "}
          {formatAmount(group.totalExpenses, group.currencyCode)} total
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => onOpen(group.id)}
        className="rounded-full"
      >
        Open group <ArrowRight className="size-3.5" />
      </Button>
    </div>
  );
}
```

- [ ] **Step 4: Verify**

```bash
bun run test:web -- groups-preview-header
```

Expected: 2 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-preview-header.tsx apps/rakoi-web/src/components/groups/__tests__/groups-preview-header.test.tsx
git commit -m "feat(web): add GroupsPreviewHeader"
```

---

### Task 15: `groups-preview-balance-hero.tsx`

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-preview-balance-hero.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-preview-balance-hero.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-preview-balance-hero.test.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewBalanceHero } from "../groups-preview-balance-hero";

describe("GroupsPreviewBalanceHero", () => {
  it("renders YOU OWE label and Settle CTA when balance is negative", () => {
    render(<GroupsPreviewBalanceHero balance={-33336} currencyCode="PEN" />);
    expect(screen.getByText(/You owe/i)).toBeInTheDocument();
    expect(screen.getByText("−S/333.36")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Settle now/i })).toBeInTheDocument();
  });

  it("renders OWED TO YOU label and Request CTA when balance is positive", () => {
    render(<GroupsPreviewBalanceHero balance={8220} currencyCode="PEN" />);
    expect(screen.getByText(/Owed to you/i)).toBeInTheDocument();
    expect(screen.getByText("+S/82.20")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Request/i })).toBeInTheDocument();
  });

  it("renders SETTLED label and no CTA when balance is zero", () => {
    render(<GroupsPreviewBalanceHero balance={0} currencyCode="PEN" />);
    expect(screen.getByText(/Settled up/i)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-preview-balance-hero
```

Expected: FAIL.

- [ ] **Step 3: Implement**

```tsx
// apps/rakoi-web/src/components/groups/groups-preview-balance-hero.tsx
import { formatAmount } from "@/lib/format";

export type GroupsPreviewBalanceHeroProps = {
  balance: number;
  currencyCode: string;
};

export function GroupsPreviewBalanceHero({ balance, currencyCode }: GroupsPreviewBalanceHeroProps) {
  const owe = balance < 0;
  const owed = balance > 0;
  const settled = balance === 0;

  const label = settled ? "Settled up" : owe ? "You owe" : "Owed to you";
  const accentText = owed ? "text-positive" : owe ? "text-negative" : "text-fg-muted";
  const wrapBg = settled
    ? "bg-surface border-border"
    : owe
      ? "bg-negative/[0.05] border-negative-border"
      : "bg-positive/[0.05] border-positive-border";

  const display = settled
    ? "—"
    : `${owe ? "−" : "+"}${formatAmount(Math.abs(balance), currencyCode)}`;

  return (
    <div className={`flex items-center justify-between gap-4 rounded-xl border px-5 py-4 mb-3.5 ${wrapBg}`}>
      <div>
        <div className="text-[10px] font-mono text-fg-muted tracking-wider uppercase mb-1">
          {label}
        </div>
        <div className={`text-3xl font-bold font-mono tabular-nums leading-none ${accentText}`}>
          {display}
        </div>
      </div>
      {!settled && (
        <button
          type="button"
          className={[
            "px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer text-fg-inverse",
            owe ? "bg-warning" : "bg-positive",
          ].join(" ")}
        >
          {owe ? "Settle now" : "Request"}
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Verify**

```bash
bun run test:web -- groups-preview-balance-hero
```

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-preview-balance-hero.tsx apps/rakoi-web/src/components/groups/__tests__/groups-preview-balance-hero.test.tsx
git commit -m "feat(web): add GroupsPreviewBalanceHero"
```

---

### Task 16: `use-group-balances.ts` + `groups-preview-members.tsx`

**Files:**

- Create: `apps/rakoi-web/src/hooks/use-group-balances.ts`
- Create: `apps/rakoi-web/src/components/groups/groups-preview-members.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-preview-members.test.tsx`

- [ ] **Step 1: Create the query hook**

Create `apps/rakoi-web/src/hooks/use-group-balances.ts`:

```ts
import { queryOptions, useQuery } from "@tanstack/react-query";
import { getGroupBalances } from "@/server-functions/get-group-balances";

export const groupBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["groups", groupId, "balances"] as const,
    queryFn: () => getGroupBalances({ data: { groupId } }),
    enabled: Boolean(groupId),
    staleTime: 30_000,
  });

export function useGroupBalances(groupId: string | null) {
  return useQuery({
    ...groupBalancesQueryOptions(groupId ?? ""),
    enabled: Boolean(groupId),
  });
}
```

- [ ] **Step 2: Write failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-preview-members.test.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { GroupsPreviewMembers } from "../groups-preview-members";

const members = [
  { memberId: "m1", displayName: "Cristian", balance: -33336, isOffline: false },
  { memberId: "m2", displayName: "Allison", balance: 21530, isOffline: false },
  { memberId: "m3", displayName: "Sara", balance: 11806, isOffline: false },
];

describe("GroupsPreviewMembers", () => {
  it("renders 'You' for the current member and names for others", () => {
    render(
      <GroupsPreviewMembers members={members} currentMemberId="m1" currencyCode="PEN" />,
    );
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByText("Allison")).toBeInTheDocument();
    expect(screen.getByText("Sara")).toBeInTheDocument();
  });

  it("renders signed balances per member", () => {
    render(
      <GroupsPreviewMembers members={members} currentMemberId="m1" currencyCode="PEN" />,
    );
    expect(screen.getByText("−S/333.36")).toBeInTheDocument();
    expect(screen.getByText("+S/215.30")).toBeInTheDocument();
    expect(screen.getByText("+S/118.06")).toBeInTheDocument();
  });

  it("renders skeleton state when loading", () => {
    render(
      <GroupsPreviewMembers
        members={null}
        currentMemberId="m1"
        currencyCode="PEN"
        loading
      />,
    );
    expect(screen.getByTestId("members-loading")).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Implement**

```tsx
// apps/rakoi-web/src/components/groups/groups-preview-members.tsx
import { getMemberColor } from "@/lib/member-color";
import { formatNet } from "@/lib/format";

export type PreviewMember = {
  memberId: string;
  displayName: string;
  balance: number;
  isOffline: boolean;
};

export type GroupsPreviewMembersProps = {
  members: readonly PreviewMember[] | null;
  currentMemberId: string | null;
  currencyCode: string;
  loading?: boolean;
};

export function GroupsPreviewMembers({
  members, currentMemberId, currencyCode, loading,
}: GroupsPreviewMembersProps) {
  return (
    <div className="bg-surface border border-border rounded-xl px-3.5 py-3">
      <div className="text-[9px] font-mono text-fg-muted tracking-wider uppercase mb-2.5">
        Members
      </div>
      {loading || !members ? (
        <div data-testid="members-loading" className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-5 rounded bg-surface-hi animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {members.map((m) => {
            const isYou = m.memberId === currentMemberId;
            const color = getMemberColor(m.memberId);
            const initials = getInitials(m.displayName);
            return (
              <div key={m.memberId} className="flex items-center gap-2.5">
                <span
                  className={[
                    "size-5 rounded-full flex items-center justify-center text-[10px] font-bold",
                    color.tw.bg,
                    color.tw.text,
                  ].join(" ")}
                  aria-hidden
                >
                  {initials}
                </span>
                <span
                  className={`text-xs flex-1 ${isYou ? "font-semibold" : ""}`}
                >
                  {isYou ? "You" : m.displayName}
                </span>
                <span
                  className={[
                    "text-[11px] font-mono tabular-nums font-bold",
                    m.balance > 0
                      ? "text-positive"
                      : m.balance < 0
                        ? "text-negative"
                        : "text-fg-muted",
                  ].join(" ")}
                >
                  {formatNet(m.balance, currencyCode)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}
```

- [ ] **Step 4: Verify tests pass**

```bash
bun run test:web -- groups-preview-members
```

Expected: 3 tests pass.

- [ ] **Step 5: Typecheck**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/hooks/use-group-balances.ts apps/rakoi-web/src/components/groups/groups-preview-members.tsx apps/rakoi-web/src/components/groups/__tests__/groups-preview-members.test.tsx
git commit -m "feat(web): add GroupsPreviewMembers + useGroupBalances hook"
```

---

### Task 17: `groups-preview-pane.tsx` (composes empty / preview, owns mobile back-header)

**Files:**

- Create: `apps/rakoi-web/src/components/groups/groups-preview-pane.tsx`
- Create: `apps/rakoi-web/src/components/groups/__tests__/groups-preview-pane.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/groups/__tests__/groups-preview-pane.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GroupsShell } from "../groups-shell";
import { GroupsPreviewPane } from "../groups-preview-pane";

const group = {
  id: "g1",
  name: "salida a playa",
  category: "beach",
  memberCount: 3,
  expenseCount: 8,
  totalExpenses: 48200,
  currencyCode: "PEN",
  userBalance: 8220,
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: false, media: q, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
    addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

function withProviders(ui: React.ReactElement) {
  const qc = new QueryClient();
  return (
    <QueryClientProvider client={qc}>
      <GroupsShell sidebar={<div />} content={ui} />
    </QueryClientProvider>
  );
}

describe("GroupsPreviewPane", () => {
  it("renders empty state when no group is selected", () => {
    render(withProviders(<GroupsPreviewPane group={null} onOpenGroup={() => {}} />));
    expect(screen.getByText(/Select a group/i)).toBeInTheDocument();
  });

  it("renders preview content when a group is selected", () => {
    render(withProviders(<GroupsPreviewPane group={group} onOpenGroup={() => {}} />));
    expect(screen.getByText("salida a playa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open group/i })).toBeInTheDocument();
  });

  it("clicking Open group fires onOpenGroup with the group id", () => {
    const onOpenGroup = vi.fn();
    render(withProviders(<GroupsPreviewPane group={group} onOpenGroup={onOpenGroup} />));
    fireEvent.click(screen.getByRole("button", { name: /Open group/i }));
    expect(onOpenGroup).toHaveBeenCalledWith("g1");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun run test:web -- groups-preview-pane
```

Expected: FAIL.

- [ ] **Step 3: Implement**

```tsx
// apps/rakoi-web/src/components/groups/groups-preview-pane.tsx
import { ChevronLeft } from "lucide-react";
import { useGroupsShell } from "./use-groups-shell";
import { useGroupBalances } from "@/hooks/use-group-balances";
import { GroupsPreviewEmptyState } from "./groups-preview-empty-state";
import { GroupsPreviewHeader, type GroupsPreviewHeaderGroup } from "./groups-preview-header";
import { GroupsPreviewBalanceHero } from "./groups-preview-balance-hero";
import { GroupsPreviewMembers } from "./groups-preview-members";

export type GroupsPreviewPaneGroup = GroupsPreviewHeaderGroup & { userBalance: number };

export type GroupsPreviewPaneProps = {
  group: GroupsPreviewPaneGroup | null;
  onOpenGroup: (id: string) => void;
};

export function GroupsPreviewPane({ group, onOpenGroup }: GroupsPreviewPaneProps) {
  const { isMobile, openSidebar } = useGroupsShell();
  const balances = useGroupBalances(group?.id ?? null);

  if (!group) {
    return <GroupsPreviewEmptyState />;
  }

  return (
    <div className="min-h-full">
      {isMobile && (
        <header className="sticky top-0 z-10 flex items-center gap-2 px-3 h-12 border-b border-border bg-bg-deep">
          <button
            type="button"
            onClick={openSidebar}
            className="size-8 -ml-1 rounded-md flex items-center justify-center text-fg-muted bg-transparent border-none cursor-pointer"
            aria-label="Back to groups"
          >
            <ChevronLeft className="size-5" />
          </button>
          <span className="text-sm font-semibold truncate">{group.name}</span>
        </header>
      )}

      <div className="px-7 py-6">
        <GroupsPreviewHeader group={group} onOpen={onOpenGroup} />
        <GroupsPreviewBalanceHero balance={group.userBalance} currencyCode={group.currencyCode} />

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1.25fr] gap-3">
          <GroupsPreviewMembers
            members={
              balances.data && !balances.data.error
                ? (balances.data.data?.memberBreakdown ?? []).map((m) => ({
                    memberId: m.memberId,
                    displayName: m.displayName,
                    balance: m.balance,
                    isOffline: m.isOffline,
                  }))
                : null
            }
            currentMemberId={
              balances.data && !balances.data.error ? balances.data.data?.currentMemberId ?? null : null
            }
            currencyCode={group.currencyCode}
            loading={balances.isPending}
          />
          {/* Recent activity slot — intentionally omitted in v1 (deferred per spec). */}
        </div>
      </div>
    </div>
  );
}
```

Note: `getGroupBalances` returns `{ data, error }` because it goes through `withErrorHandling`. Verify the response shape against the existing usage in `routes/_authenticated/groups/$groupId/index.tsx` and adjust `balances.data?.data?.memberBreakdown` accordingly.

- [ ] **Step 4: Verify**

```bash
bun run test:web -- groups-preview-pane
```

Expected: 3 tests pass.

- [ ] **Step 5: Typecheck**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/components/groups/groups-preview-pane.tsx apps/rakoi-web/src/components/groups/__tests__/groups-preview-pane.test.tsx
git commit -m "feat(web): add GroupsPreviewPane composition with mobile back header"
```

---

## Phase 7 — Wire-up: rewrite the route

### Task 18: Replace `routes/_authenticated/groups/index.tsx`

**Files:**

- Modify (full rewrite): `apps/rakoi-web/src/routes/_authenticated/groups/index.tsx`

- [ ] **Step 1: Read current `routes/_authenticated/groups/index.tsx` to confirm what's being removed**

```bash
wc -l apps/rakoi-web/src/routes/_authenticated/groups/index.tsx
```

Expected ~530 LOC. After this task, expect ~80 LOC.

- [ ] **Step 2: Replace the file contents entirely**

Overwrite `apps/rakoi-web/src/routes/_authenticated/groups/index.tsx` with:

```tsx
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useGroups, groupsQueryOptions } from "@/hooks/use-groups";
import { GroupsShell } from "@/components/groups/groups-shell";
import { GroupsSidebar } from "@/components/groups/groups-sidebar";
import { GroupsPreviewPane } from "@/components/groups/groups-preview-pane";
import { GroupsPreviewEmptyState } from "@/components/groups/groups-preview-empty-state";
import type { GroupsFilter } from "@/lib/groups/groups-segments";

export const Route = createFileRoute("/_authenticated/groups/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(groupsQueryOptions()),
  component: GroupsPage,
});

function GroupsPage() {
  const { data: groupsResponse, isPending, error } = useGroups();
  const groups = groupsResponse?.data ?? [];
  const navigate = useNavigate();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<GroupsFilter>("all");
  const [search, setSearch] = useState("");

  const visibleGroups = useMemo(
    () => groups.filter((g) => g.archivedAt === null),
    [groups],
  );

  const selected = useMemo(
    () => visibleGroups.find((g) => g.id === selectedId) ?? null,
    [visibleGroups, selectedId],
  );

  const handleOpenGroup = (id: string) => {
    navigate({ to: "/groups/$groupId", params: { groupId: id } });
  };

  if (isPending) {
    return <div className="p-8 text-fg-muted text-sm">Loading groups...</div>;
  }
  if (error) {
    return <div className="p-8 text-negative text-sm">Failed to load groups.</div>;
  }

  return (
    <GroupsShell
      sidebar={
        <GroupsSidebar
          groups={visibleGroups}
          currencyCode={visibleGroups[0]?.currencyCode ?? "PEN"}
          filter={filter}
          onFilterChange={setFilter}
          search={search}
          onSearchChange={setSearch}
          selectedId={selectedId}
          onSelectGroup={setSelectedId}
        />
      }
      content={
        selected ? (
          <GroupsPreviewPane
            group={{
              id: selected.id,
              name: selected.name,
              category: selected.category,
              memberCount: selected.memberCount,
              expenseCount: selected.expenseCount,
              totalExpenses: selected.totalExpenses,
              currencyCode: selected.currencyCode,
              userBalance: selected.userBalance,
            }}
            onOpenGroup={handleOpenGroup}
          />
        ) : (
          <GroupsPreviewEmptyState />
        )
      }
    />
  );
}
```

(`currencyCode` falls back to `"PEN"` if the user has no groups; that's only used for empty-state summary tile formatting which displays `S/0.00`. Acceptable v1 behavior.)

- [ ] **Step 3: Typecheck**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

Expected: no errors.

- [ ] **Step 4: Run all rakoi-web tests**

```bash
bun run test:web
```

Expected: all tests pass. (Existing tests for components like `members-drawer`, `actions-tiles`, etc. should be untouched. New component tests for `groups/*` should pass.)

- [ ] **Step 5: Run unit tests**

```bash
bun run test:unit
```

Expected: all pass (covers `lib/groups/*` and `application/groups/*`).

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/routes/_authenticated/groups/index.tsx
git commit -m "feat(web): rewrite /groups page as two-pane SPA"
```

---

## Phase 8 — Cleanup pass

### Task 19: Remove dead code from the old route

**Files:**

- Verify removed: `EmptyState`, `GroupsSkeleton`, `BalanceDisplay`, `BalancePill`, `MemberAvatars`, `GroupCard`, `FavoriteCard`, `ChipButton`, `getCategoryIcon`, `CATEGORY_ICONS` (all from the old route file).

The full file rewrite in Task 18 removes them automatically. This task confirms.

- [ ] **Step 1: Search for any orphaned references**

```bash
grep -RIn "FavoriteCard\|ChipButton\|BalancePill\|BalanceDisplay" apps/rakoi-web/src
grep -RIn "from \"@/components/groups/create-group-dialog\"" apps/rakoi-web/src
```

Expected: no orphans. The dialogs were extracted in Task 11; the rest were inline-only in the old route.

- [ ] **Step 2: Search for unused imports**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

Expected: no `'X' is declared but never used` errors.

- [ ] **Step 3: Type-check the API app too (paranoia)**

```bash
bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json
```

Expected: no errors. (`GroupSummary` change in Phase 1 propagates here only if rakoi-api re-exports it; should be safe.)

- [ ] **Step 4: No commit (cleanup verified, no changes).**

---

### Task 20: Final verification

- [ ] **Step 1: Full unit test suite**

```bash
bun run test:unit
```

Expected: all tests pass. New tests added in Phases 1–6 are included.

- [ ] **Step 2: Full web test suite**

```bash
bun run test:web
```

Expected: all tests pass.

- [ ] **Step 3: Type-check both apps**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json && bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json
```

Expected: clean.

- [ ] **Step 4: Hand off to the user for manual smoke check**

The user runs `bun run dev --filter rakoi-web` themselves (per project memory: do not start long-running processes). Confirm with them:

- Desktop: sidebar + preview pane render side-by-side; clicking a row swaps the right pane; "Open group" navigates correctly.
- Mobile: sidebar fills the screen; tapping a row closes it and shows the preview with a back-arrow header that reopens the sidebar.
- Summary tiles toggle the filter; "Settled up" segment hides when filter is active.
- Search filters in real time across all segments.
- Empty state shows when nothing is selected.

If issues surface, return to the relevant Phase and follow the same red-green-refactor loop.

---

## Self-Review Checklist (executed by plan author)

**1. Spec coverage**

- ✅ §1 Scope (pure replacement) — Task 18 deletes favorites/chips by replacing the file.
- ✅ §2 Navigation (state-only, "Open group" navigates, mobile back arrow) — Tasks 6, 17, 18.
- ✅ §3 Tech stack (sidebar primitive) — Task 6 + spec deviation noted at top.
- ✅ §4 Data — Task 1 (`expenseCount`); `lastActivity` and `unread` confirmed dropped (no rendering of either).
- ✅ §5 Decomposition — every file from the spec maps to a task, with two simplifications (member-color reused, dialogs split out in Task 11).
- ✅ §6 State model — Task 18.
- ✅ §7 Styling — Task 5 (`warning` token), Tailwind classes throughout.
- ✅ §8 Testing — TDD steps in every task; pure-function tests + component tests.
- ✅ §9 Out of scope — nothing in the plan touches `/groups/$groupId`, notifications, recurrent activity, or pagination.

**2. Placeholder scan**

- No "TBD", "TODO", or "implement later" in any step.
- One conditional verification ("verify `bg-surface-hi` exists") with explicit fallback — acceptable, not a placeholder.

**3. Type consistency**

- `GroupsListRowGroup`, `GroupsPreviewHeaderGroup`, `GroupsPreviewPaneGroup` — names consistent across tasks.
- `GroupsFilter` ("all" | "owe" | "owed") used in tasks 4, 7, 12, 18.
- `computeGroupsSummary`, `segmentGroups`, `applyGroupsFilter` — names consistent.
- `useGroupsShell` exposes `{ isMobile, open, close, openSidebar }` — same shape used by Tasks 12 and 17.
