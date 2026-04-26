# Settlements Section Refactor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `SettlementCard`, `AccumulatedDebtsSection`, and `PendingPaymentCard` in the group detail page with a single `SettlementsSection` that defaults to a per-pair (auditable) view of debts with chain unfold, and offers an Optimized view toggle backed by the existing `simplifiedDebts`.

**Architecture:** Pure data layer in `apps/rakoi-web/src/lib/balances/` derives `PairDebt[]` and `ConsolidationEntry[]` from the existing `getGroupBalances` server function output (no backend changes). New components in `apps/rakoi-web/src/components/settlements/` consume these via memoized hooks. View mode persisted per group in `localStorage`. Migration is gated by a `localStorage` feature flag so the old UI stays live until QA is done.

**Tech Stack:** React, TypeScript, TanStack Router + Query, `@rakoi/web-ui` (Card, Button, Badge, Avatar, Select, Dialog), Vitest + Testing Library for component/unit tests, Playwright for E2E.

**Spec:** `docs/superpowers/specs/2026-04-25-settlements-refactor-design.md`

---

## File map

**New files (in implementation order):**

| Path                                                                  | Responsibility                                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `apps/rakoi-web/src/lib/balances/types.ts`                            | Domain types: `PairDebt`, `ChainRow`, `ConsolidationComponent`, `ConsolidationEntry` |
| `apps/rakoi-web/src/lib/balances/__tests__/fixtures.ts`               | Canonical 4-person, 6-expense fixture from spec §2                                   |
| `apps/rakoi-web/src/lib/balances/per-pair-matrix.ts`                  | Build raw debt matrix from expenses                                                  |
| `apps/rakoi-web/src/lib/balances/per-pair-net.ts`                     | Net cara−reverso into `PairDebt[]`                                                   |
| `apps/rakoi-web/src/lib/balances/consolidation-map.ts`                | Map simplifiedDebts ↔ PairDebts                                                      |
| `apps/rakoi-web/src/lib/balances/chain-builder.ts`                    | Build `ChainRow[]` for one PairDebt                                                  |
| `apps/rakoi-web/src/lib/balances/index.ts`                            | Barrel export                                                                        |
| `apps/rakoi-web/src/lib/expense-emoji.ts`                             | Keyword → emoji helper                                                               |
| `apps/rakoi-web/src/components/settlements/use-view-mode.ts`          | Persisted view mode hook                                                             |
| `apps/rakoi-web/src/components/settlements/use-balances-derived.ts`   | Memoized derivation hook                                                             |
| `apps/rakoi-web/src/components/settlements/card-header.tsx`           | Avatars + names + amount + chevron (collapsed view)                                  |
| `apps/rakoi-web/src/components/settlements/chain-row.tsx`             | Single row (charge or credit)                                                        |
| `apps/rakoi-web/src/components/settlements/chain.tsx`                 | Lead-in + rows + sum equation                                                        |
| `apps/rakoi-web/src/components/settlements/payment-history.tsx`       | Existing DB payments list (extracted)                                                |
| `apps/rakoi-web/src/components/settlements/pay-actions.tsx`           | Pay / Mark Paid / WhatsApp / Remind for both views                                   |
| `apps/rakoi-web/src/components/settlements/pair-debt-card.tsx`        | Detailed-view card                                                                   |
| `apps/rakoi-web/src/components/settlements/simplified-debt-card.tsx`  | Optimized-view card                                                                  |
| `apps/rakoi-web/src/components/settlements/consolidation-summary.tsx` | Components list + scroll-to-pair link                                                |
| `apps/rakoi-web/src/components/settlements/view-mode-dropdown.tsx`    | Detailed / Optimized selector                                                        |
| `apps/rakoi-web/src/components/settlements/empty-state.tsx`           | "All settled!"                                                                       |
| `apps/rakoi-web/src/components/settlements/pending-banner.tsx`        | Current-user creditor pending payments                                               |
| `apps/rakoi-web/src/components/settlements/settlements-section.tsx`   | Top-level orchestrator                                                               |

**Modified:**

| Path                                                                        | Change                                                                                                         |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`        | Mount `<SettlementsSection />` behind feature flag; later remove old enrichment + pending + accumulated blocks |
| `apps/rakoi-web/e2e/settlements.spec.ts`                                    | Augment with toggle, chain expand, pay-in-optimized scenarios                                                  |
| `apps/documentation/src/content/docs/features/expenses/balance-details.mdx` | Update narrative + diagrams                                                                                    |

**Deleted (after flag flip):**

| Path                                                     |
| -------------------------------------------------------- |
| `apps/rakoi-web/src/components/settlement-card.tsx`      |
| `apps/rakoi-web/src/components/accumulated-debts.tsx`    |
| `apps/rakoi-web/src/components/pending-payment-card.tsx` |

---

## Conventions to follow throughout

- **TDD strict for `lib/balances/`:** write the failing test, run it, implement, run, commit.
- **Commits:** conventional commit style as already used in this repo (`feat(web): ...`, `test(web): ...`, `refactor(web): ...`, `chore(web): ...`).
- **Type-checking:** after each task, run `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`. Expected: 0 errors.
- **Unit tests:** after each `lib/balances/` task, run `bun run test:unit`. Expected: all passing.
- **Component tests:** after each component task with tests, run `bun run test:web`. Expected: all passing.
- **Never skip hooks** (`--no-verify`). If a hook fails, diagnose and fix.
- **Never run `db:push` or any DB migration.** This refactor is frontend-only.

---

## Phase 1 — Pure balances domain layer

### Task 1: Scaffold types and canonical fixture

**Files:**

- Create: `apps/rakoi-web/src/lib/balances/types.ts`
- Create: `apps/rakoi-web/src/lib/balances/__tests__/fixtures.ts`

- [ ] **Step 1: Write `types.ts`**

```ts
// apps/rakoi-web/src/lib/balances/types.ts
import type {
  ExpenseRow,
  MemberBreakdown,
  SimplifiedDebt,
} from "@/server-functions/get-group-balances";

export type { ExpenseRow, MemberBreakdown, SimplifiedDebt };

export type PairDebt = {
  id: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  netAmount: number;
  rawForward: number;
  rawReverse: number;
};

export type ChainRow =
  | {
      kind: "charge";
      expenseId: string;
      description: string;
      expenseTotal: number;
      payerId: string;
      payerName: string;
      payerAmount: number;
      share: number;
    }
  | {
      kind: "credit";
      expenseId: string;
      description: string;
      expenseTotal: number;
      payerId: string;
      payerName: string;
      payerAmount: number;
      share: number;
    };

export type ConsolidationComponent = {
  pairDebt: PairDebt;
  amountAbsorbed: number;
  isDirect: boolean;
};

export type ConsolidationEntry = {
  simplifiedDebtId: string;
  components: ConsolidationComponent[];
};

export function pairDebtId(debtorId: string, creditorId: string): string {
  return `pair-${debtorId}-${creditorId}`;
}

export function simplifiedDebtId(fromMemberId: string, toMemberId: string): string {
  return `simp-${fromMemberId}-${toMemberId}`;
}
```

- [ ] **Step 2: Write the canonical fixture**

```ts
// apps/rakoi-web/src/lib/balances/__tests__/fixtures.ts
import type {
  ExpenseRow,
  MemberBreakdown,
  SimplifiedDebt,
} from "@/server-functions/get-group-balances";

export const ANA = "m-ana";
export const BETO = "m-beto";
export const CRIS = "m-cris";
export const DANI = "m-dani";

export const NAMES: Record<string, string> = {
  [ANA]: "Ana",
  [BETO]: "Beto",
  [CRIS]: "Cris",
  [DANI]: "Dani",
};

const exp = (
  id: string,
  description: string,
  amount: number,
  payerId: string,
  splits: Array<[string, number]>,
): ExpenseRow => ({
  id,
  description,
  amount,
  splitType: "equal",
  createdAt: new Date(`2026-04-${id.slice(1).padStart(2, "0")}T12:00:00Z`),
  paidBy: [{ memberId: payerId, displayName: NAMES[payerId]!, amount }],
  splits: splits.map(([memberId, amt]) => ({
    memberId,
    displayName: NAMES[memberId]!,
    amount: amt,
    extraAmount: 0,
  })),
});

// Amounts in centimos. The spec uses S/ amounts; here ×100.
export const EXPENSES: ExpenseRow[] = [
  exp("e1", "Pizza", 8000, ANA, [
    [ANA, 2000],
    [BETO, 2000],
    [CRIS, 2000],
    [DANI, 2000],
  ]),
  exp("e2", "Taxi", 6000, BETO, [
    [ANA, 1500],
    [BETO, 1500],
    [CRIS, 1500],
    [DANI, 1500],
  ]),
  exp("e3", "Cervezas", 6000, CRIS, [
    [ANA, 2000],
    [BETO, 2000],
    [CRIS, 2000],
  ]),
  exp("e4", "Hostal", 20000, DANI, [
    [ANA, 5000],
    [BETO, 5000],
    [CRIS, 5000],
    [DANI, 5000],
  ]),
  exp("e5", "Desayuno", 4800, ANA, [
    [ANA, 1600],
    [BETO, 1600],
    [DANI, 1600],
  ]),
  exp("e6", "Heladería", 3000, BETO, [
    [CRIS, 1500],
    [DANI, 1500],
  ]),
];

export const MEMBER_BREAKDOWN: MemberBreakdown[] = [
  {
    memberId: ANA,
    displayName: "Ana",
    isOffline: false,
    totalPaid: 12800,
    totalOwed: 12100,
    totalSent: 0,
    totalReceived: 0,
    balance: 700,
  },
  {
    memberId: BETO,
    displayName: "Beto",
    isOffline: false,
    totalPaid: 9000,
    totalOwed: 12100,
    totalSent: 0,
    totalReceived: 0,
    balance: -3100,
  },
  {
    memberId: CRIS,
    displayName: "Cris",
    isOffline: false,
    totalPaid: 6000,
    totalOwed: 12000,
    totalSent: 0,
    totalReceived: 0,
    balance: -6000,
  },
  {
    memberId: DANI,
    displayName: "Dani",
    isOffline: false,
    totalPaid: 20000,
    totalOwed: 11600,
    totalSent: 0,
    totalReceived: 0,
    balance: 8400,
  },
];

// Matches the existing backend min-transfers algorithm output for these balances.
export const SIMPLIFIED_DEBTS: SimplifiedDebt[] = [
  { fromMemberId: CRIS, fromName: "Cris", toMemberId: DANI, toName: "Dani", amount: 6000 },
  { fromMemberId: BETO, fromName: "Beto", toMemberId: DANI, toName: "Dani", amount: 2400 },
  { fromMemberId: BETO, fromName: "Beto", toMemberId: ANA, toName: "Ana", amount: 700 },
];
```

- [ ] **Step 3: Run type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add apps/rakoi-web/src/lib/balances/types.ts apps/rakoi-web/src/lib/balances/__tests__/fixtures.ts
git commit -m "feat(web): scaffold balances types and canonical test fixture"
```

---

### Task 2: per-pair-matrix

**Files:**

- Create: `apps/rakoi-web/src/lib/balances/per-pair-matrix.ts`
- Create: `apps/rakoi-web/src/lib/balances/__tests__/per-pair-matrix.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/rakoi-web/src/lib/balances/__tests__/per-pair-matrix.test.ts
import { describe, it, expect } from "vitest";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { EXPENSES, ANA, BETO, CRIS, DANI } from "./fixtures";

describe("buildPerPairMatrix", () => {
  const matrix = buildPerPairMatrix(EXPENSES);

  it("counts a debtor's share against the expense's payer", () => {
    // Beto consumed 2000 (pizza) paid by Ana
    expect(matrix[BETO]?.[ANA]).toBe(2000 + 1600); // pizza + desayuno
  });

  it("returns 0 for missing pairs", () => {
    expect(matrix[ANA]?.[ANA]).toBeUndefined();
  });

  it("handles members not in every expense (Dani not in cervezas)", () => {
    expect(matrix[DANI]?.[CRIS]).toBeUndefined(); // Dani never consumed in cervezas
  });

  it("sums all expenses for the canonical fixture", () => {
    expect(matrix[ANA]?.[BETO]).toBe(1500); // taxi
    expect(matrix[ANA]?.[CRIS]).toBe(2000); // cervezas
    expect(matrix[ANA]?.[DANI]).toBe(5000); // hostal

    expect(matrix[BETO]?.[ANA]).toBe(3600); // pizza + desayuno
    expect(matrix[BETO]?.[CRIS]).toBe(2000); // cervezas
    expect(matrix[BETO]?.[DANI]).toBe(5000); // hostal

    expect(matrix[CRIS]?.[ANA]).toBe(2000); // pizza
    expect(matrix[CRIS]?.[BETO]).toBe(3000); // taxi + heladería
    expect(matrix[CRIS]?.[DANI]).toBe(5000); // hostal

    expect(matrix[DANI]?.[ANA]).toBe(3600); // pizza + desayuno
    expect(matrix[DANI]?.[BETO]).toBe(3000); // taxi + heladería
  });

  it("splits multi-payer expenses proportionally", () => {
    const multiPayer = [
      {
        id: "mp1",
        description: "split paid",
        amount: 10000,
        splitType: "equal" as const,
        createdAt: new Date(),
        paidBy: [
          { memberId: "p1", displayName: "P1", amount: 4000 },
          { memberId: "p2", displayName: "P2", amount: 6000 },
        ],
        splits: [
          { memberId: "p1", displayName: "P1", amount: 5000, extraAmount: 0 },
          { memberId: "p2", displayName: "P2", amount: 0, extraAmount: 0 },
          { memberId: "d1", displayName: "D1", amount: 5000, extraAmount: 0 },
        ],
      },
    ];
    const m = buildPerPairMatrix(multiPayer);
    // d1 owes 40% of 5000 to p1 and 60% to p2
    expect(m["d1"]?.["p1"]).toBe(2000);
    expect(m["d1"]?.["p2"]).toBe(3000);
  });

  it("includes extraAmount in the share", () => {
    const exp = [
      {
        id: "ex1",
        description: "with tip",
        amount: 5500,
        splitType: "equal" as const,
        createdAt: new Date(),
        paidBy: [{ memberId: "p1", displayName: "P1", amount: 5500 }],
        splits: [
          { memberId: "p1", displayName: "P1", amount: 2500, extraAmount: 0 },
          { memberId: "d1", displayName: "D1", amount: 2500, extraAmount: 500 },
        ],
      },
    ];
    const m = buildPerPairMatrix(exp);
    expect(m["d1"]?.["p1"]).toBe(3000);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/per-pair-matrix.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `per-pair-matrix.ts`**

```ts
// apps/rakoi-web/src/lib/balances/per-pair-matrix.ts
import type { ExpenseRow } from "./types";

/**
 * Returns matrix[debtorId][creditorId] = sum of debtor's share across expenses
 * paid by creditor. Multi-payer expenses split the share proportionally.
 */
export type PerPairMatrix = Record<string, Record<string, number>>;

export function buildPerPairMatrix(expenses: ExpenseRow[]): PerPairMatrix {
  const matrix: PerPairMatrix = {};

  for (const expense of expenses) {
    if (expense.paidBy.length === 0 || expense.amount === 0) continue;

    for (const split of expense.splits) {
      const totalShare = split.amount + split.extraAmount;
      if (totalShare === 0) continue;

      for (const payer of expense.paidBy) {
        if (payer.memberId === split.memberId) continue;
        const fraction = payer.amount / expense.amount;
        const portion = Math.round(totalShare * fraction);
        if (portion === 0) continue;

        const row = matrix[split.memberId] ?? (matrix[split.memberId] = {});
        row[payer.memberId] = (row[payer.memberId] ?? 0) + portion;
      }
    }
  }

  return matrix;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/per-pair-matrix.test.ts`
Expected: PASS, 6 tests green.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/balances/per-pair-matrix.ts apps/rakoi-web/src/lib/balances/__tests__/per-pair-matrix.test.ts
git commit -m "feat(web): add per-pair matrix builder for balances"
```

---

### Task 3: per-pair-net

**Files:**

- Create: `apps/rakoi-web/src/lib/balances/per-pair-net.ts`
- Create: `apps/rakoi-web/src/lib/balances/__tests__/per-pair-net.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/rakoi-web/src/lib/balances/__tests__/per-pair-net.test.ts
import { describe, it, expect } from "vitest";
import { computePairDebts } from "../per-pair-net";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { EXPENSES, MEMBER_BREAKDOWN, ANA, BETO, CRIS, DANI } from "./fixtures";

describe("computePairDebts", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pairs = computePairDebts(matrix, MEMBER_BREAKDOWN, ANA);

  it("returns exactly the 5 net pairs from the spec", () => {
    expect(pairs).toHaveLength(5);
  });

  it("contains Beto → Ana S/21", () => {
    const p = pairs.find((d) => d.debtorId === BETO && d.creditorId === ANA);
    expect(p?.netAmount).toBe(2100);
    expect(p?.rawForward).toBe(3600);
    expect(p?.rawReverse).toBe(1500);
  });

  it("contains Ana → Dani S/14", () => {
    const p = pairs.find((d) => d.debtorId === ANA && d.creditorId === DANI);
    expect(p?.netAmount).toBe(1400);
  });

  it("contains Cris → Beto S/10", () => {
    const p = pairs.find((d) => d.debtorId === CRIS && d.creditorId === BETO);
    expect(p?.netAmount).toBe(1000);
  });

  it("contains Beto → Dani S/20", () => {
    const p = pairs.find((d) => d.debtorId === BETO && d.creditorId === DANI);
    expect(p?.netAmount).toBe(2000);
  });

  it("contains Cris → Dani S/50", () => {
    const p = pairs.find((d) => d.debtorId === CRIS && d.creditorId === DANI);
    expect(p?.netAmount).toBe(5000);
  });

  it("excludes pairs that net to zero (Ana ↔ Cris)", () => {
    const present = pairs.find(
      (d) =>
        (d.debtorId === ANA && d.creditorId === CRIS) ||
        (d.debtorId === CRIS && d.creditorId === ANA),
    );
    expect(present).toBeUndefined();
  });

  it("sorts pairs involving currentMemberId first", () => {
    const ownIds = pairs
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.debtorId === ANA || d.creditorId === ANA)
      .map(({ i }) => i);
    const otherIds = pairs
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.debtorId !== ANA && d.creditorId !== ANA)
      .map(({ i }) => i);
    if (ownIds.length > 0 && otherIds.length > 0) {
      expect(Math.max(...ownIds)).toBeLessThan(Math.min(...otherIds));
    }
  });

  it("uses display names from member breakdown", () => {
    const p = pairs.find((d) => d.debtorId === BETO && d.creditorId === ANA);
    expect(p?.debtorName).toBe("Beto");
    expect(p?.creditorName).toBe("Ana");
  });

  it("balances the totals against memberBreakdown.balance", () => {
    for (const member of MEMBER_BREAKDOWN) {
      const credits = pairs
        .filter((p) => p.creditorId === member.memberId)
        .reduce((s, p) => s + p.netAmount, 0);
      const debts = pairs
        .filter((p) => p.debtorId === member.memberId)
        .reduce((s, p) => s + p.netAmount, 0);
      expect(credits - debts).toBe(member.balance);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/per-pair-net.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `per-pair-net.ts`**

```ts
// apps/rakoi-web/src/lib/balances/per-pair-net.ts
import type { MemberBreakdown, PairDebt } from "./types";
import { pairDebtId } from "./types";
import type { PerPairMatrix } from "./per-pair-matrix";

export function computePairDebts(
  matrix: PerPairMatrix,
  members: MemberBreakdown[],
  currentMemberId: string | undefined,
): PairDebt[] {
  const nameMap: Record<string, string> = {};
  for (const m of members) nameMap[m.memberId] = m.displayName;

  const memberIds = members.map((m) => m.memberId);
  const seen = new Set<string>();
  const debts: PairDebt[] = [];

  for (const a of memberIds) {
    for (const b of memberIds) {
      if (a === b) continue;
      const orderedKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(orderedKey)) continue;
      seen.add(orderedKey);

      const aOwesB = matrix[a]?.[b] ?? 0;
      const bOwesA = matrix[b]?.[a] ?? 0;
      const net = aOwesB - bOwesA;

      if (net === 0) continue;

      const debtorId = net > 0 ? a : b;
      const creditorId = net > 0 ? b : a;
      const netAmount = Math.abs(net);

      debts.push({
        id: pairDebtId(debtorId, creditorId),
        debtorId,
        debtorName: nameMap[debtorId] ?? "Unknown",
        creditorId,
        creditorName: nameMap[creditorId] ?? "Unknown",
        netAmount,
        rawForward: matrix[debtorId]?.[creditorId] ?? 0,
        rawReverse: matrix[creditorId]?.[debtorId] ?? 0,
      });
    }
  }

  return debts.sort((x, y) => {
    const xMine = x.debtorId === currentMemberId || x.creditorId === currentMemberId ? 0 : 1;
    const yMine = y.debtorId === currentMemberId || y.creditorId === currentMemberId ? 0 : 1;
    if (xMine !== yMine) return xMine - yMine;
    return y.netAmount - x.netAmount;
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/per-pair-net.test.ts`
Expected: PASS, 9 tests green.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/balances/per-pair-net.ts apps/rakoi-web/src/lib/balances/__tests__/per-pair-net.test.ts
git commit -m "feat(web): compute net per-pair debts from raw matrix"
```

---

### Task 4: consolidation-map

**Files:**

- Create: `apps/rakoi-web/src/lib/balances/consolidation-map.ts`
- Create: `apps/rakoi-web/src/lib/balances/__tests__/consolidation-map.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/rakoi-web/src/lib/balances/__tests__/consolidation-map.test.ts
import { describe, it, expect } from "vitest";
import { buildConsolidationMap } from "../consolidation-map";
import { computePairDebts } from "../per-pair-net";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { simplifiedDebtId } from "../types";
import {
  EXPENSES,
  MEMBER_BREAKDOWN,
  SIMPLIFIED_DEBTS,
  ANA,
  BETO,
  CRIS,
  DANI,
} from "./fixtures";

describe("buildConsolidationMap", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pairs = computePairDebts(matrix, MEMBER_BREAKDOWN, undefined);
  const map = buildConsolidationMap(pairs, SIMPLIFIED_DEBTS);

  it("decomposes Cris → Dani S/60 into S/50 direct + S/10 redirected from Cris→Beto", () => {
    const entry = map[simplifiedDebtId(CRIS, DANI)];
    expect(entry?.components).toHaveLength(2);
    const direct = entry?.components.find((c) => c.isDirect);
    const redirect = entry?.components.find((c) => !c.isDirect);
    expect(direct?.amountAbsorbed).toBe(5000);
    expect(direct?.pairDebt.creditorId).toBe(DANI);
    expect(redirect?.amountAbsorbed).toBe(1000);
    expect(redirect?.pairDebt.creditorId).toBe(BETO);
  });

  it("decomposes Beto → Dani S/24 into S/20 direct + S/4 redirected from Beto→Ana", () => {
    const entry = map[simplifiedDebtId(BETO, DANI)];
    expect(entry?.components).toHaveLength(2);
    const direct = entry?.components.find((c) => c.isDirect);
    const redirect = entry?.components.find((c) => !c.isDirect);
    expect(direct?.amountAbsorbed).toBe(2000);
    expect(redirect?.amountAbsorbed).toBe(400);
    expect(redirect?.pairDebt.creditorId).toBe(ANA);
  });

  it("decomposes Beto → Ana S/7 into a partial direct of S/7", () => {
    const entry = map[simplifiedDebtId(BETO, ANA)];
    expect(entry?.components).toHaveLength(1);
    expect(entry?.components[0]?.isDirect).toBe(true);
    expect(entry?.components[0]?.amountAbsorbed).toBe(700);
  });

  it("fully consumes every per-pair amount across the simplified entries", () => {
    const consumedByPairId: Record<string, number> = {};
    for (const entry of Object.values(map)) {
      for (const comp of entry.components) {
        consumedByPairId[comp.pairDebt.id] =
          (consumedByPairId[comp.pairDebt.id] ?? 0) + comp.amountAbsorbed;
      }
    }
    for (const pair of pairs) {
      expect(consumedByPairId[pair.id]).toBe(pair.netAmount);
    }
  });

  it("fully matches the simplified amount for every entry", () => {
    for (const sd of SIMPLIFIED_DEBTS) {
      const entry = map[simplifiedDebtId(sd.fromMemberId, sd.toMemberId)];
      const sum = entry?.components.reduce((s, c) => s + c.amountAbsorbed, 0);
      expect(sum).toBe(sd.amount);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/consolidation-map.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `consolidation-map.ts`**

```ts
// apps/rakoi-web/src/lib/balances/consolidation-map.ts
import type { PairDebt, SimplifiedDebt, ConsolidationEntry } from "./types";
import { simplifiedDebtId } from "./types";

export function buildConsolidationMap(
  pairs: PairDebt[],
  simplifiedDebts: SimplifiedDebt[],
): Record<string, ConsolidationEntry> {
  const remaining: Record<string, number> = {};
  for (const p of pairs) remaining[p.id] = p.netAmount;

  const pairsByDebtor: Record<string, PairDebt[]> = {};
  for (const p of pairs) {
    (pairsByDebtor[p.debtorId] ??= []).push(p);
  }

  const result: Record<string, ConsolidationEntry> = {};

  for (const sd of simplifiedDebts) {
    const entryId = simplifiedDebtId(sd.fromMemberId, sd.toMemberId);
    const components: ConsolidationEntry["components"] = [];
    let needed = sd.amount;

    const debtorPairs = pairsByDebtor[sd.fromMemberId] ?? [];

    // 1. Direct: same (debtor, creditor)
    const direct = debtorPairs.find((p) => p.creditorId === sd.toMemberId);
    if (direct && remaining[direct.id]! > 0) {
      const take = Math.min(remaining[direct.id]!, needed);
      remaining[direct.id]! -= take;
      needed -= take;
      components.push({ pairDebt: direct, amountAbsorbed: take, isDirect: true });
    }

    // 2. Redirected: any other pair with same debtor, sorted by remaining desc
    while (needed > 0) {
      const candidates = debtorPairs
        .filter((p) => p.creditorId !== sd.toMemberId && remaining[p.id]! > 0)
        .sort((a, b) => remaining[b.id]! - remaining[a.id]!);
      const next = candidates[0];
      if (!next) break;
      const take = Math.min(remaining[next.id]!, needed);
      remaining[next.id]! -= take;
      needed -= take;
      components.push({ pairDebt: next, amountAbsorbed: take, isDirect: false });
    }

    result[entryId] = { simplifiedDebtId: entryId, components };
  }

  return result;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/consolidation-map.test.ts`
Expected: PASS, 5 tests green.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/lib/balances/consolidation-map.ts apps/rakoi-web/src/lib/balances/__tests__/consolidation-map.test.ts
git commit -m "feat(web): map simplified debts to per-pair components"
```

---

### Task 5: chain-builder

**Files:**

- Create: `apps/rakoi-web/src/lib/balances/chain-builder.ts`
- Create: `apps/rakoi-web/src/lib/balances/__tests__/chain-builder.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/rakoi-web/src/lib/balances/__tests__/chain-builder.test.ts
import { describe, it, expect } from "vitest";
import { buildChain } from "../chain-builder";
import { computePairDebts } from "../per-pair-net";
import { buildPerPairMatrix } from "../per-pair-matrix";
import { EXPENSES, MEMBER_BREAKDOWN, ANA, BETO, DANI, CRIS } from "./fixtures";

describe("buildChain", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pairs = computePairDebts(matrix, MEMBER_BREAKDOWN, undefined);

  it("Beto → Ana: charges pizza+desayuno, credits taxi", () => {
    const beto2ana = pairs.find((p) => p.debtorId === BETO && p.creditorId === ANA)!;
    const rows = buildChain(beto2ana, EXPENSES);
    const charges = rows.filter((r) => r.kind === "charge");
    const credits = rows.filter((r) => r.kind === "credit");
    expect(charges.map((c) => c.description).sort()).toEqual(["Desayuno", "Pizza"]);
    expect(credits.map((c) => c.description)).toEqual(["Taxi"]);
  });

  it("invariant: sum(charges) - sum(credits) === netAmount for every pair", () => {
    for (const pair of pairs) {
      const rows = buildChain(pair, EXPENSES);
      const charges = rows.filter((r) => r.kind === "charge").reduce((s, r) => s + r.share, 0);
      const credits = rows.filter((r) => r.kind === "credit").reduce((s, r) => s + r.share, 0);
      expect(charges - credits).toBe(pair.netAmount);
    }
  });

  it("Cris → Dani: only the hostal charge, no credits", () => {
    const cris2dani = pairs.find((p) => p.debtorId === CRIS && p.creditorId === DANI)!;
    const rows = buildChain(cris2dani, EXPENSES);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe("charge");
    expect(rows[0]!.description).toBe("Hostal");
    expect(rows[0]!.share).toBe(5000);
  });

  it("orders charges before credits, each by createdAt desc", () => {
    const beto2ana = pairs.find((p) => p.debtorId === BETO && p.creditorId === ANA)!;
    const rows = buildChain(beto2ana, EXPENSES);
    const kinds = rows.map((r) => r.kind);
    const firstCreditIdx = kinds.indexOf("credit");
    const lastChargeIdx = kinds.lastIndexOf("charge");
    expect(lastChargeIdx).toBeLessThan(firstCreditIdx === -1 ? Infinity : firstCreditIdx);
  });

  it("populates payerName from the expense paidBy entry", () => {
    const beto2dani = pairs.find((p) => p.debtorId === BETO && p.creditorId === DANI)!;
    const rows = buildChain(beto2dani, EXPENSES);
    const hostal = rows.find((r) => r.description === "Hostal")!;
    expect(hostal.payerName).toBe("Dani");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/chain-builder.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `chain-builder.ts`**

```ts
// apps/rakoi-web/src/lib/balances/chain-builder.ts
import type { ChainRow, ExpenseRow, PairDebt } from "./types";

export function buildChain(pair: PairDebt, expenses: ExpenseRow[]): ChainRow[] {
  const charges: ChainRow[] = [];
  const credits: ChainRow[] = [];

  for (const expense of expenses) {
    if (expense.amount === 0) continue;

    // Charges: debtor consumed, creditor (or co-payer) paid
    const debtorSplit = expense.splits.find((s) => s.memberId === pair.debtorId);
    const debtorShare = debtorSplit ? debtorSplit.amount + debtorSplit.extraAmount : 0;
    if (debtorShare > 0) {
      for (const payer of expense.paidBy) {
        if (payer.memberId !== pair.creditorId) continue;
        const fraction = payer.amount / expense.amount;
        const portion = Math.round(debtorShare * fraction);
        if (portion === 0) continue;
        charges.push({
          kind: "charge",
          expenseId: expense.id,
          description: expense.description,
          expenseTotal: expense.amount,
          payerId: payer.memberId,
          payerName: payer.displayName,
          payerAmount: payer.amount,
          share: portion,
        });
      }
    }

    // Credits: creditor consumed, debtor (or co-payer) paid
    const creditorSplit = expense.splits.find((s) => s.memberId === pair.creditorId);
    const creditorShare = creditorSplit
      ? creditorSplit.amount + creditorSplit.extraAmount
      : 0;
    if (creditorShare > 0) {
      for (const payer of expense.paidBy) {
        if (payer.memberId !== pair.debtorId) continue;
        const fraction = payer.amount / expense.amount;
        const portion = Math.round(creditorShare * fraction);
        if (portion === 0) continue;
        credits.push({
          kind: "credit",
          expenseId: expense.id,
          description: expense.description,
          expenseTotal: expense.amount,
          payerId: payer.memberId,
          payerName: payer.displayName,
          payerAmount: payer.amount,
          share: portion,
        });
      }
    }
  }

  const byDateDesc = (
    a: { expenseId: string },
    b: { expenseId: string },
  ): number => {
    const ea = expenses.find((e) => e.id === a.expenseId)!;
    const eb = expenses.find((e) => e.id === b.expenseId)!;
    return eb.createdAt.getTime() - ea.createdAt.getTime();
  };

  charges.sort(byDateDesc);
  credits.sort(byDateDesc);

  return [...charges, ...credits];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test:unit -- apps/rakoi-web/src/lib/balances/__tests__/chain-builder.test.ts`
Expected: PASS, 5 tests green.

- [ ] **Step 5: Add barrel export and commit**

```ts
// apps/rakoi-web/src/lib/balances/index.ts
export * from "./types";
export { buildPerPairMatrix } from "./per-pair-matrix";
export type { PerPairMatrix } from "./per-pair-matrix";
export { computePairDebts } from "./per-pair-net";
export { buildConsolidationMap } from "./consolidation-map";
export { buildChain } from "./chain-builder";
```

```bash
git add apps/rakoi-web/src/lib/balances/
git commit -m "feat(web): build chain rows for per-pair debts"
```

---

## Phase 2 — Helper hook + emoji utility

### Task 6: expense-emoji helper and useViewMode hook

**Files:**

- Create: `apps/rakoi-web/src/lib/expense-emoji.ts`
- Create: `apps/rakoi-web/src/lib/__tests__/expense-emoji.test.ts`
- Create: `apps/rakoi-web/src/components/settlements/use-view-mode.ts`
- Create: `apps/rakoi-web/src/components/settlements/__tests__/use-view-mode.test.ts`

- [ ] **Step 1: Write `expense-emoji.ts`**

```ts
// apps/rakoi-web/src/lib/expense-emoji.ts
const KEYWORDS: Array<readonly [string, string]> = [
  ["pizza", "🍕"],
  ["taxi", "🚕"],
  ["uber", "🚕"],
  ["cab", "🚕"],
  ["cerveza", "🍺"],
  ["beer", "🍺"],
  ["hostal", "🏨"],
  ["hotel", "🏨"],
  ["airbnb", "🏨"],
  ["desayuno", "🥐"],
  ["breakfast", "🥐"],
  ["almuerzo", "🍽️"],
  ["lunch", "🍽️"],
  ["cena", "🍽️"],
  ["dinner", "🍽️"],
  ["helado", "🍦"],
  ["ice cream", "🍦"],
  ["café", "☕"],
  ["cafe", "☕"],
  ["coffee", "☕"],
  ["super", "🛒"],
  ["mercado", "🛒"],
  ["supermarket", "🛒"],
  ["grocer", "🛒"],
  ["combustible", "⛽"],
  ["gasolina", "⛽"],
  ["gas", "⛽"],
];

export function expenseEmoji(description: string): string {
  const lower = description.toLowerCase();
  for (const [needle, emoji] of KEYWORDS) {
    if (lower.includes(needle)) return emoji;
  }
  return "💸";
}
```

- [ ] **Step 2: Write the test for emoji helper**

```ts
// apps/rakoi-web/src/lib/__tests__/expense-emoji.test.ts
import { describe, it, expect } from "vitest";
import { expenseEmoji } from "../expense-emoji";

describe("expenseEmoji", () => {
  it("matches known keywords case-insensitively", () => {
    expect(expenseEmoji("Pizza Margherita")).toBe("🍕");
    expect(expenseEmoji("UBER ride")).toBe("🚕");
    expect(expenseEmoji("Cervezas y maní")).toBe("🍺");
  });

  it("falls back to a generic emoji for unknown descriptions", () => {
    expect(expenseEmoji("Random thing")).toBe("💸");
    expect(expenseEmoji("")).toBe("💸");
  });
});
```

- [ ] **Step 3: Write `use-view-mode.ts`**

```ts
// apps/rakoi-web/src/components/settlements/use-view-mode.ts
import { useState, useCallback } from "react";

export type ViewMode = "detailed" | "optimized";

const STORAGE_PREFIX = "rakoi:settlements-view:";

export function useViewMode(groupId: string): [ViewMode, (next: ViewMode) => void] {
  const key = `${STORAGE_PREFIX}${groupId}`;
  const [mode, setMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "detailed";
    const stored = window.localStorage.getItem(key);
    return stored === "optimized" ? "optimized" : "detailed";
  });

  const update = useCallback(
    (next: ViewMode) => {
      setMode(next);
      if (typeof window !== "undefined") window.localStorage.setItem(key, next);
    },
    [key],
  );

  return [mode, update];
}
```

- [ ] **Step 4: Write the test for useViewMode**

```tsx
// apps/rakoi-web/src/components/settlements/__tests__/use-view-mode.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useViewMode } from "../use-view-mode";

describe("useViewMode", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to detailed when nothing is stored", () => {
    const { result } = renderHook(() => useViewMode("g1"));
    expect(result.current[0]).toBe("detailed");
  });

  it("hydrates from localStorage", () => {
    window.localStorage.setItem("rakoi:settlements-view:g1", "optimized");
    const { result } = renderHook(() => useViewMode("g1"));
    expect(result.current[0]).toBe("optimized");
  });

  it("persists changes to localStorage", () => {
    const { result } = renderHook(() => useViewMode("g1"));
    act(() => result.current[1]("optimized"));
    expect(window.localStorage.getItem("rakoi:settlements-view:g1")).toBe("optimized");
    expect(result.current[0]).toBe("optimized");
  });

  it("uses different keys per group", () => {
    window.localStorage.setItem("rakoi:settlements-view:g1", "optimized");
    const { result: r1 } = renderHook(() => useViewMode("g1"));
    const { result: r2 } = renderHook(() => useViewMode("g2"));
    expect(r1.current[0]).toBe("optimized");
    expect(r2.current[0]).toBe("detailed");
  });
});
```

- [ ] **Step 5: Run tests and type-check**

Run: `bun run test:web -- expense-emoji use-view-mode`
Expected: all green.
Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/lib/expense-emoji.ts apps/rakoi-web/src/lib/__tests__/expense-emoji.test.ts apps/rakoi-web/src/components/settlements/use-view-mode.ts apps/rakoi-web/src/components/settlements/__tests__/use-view-mode.test.ts
git commit -m "feat(web): add expense emoji helper and view-mode persistence hook"
```

---

### Task 7: useBalancesDerived hook

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/use-balances-derived.ts`
- Create: `apps/rakoi-web/src/components/settlements/__tests__/use-balances-derived.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/settlements/__tests__/use-balances-derived.test.tsx
import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useBalancesDerived } from "../use-balances-derived";
import {
  EXPENSES,
  MEMBER_BREAKDOWN,
  SIMPLIFIED_DEBTS,
  ANA,
  BETO,
  DANI,
} from "@/lib/balances/__tests__/fixtures";
import { simplifiedDebtId } from "@/lib/balances";

describe("useBalancesDerived", () => {
  it("returns memoized pairDebts and consolidationMap", () => {
    const { result } = renderHook(() =>
      useBalancesDerived({
        expenses: EXPENSES,
        memberBreakdown: MEMBER_BREAKDOWN,
        simplifiedDebts: SIMPLIFIED_DEBTS,
        currentMemberId: ANA,
      }),
    );
    expect(result.current.pairDebts).toHaveLength(5);
    const beto2dani = result.current.consolidationMap[simplifiedDebtId(BETO, DANI)];
    expect(beto2dani?.components).toHaveLength(2);
  });

  it("returns same reference on rerender with identical inputs", () => {
    const props = {
      expenses: EXPENSES,
      memberBreakdown: MEMBER_BREAKDOWN,
      simplifiedDebts: SIMPLIFIED_DEBTS,
      currentMemberId: ANA,
    };
    const { result, rerender } = renderHook((p: typeof props) => useBalancesDerived(p), {
      initialProps: props,
    });
    const first = result.current;
    rerender(props);
    expect(result.current.pairDebts).toBe(first.pairDebts);
    expect(result.current.consolidationMap).toBe(first.consolidationMap);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test:web -- use-balances-derived`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `use-balances-derived.ts`**

```ts
// apps/rakoi-web/src/components/settlements/use-balances-derived.ts
import { useMemo } from "react";
import {
  buildPerPairMatrix,
  computePairDebts,
  buildConsolidationMap,
  type PairDebt,
  type ConsolidationEntry,
  type ExpenseRow,
  type MemberBreakdown,
  type SimplifiedDebt,
} from "@/lib/balances";

type Input = {
  expenses: ExpenseRow[];
  memberBreakdown: MemberBreakdown[];
  simplifiedDebts: SimplifiedDebt[];
  currentMemberId: string | undefined;
};

type Output = {
  pairDebts: PairDebt[];
  consolidationMap: Record<string, ConsolidationEntry>;
};

export function useBalancesDerived(input: Input): Output {
  const { expenses, memberBreakdown, simplifiedDebts, currentMemberId } = input;

  const pairDebts = useMemo(() => {
    const matrix = buildPerPairMatrix(expenses);
    return computePairDebts(matrix, memberBreakdown, currentMemberId);
  }, [expenses, memberBreakdown, currentMemberId]);

  const consolidationMap = useMemo(
    () => buildConsolidationMap(pairDebts, simplifiedDebts),
    [pairDebts, simplifiedDebts],
  );

  return { pairDebts, consolidationMap };
}
```

- [ ] **Step 4: Run tests**

Run: `bun run test:web -- use-balances-derived`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/settlements/use-balances-derived.ts apps/rakoi-web/src/components/settlements/__tests__/use-balances-derived.test.tsx
git commit -m "feat(web): memoize per-pair derivation in a hook"
```

---

## Phase 3 — Detailed view components

### Task 8: card-header component

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/card-header.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/rakoi-web/src/components/settlements/card-header.tsx
import { Avatar, AvatarFallback, Badge } from "@rakoi/web-ui";
import { ArrowRight, ChevronDown } from "lucide-react";
import { formatAmount } from "@/lib/format";

export type CardHeaderProps = {
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  amount: number;
  remainingAmount?: number;
  currencyCode: string;
  currentMemberId: string | undefined;
  status?: "pending" | "partial" | "settled";
  isExpanded: boolean;
  badgeText?: string;
  onToggle: () => void;
};

export function CardHeader(props: CardHeaderProps) {
  const {
    debtorId,
    debtorName,
    creditorId,
    creditorName,
    amount,
    remainingAmount,
    currencyCode,
    currentMemberId,
    status = "pending",
    isExpanded,
    badgeText,
    onToggle,
  } = props;

  const debtorIsYou = debtorId === currentMemberId;
  const creditorIsYou = creditorId === currentMemberId;

  const amountClass =
    status === "settled"
      ? "text-positive"
      : debtorIsYou
        ? "text-negative"
        : creditorIsYou
          ? "text-positive"
          : "text-gold-400";

  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left bg-transparent border-0 p-4 cursor-pointer flex items-center gap-3"
    >
      <Avatar size="sm">
        <AvatarFallback className="bg-negative-muted text-negative font-bold">
          {debtorName.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <ArrowRight className="size-3.5 text-fg-muted shrink-0" />
      <Avatar size="sm">
        <AvatarFallback className="bg-positive-muted text-positive font-bold">
          {creditorName.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-fg truncate">
          <span className={debtorIsYou ? "text-negative font-bold" : ""}>
            {debtorIsYou ? "You" : debtorName}
          </span>
          <span className="text-fg-muted"> pays </span>
          <span className={creditorIsYou ? "text-positive font-bold" : ""}>
            {creditorIsYou ? "You" : creditorName}
          </span>
        </p>
        {badgeText && (
          <Badge className="mt-1 text-[10px] bg-gold-muted text-gold-400 border-gold-400/20">
            {badgeText}
          </Badge>
        )}
      </div>

      <div className="text-right shrink-0">
        <p
          className={`font-display font-extrabold text-xl tracking-tight ${amountClass} tabular-nums`}
        >
          {formatAmount(remainingAmount ?? amount, currencyCode)}
        </p>
        {remainingAmount !== undefined && remainingAmount !== amount && (
          <p className="text-[10px] text-fg-muted tabular-nums">
            of {formatAmount(amount, currencyCode)}
          </p>
        )}
      </div>
      <ChevronDown
        className={`size-4 text-fg-muted shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
      />
    </button>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add apps/rakoi-web/src/components/settlements/card-header.tsx
git commit -m "feat(web): add settlement card header component"
```

---

### Task 9: chain-row component

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/chain-row.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/rakoi-web/src/components/settlements/chain-row.tsx
import { formatAmount } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import type { ChainRow as ChainRowType } from "@/lib/balances";

export type ChainRowProps = {
  row: ChainRowType;
  currencyCode: string;
  debtorName: string;
  creditorName: string;
};

export function ChainRow({ row, currencyCode, debtorName, creditorName }: ChainRowProps) {
  const isCharge = row.kind === "charge";
  const sign = isCharge ? "+" : "−";
  const colorClass = isCharge ? "text-accent" : "text-gold-400";
  const subjectName = isCharge ? debtorName : creditorName;

  return (
    <div className="flex items-center gap-3 py-2 px-3 rounded-lg bg-surface border border-border">
      <div className="size-9 rounded-md bg-surface-hover flex items-center justify-center text-lg shrink-0">
        {expenseEmoji(row.description)}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-fg truncate">{row.description}</p>
        <p className="text-[10px] text-fg-muted">
          total {formatAmount(row.expenseTotal, currencyCode)} · paid by {row.payerName}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className={`font-mono text-sm font-bold tabular-nums ${colorClass}`}>
          {sign}
          {formatAmount(row.share, currencyCode)}
        </p>
        <p className="text-[10px] text-fg-muted">
          {isCharge ? `${subjectName}'s share` : `${subjectName} consumed`}
        </p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Type-check and commit**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

```bash
git add apps/rakoi-web/src/components/settlements/chain-row.tsx
git commit -m "feat(web): add chain row component for settlements"
```

---

### Task 10: chain component (lead-in + rows + sum equation)

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/chain.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/rakoi-web/src/components/settlements/chain.tsx
import { formatAmount } from "@/lib/format";
import { ChainRow } from "./chain-row";
import type { PairDebt, ChainRow as ChainRowType } from "@/lib/balances";

export type ChainProps = {
  pair: PairDebt;
  rows: ChainRowType[];
  currencyCode: string;
};

export function Chain({ pair, rows, currencyCode }: ChainProps) {
  const charges = rows.filter((r) => r.kind === "charge");
  const credits = rows.filter((r) => r.kind === "credit");
  const chargeTotal = charges.reduce((s, r) => s + r.share, 0);
  const creditTotal = credits.reduce((s, r) => s + r.share, 0);

  return (
    <div className="space-y-3 px-4 pb-4">
      <p className="text-xs text-fg-secondary leading-relaxed">
        <span className="font-medium text-fg">{pair.debtorName}</span> consumed shares in{" "}
        <span className="font-bold">{charges.length}</span>{" "}
        expense{charges.length !== 1 ? "s" : ""}
        {credits.length > 0 && (
          <>
            {" "}and paid for{" "}
            <span className="font-bold">{credits.length}</span> share
            {credits.length !== 1 ? "s" : ""} that {pair.creditorName} consumed
          </>
        )}
        .
      </p>

      <div className="space-y-1.5">
        {rows.map((row) => (
          <ChainRow
            key={`${row.kind}-${row.expenseId}-${row.payerId}`}
            row={row}
            currencyCode={currencyCode}
            debtorName={pair.debtorName}
            creditorName={pair.creditorName}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-accent/30 font-mono text-xs tabular-nums">
        <span className="text-fg-muted text-[10px] uppercase tracking-widest">Sum</span>
        <span className="text-accent font-bold">+{formatAmount(chargeTotal, currencyCode)}</span>
        {credits.length > 0 && (
          <>
            <span className="text-fg-muted">−</span>
            <span className="text-gold-400 font-bold">
              {formatAmount(creditTotal, currencyCode)}
            </span>
          </>
        )}
        <span className="text-fg-muted">=</span>
        <span className="text-accent font-extrabold text-sm">
          {formatAmount(pair.netAmount, currencyCode)}
        </span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Type-check and commit**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

```bash
git add apps/rakoi-web/src/components/settlements/chain.tsx
git commit -m "feat(web): add chain component with lead-in and sum equation"
```

---

### Task 11: payment-history component (extracted)

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/payment-history.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/rakoi-web/src/components/settlements/payment-history.tsx
import { Badge } from "@rakoi/web-ui";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import type { PaymentRow } from "@/server-functions/get-group-balances";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

const PAYMENT_STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  payment_submitted: {
    label: "Awaiting",
    className: "bg-gold-muted text-gold-400 border-gold-400/20",
  },
  confirmed: {
    label: "Confirmed",
    className: "bg-positive-muted text-positive border-positive-border",
  },
  disputed: {
    label: "Disputed",
    className: "bg-negative-muted text-negative border-negative-border",
  },
};

export function PaymentHistory({
  payments,
  currencyCode,
}: {
  payments: PaymentRow[];
  currencyCode: string;
}) {
  if (payments.length === 0) return null;

  return (
    <div className="px-4 pb-4 space-y-1.5">
      <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold">
        Payments
      </p>
      {payments.map((p) => {
        const status = PAYMENT_STATUS_CONFIG[p.status] ?? {
          label: p.status,
          className: "bg-surface text-fg-muted border-border",
        };
        return (
          <div
            key={p.id}
            className="flex items-center justify-between py-1.5 px-2.5 bg-surface-hover/50 rounded-lg text-xs"
          >
            <div className="flex items-center gap-2">
              <Badge className={`text-[10px] ${status.className}`}>{status.label}</Badge>
              <span className="font-medium text-fg">{formatAmount(p.amount, currencyCode)}</span>
              <span className="text-fg-muted">
                {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
              </span>
            </div>
            <span className="text-fg-muted">
              {new Date(p.createdAt).toLocaleDateString("es-PE", {
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Type-check and commit**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

```bash
git add apps/rakoi-web/src/components/settlements/payment-history.tsx
git commit -m "feat(web): extract payment history into settlements module"
```

---

### Task 12: pay-actions component (Pay / Mark Paid / Remind / WhatsApp — Detailed branch only)

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/pay-actions.tsx`

- [ ] **Step 1: Write the component**

```tsx
// apps/rakoi-web/src/components/settlements/pay-actions.tsx
import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
  Input,
  Label,
  Textarea,
} from "@rakoi/web-ui";
import { Bell, MessageCircle } from "lucide-react";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import { createSettlement } from "@/server-functions/create-settlement";
import { createPayment } from "@/server-functions/create-payment";
import { sendReminder } from "@/server-functions/collections";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

export type PayActionsProps = {
  groupId: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  amount: number;
  currencyCode: string;
  currentMemberId: string | undefined;
  isSettled: boolean;
};

export function PayActions(props: PayActionsProps) {
  const {
    groupId,
    debtorId,
    debtorName,
    creditorId,
    creditorName,
    amount,
    currencyCode,
    currentMemberId,
    isSettled,
  } = props;

  const queryClient = useQueryClient();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("");
  const [payNote, setPayNote] = useState("");

  const isCreditor = currentMemberId === creditorId;
  const isDebtor = currentMemberId === debtorId;
  if (isSettled || (!isCreditor && !isDebtor)) return null;

  const defaultAmount = (amount / 100).toFixed(2);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const remindMutation = useMutation({
    mutationFn: async () => {
      const result = await sendReminder({
        data: { groupId, debtorMemberId: debtorId, amount },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => toast.success("Reminder sent"),
    onError: (err: Error) => {
      captureException(err, { source: "send_reminder", groupId });
      toast.error(err.message || "Failed to send reminder");
    },
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      const amountCentimos = Math.round(parseFloat(payAmount) * 100);
      if (Number.isNaN(amountCentimos) || amountCentimos <= 0) throw new Error("Invalid amount");
      if (!payMethod) throw new Error("Select a payment method");
      const settlement = await createSettlement({
        data: { groupId, debtorId, creditorId, amount },
      });
      if (settlement.error) throw new Error(settlement.error.message);
      const payment = await createPayment({
        data: {
          settlementId: settlement.data!.id,
          amount: amountCentimos,
          method: payMethod,
          note: payNote || undefined,
        },
      });
      if (payment.error) throw new Error(payment.error.message);
      return payment.data;
    },
    onSuccess: () => {
      track(isCreditor ? "creditor_marked_paid" : "payment_submitted");
      invalidateAll();
      toast.success(isCreditor ? "Marked as paid" : "Payment submitted — awaiting confirmation");
      setPaymentOpen(false);
      setPayAmount("");
      setPayMethod("");
      setPayNote("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_payment", groupId });
      toast.error(err.message || "Failed to record payment");
    },
  });

  return (
    <div className="border-t border-border px-4 py-2.5 flex items-center gap-2">
      {isCreditor && (
        <>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => remindMutation.mutate()}
            disabled={remindMutation.isPending}
            title="Send reminder"
          >
            <Bell className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            title="Send WhatsApp reminder"
            onClick={() => {
              const text = `Hey ${debtorName}, you owe ${formatAmount(amount, currencyCode)} on Rakoi. Can you pay when you get a chance?`;
              window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
            }}
          >
            <MessageCircle className="h-3.5 w-3.5" />
          </Button>
        </>
      )}
      <Dialog
        open={paymentOpen}
        onOpenChange={(open) => {
          setPaymentOpen(open);
          if (open) setPayAmount(defaultAmount);
          else {
            setPayAmount("");
            setPayMethod("");
            setPayNote("");
          }
        }}
      >
        <DialogTrigger
          render={
            <Button variant="positive" size="sm">
              {isCreditor ? "Mark Paid" : "Pay"}
            </Button>
          }
        />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isCreditor ? "Mark as Paid" : "Submit Payment"}</DialogTitle>
            <DialogDescription>
              {isCreditor
                ? `Confirm that ${debtorName} paid you`
                : `Record your payment to ${creditorName}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="pay-amount">Amount</Label>
              <Input
                id="pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                max={defaultAmount}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder={defaultAmount}
              />
              <p className="text-xs text-fg-muted mt-1">
                Max: {formatAmount(amount, currencyCode)}
              </p>
            </div>
            <div>
              <Label>Payment Method</Label>
              <div className="flex flex-wrap gap-2 mt-1.5">
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                  <Button
                    key={value}
                    variant={payMethod === value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setPayMethod(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="pay-note">Note (optional)</Label>
              <Textarea
                id="pay-note"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="e.g., Sent via Yape at 3pm"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button
              variant="positive"
              onClick={() => payMutation.mutate()}
              disabled={payMutation.isPending || !payMethod || !payAmount}
            >
              {payMutation.isPending
                ? "..."
                : isCreditor
                  ? "Confirm Payment"
                  : "Submit Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
```

- [ ] **Step 2: Type-check and commit**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

```bash
git add apps/rakoi-web/src/components/settlements/pay-actions.tsx
git commit -m "feat(web): add settlements pay actions component (detailed branch)"
```

---

### Task 13: pair-debt-card composition

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/pair-debt-card.tsx`
- Create: `apps/rakoi-web/src/components/settlements/__tests__/pair-debt-card.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// apps/rakoi-web/src/components/settlements/__tests__/pair-debt-card.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PairDebtCard } from "../pair-debt-card";
import { computePairDebts } from "@/lib/balances/per-pair-net";
import { buildPerPairMatrix } from "@/lib/balances/per-pair-matrix";
import { buildChain } from "@/lib/balances/chain-builder";
import {
  EXPENSES,
  MEMBER_BREAKDOWN,
  ANA,
  BETO,
} from "@/lib/balances/__tests__/fixtures";

vi.mock("@/server-functions/create-settlement", () => ({ createSettlement: vi.fn() }));
vi.mock("@/server-functions/create-payment", () => ({ createPayment: vi.fn() }));
vi.mock("@/server-functions/collections", () => ({ sendReminder: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

function renderWithClient(node: React.ReactNode) {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe("PairDebtCard", () => {
  const matrix = buildPerPairMatrix(EXPENSES);
  const pair = computePairDebts(matrix, MEMBER_BREAKDOWN, undefined).find(
    (p) => p.debtorId === BETO && p.creditorId === ANA,
  )!;
  const rows = buildChain(pair, EXPENSES);

  it("renders the header collapsed and shows names + amount", () => {
    renderWithClient(
      <PairDebtCard
        pair={pair}
        rows={rows}
        payments={[]}
        currencyCode="PEN"
        groupId="g1"
        currentMemberId={undefined}
      />,
    );
    expect(screen.getByText(/Beto/)).toBeInTheDocument();
    expect(screen.getByText(/Ana/)).toBeInTheDocument();
    expect(screen.getByText(/S\/21\.00/)).toBeInTheDocument();
  });

  it("expands to show the chain rows on click", () => {
    renderWithClient(
      <PairDebtCard
        pair={pair}
        rows={rows}
        payments={[]}
        currencyCode="PEN"
        groupId="g1"
        currentMemberId={undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Beto/ }));
    expect(screen.getByText("Pizza")).toBeInTheDocument();
    expect(screen.getByText("Desayuno")).toBeInTheDocument();
    expect(screen.getByText("Taxi")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test:web -- pair-debt-card`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `pair-debt-card.tsx`**

```tsx
// apps/rakoi-web/src/components/settlements/pair-debt-card.tsx
import { useState, forwardRef } from "react";
import { Card } from "@rakoi/web-ui";
import { CardHeader } from "./card-header";
import { Chain } from "./chain";
import { PaymentHistory } from "./payment-history";
import { PayActions } from "./pay-actions";
import type { PairDebt, ChainRow } from "@/lib/balances";
import type { PaymentRow } from "@/server-functions/get-group-balances";

export type PairDebtCardProps = {
  pair: PairDebt;
  rows: ChainRow[];
  payments: PaymentRow[];
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
  /** Optional: paid amount derived from the matching DB Settlement record(s). */
  paidAmount?: number;
};

export const PairDebtCard = forwardRef<HTMLDivElement, PairDebtCardProps>(
  function PairDebtCard(props, ref) {
    const { pair, rows, payments, currencyCode, groupId, currentMemberId, paidAmount = 0 } = props;
    const [isExpanded, setIsExpanded] = useState(false);

    const remaining = Math.max(0, pair.netAmount - paidAmount);
    const status: "pending" | "partial" | "settled" =
      remaining === 0 ? "settled" : paidAmount > 0 ? "partial" : "pending";

    const hasPendingForCurrent =
      currentMemberId === pair.debtorId &&
      payments.some((p) => p.status === "payment_submitted");
    const badge = hasPendingForCurrent
      ? `⏳ Awaiting confirmation from ${pair.creditorName}`
      : undefined;

    return (
      <Card ref={ref} data-pair-id={pair.id} className="overflow-hidden">
        <CardHeader
          debtorId={pair.debtorId}
          debtorName={pair.debtorName}
          creditorId={pair.creditorId}
          creditorName={pair.creditorName}
          amount={pair.netAmount}
          remainingAmount={status === "partial" ? remaining : undefined}
          currencyCode={currencyCode}
          currentMemberId={currentMemberId}
          status={status}
          isExpanded={isExpanded}
          badgeText={badge}
          onToggle={() => setIsExpanded((v) => !v)}
        />
        {isExpanded && (
          <div className="border-t border-border">
            <Chain pair={pair} rows={rows} currencyCode={currencyCode} />
            {payments.length > 0 && (
              <PaymentHistory payments={payments} currencyCode={currencyCode} />
            )}
          </div>
        )}
        {!hasPendingForCurrent && (
          <PayActions
            groupId={groupId}
            debtorId={pair.debtorId}
            debtorName={pair.debtorName}
            creditorId={pair.creditorId}
            creditorName={pair.creditorName}
            amount={remaining}
            currencyCode={currencyCode}
            currentMemberId={currentMemberId}
            isSettled={status === "settled"}
          />
        )}
      </Card>
    );
  },
);
```

- [ ] **Step 4: Run tests**

Run: `bun run test:web -- pair-debt-card`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/components/settlements/pair-debt-card.tsx apps/rakoi-web/src/components/settlements/__tests__/pair-debt-card.test.tsx
git commit -m "feat(web): compose pair debt card with chain unfold"
```

---

### Task 14: empty-state and pending-banner

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/empty-state.tsx`
- Create: `apps/rakoi-web/src/components/settlements/pending-banner.tsx`

- [ ] **Step 1: Write `empty-state.tsx`**

```tsx
// apps/rakoi-web/src/components/settlements/empty-state.tsx
import { Card, CardContent } from "@rakoi/web-ui";

export function EmptyState({ message }: { message?: string }) {
  return (
    <Card>
      <CardContent className="p-8 text-center">
        <p className="text-fg-secondary text-sm">
          {message ?? "All settled! 🎉"}
        </p>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Write `pending-banner.tsx`**

```tsx
// apps/rakoi-web/src/components/settlements/pending-banner.tsx
import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
  Label,
  Textarea,
} from "@rakoi/web-ui";
import { Check, X } from "lucide-react";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import type { PaymentRow, SettlementRow } from "@/server-functions/get-group-balances";
import { confirmPayment } from "@/server-functions/confirm-payment";
import { disputePayment } from "@/server-functions/dispute-payment";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

type PendingItem = PaymentRow & { settlement: SettlementRow };

export function PendingBanner({
  pending,
  groupId,
  currencyCode,
  currentMemberId,
}: {
  pending: PendingItem[];
  groupId: string;
  currencyCode: string;
  currentMemberId: string | undefined;
}) {
  if (pending.length === 0) return null;
  return (
    <div className="space-y-2.5 mb-4">
      {pending.map((p) => (
        <PendingRow
          key={p.id}
          payment={p}
          groupId={groupId}
          currencyCode={currencyCode}
          currentMemberId={currentMemberId}
        />
      ))}
    </div>
  );
}

function PendingRow({
  payment,
  groupId,
  currencyCode,
  currentMemberId,
}: {
  payment: PendingItem;
  groupId: string;
  currencyCode: string;
  currentMemberId: string | undefined;
}) {
  const queryClient = useQueryClient();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState("");

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const r = await confirmPayment({ data: { paymentId: payment.id } });
      if (r.error) throw new Error(r.error.message);
      return r.data;
    },
    onSuccess: () => {
      track("payment_confirmed");
      invalidateAll();
      toast.success("Payment confirmed");
    },
    onError: (err: Error) => {
      captureException(err, { source: "confirm_payment", groupId });
      toast.error(err.message || "Failed to confirm payment");
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      const r = await disputePayment({
        data: { paymentId: payment.id, reason: reason || undefined },
      });
      if (r.error) throw new Error(r.error.message);
      return r.data;
    },
    onSuccess: () => {
      track("payment_disputed");
      invalidateAll();
      toast.success("Payment disputed");
      setDisputeOpen(false);
      setReason("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "dispute_payment", groupId });
      toast.error(err.message || "Failed to dispute payment");
    },
  });

  const submitterName =
    payment.submittedBy === currentMemberId ? "You" : payment.submitterName;

  return (
    <Card className="border-gold-400/30">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg">
              {submitterName} says they paid{" "}
              <span className="font-display font-bold text-accent">
                {formatAmount(payment.amount, currencyCode)}
              </span>
            </p>
            <p className="text-xs text-fg-muted">
              via {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
              {payment.note && ` — "${payment.note}"`}
            </p>
            <p className="text-xs text-fg-muted">
              {new Date(payment.createdAt).toLocaleDateString("es-PE", {
                month: "short",
                day: "numeric",
              })}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="positive"
              size="sm"
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending}
            >
              <Check className="size-3.5" />
              Confirm
            </Button>
            <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
              <DialogTrigger render={<Button variant="outline" size="sm" />}>
                <X className="size-3.5" />
                Dispute
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Dispute Payment</DialogTitle>
                  <DialogDescription>
                    {submitterName} says they paid{" "}
                    {formatAmount(payment.amount, currencyCode)}. If you didn't receive this,
                    dispute it.
                  </DialogDescription>
                </DialogHeader>
                <div>
                  <Label htmlFor="dispute-reason">Reason (optional)</Label>
                  <Textarea
                    id="dispute-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., I didn't receive this transfer"
                    rows={2}
                  />
                </div>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                  <Button
                    variant="destructive"
                    onClick={() => disputeMutation.mutate()}
                    disabled={disputeMutation.isPending}
                  >
                    {disputeMutation.isPending ? "..." : "Dispute Payment"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Type-check and commit**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

```bash
git add apps/rakoi-web/src/components/settlements/empty-state.tsx apps/rakoi-web/src/components/settlements/pending-banner.tsx
git commit -m "feat(web): add empty state and pending banner components"
```

---

### Task 15: settlements-section orchestrator (Detailed view only)

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/settlements-section.tsx`

- [ ] **Step 1: Write the component (Detailed-only path; Optimized branch is a TODO marker that will be filled in Task 18)**

```tsx
// apps/rakoi-web/src/components/settlements/settlements-section.tsx
import { useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { getGroupBalances } from "@/server-functions/get-group-balances";
import { useBalancesDerived } from "./use-balances-derived";
import { useViewMode } from "./use-view-mode";
import { PairDebtCard } from "./pair-debt-card";
import { EmptyState } from "./empty-state";
import { PendingBanner } from "./pending-banner";
import { buildChain } from "@/lib/balances";
import type { PairDebt } from "@/lib/balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

export const settlementsBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => getGroupBalances({ data: { groupId } }),
  });

export type SettlementsSectionProps = {
  groupId: string;
  currentMemberId: string | undefined;
  currencyCode: string;
};

export function SettlementsSection({
  groupId,
  currentMemberId,
  currencyCode,
}: SettlementsSectionProps) {
  const { data: response } = useQuery(settlementsBalancesQueryOptions(groupId));
  const [viewMode] = useViewMode(groupId);

  const data = response?.data;
  const expenses = data?.expenses ?? [];
  const memberBreakdown = data?.memberBreakdown ?? [];
  const simplifiedDebts = data?.simplifiedDebts ?? [];
  const settlements = data?.settlements ?? [];

  const { pairDebts } = useBalancesDerived({
    expenses,
    memberBreakdown,
    simplifiedDebts,
    currentMemberId,
  });

  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const paymentsByPair = useMemo(() => {
    const map = new Map<string, typeof settlements[number]["payments"]>();
    for (const s of settlements) {
      const key = `pair-${s.debtorId}-${s.creditorId}`;
      const list = map.get(key) ?? [];
      list.push(...s.payments);
      map.set(key, list);
    }
    return map;
  }, [settlements]);

  const paidByPair = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of settlements) {
      const key = `pair-${s.debtorId}-${s.creditorId}`;
      const paid = s.originalAmount - s.remainingAmount;
      map.set(key, (map.get(key) ?? 0) + paid);
    }
    return map;
  }, [settlements]);

  const pending = useMemo(
    () =>
      settlements.flatMap((s) =>
        s.creditorId === currentMemberId
          ? s.payments
              .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
              .map((p) => ({ ...p, settlement: s }))
          : [],
      ),
    [settlements, currentMemberId],
  );

  if (pairDebts.length === 0) {
    return (
      <section>
        <h2 className="font-display font-bold text-base text-fg mb-3">Who owes who?</h2>
        <EmptyState />
      </section>
    );
  }

  // viewMode === "optimized" branch is wired in Task 18.
  return (
    <section>
      <h2 className="font-display font-bold text-base text-fg mb-3">Who owes who?</h2>
      <PendingBanner
        pending={pending}
        groupId={groupId}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
      />
      <div className="space-y-2.5">
        {pairDebts.map((pair: PairDebt) => (
          <PairDebtCard
            key={pair.id}
            ref={(el) => {
              if (el) cardRefs.current.set(pair.id, el);
              else cardRefs.current.delete(pair.id);
            }}
            pair={pair}
            rows={buildChain(pair, expenses)}
            payments={paymentsByPair.get(pair.id) ?? []}
            paidAmount={paidByPair.get(pair.id) ?? 0}
            currencyCode={currencyCode}
            groupId={groupId}
            currentMemberId={currentMemberId}
          />
        ))}
      </div>
      {viewMode === "optimized" && null /* filled in Task 18 */}
    </section>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add apps/rakoi-web/src/components/settlements/settlements-section.tsx
git commit -m "feat(web): add settlements section orchestrator (detailed view)"
```

---

### Task 16: Mount the new section in the route behind a feature flag

**Files:**

- Modify: `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`

- [ ] **Step 1: Add a feature-flag helper and conditional mount**

Add this import at the top of the file (near other component imports, after line 30):

```tsx
import { SettlementsSection } from "@/components/settlements/settlements-section";
```

Inside the `GroupDetailPage` function, **above** the `return (` (around line 191), add:

```tsx
const useNewSettlements =
  typeof window !== "undefined" &&
  window.localStorage.getItem("rakoi:settlements-v2") === "on";
```

Then in JSX, replace **only** the `<section>` block that renders the existing settlements (currently lines 304–342, the block under `{/* Settlements Column */}`) with:

```tsx
{useNewSettlements ? (
  <SettlementsSection
    groupId={groupId}
    currentMemberId={currentMemberId}
    currencyCode={group.currencyCode}
  />
) : allSettlements.length > 0 ? (
  <section>
    <div className="flex items-center justify-between mb-2">
      <h2 className="font-display font-bold text-base text-fg">Who owes who?</h2>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShowDetails(true)}
        className="text-fg-muted"
      >
        <BarChart3 className="h-3.5 w-3.5 mr-1" />
        Details
      </Button>
    </div>
    <div className="space-y-2.5">
      {allSettlements.map((settlement) => (
        <SettlementCard
          key={settlement.id}
          settlement={settlement}
          currencyCode={group.currencyCode}
          currentMemberId={currentMemberId}
          groupId={groupId}
        />
      ))}
    </div>
  </section>
) : (
  <div>
    <h2 className="font-display font-bold text-base text-fg mb-2">Settlements</h2>
    <Card>
      <CardContent className="p-8 text-center">
        <p className="text-fg-secondary text-xs">
          No settlements yet. Add expenses to generate balances.
        </p>
      </CardContent>
    </Card>
  </div>
)}
```

Do **not** delete `AccumulatedDebtsSection` or the pending payments section yet — they remain wired for the old code path.

- [ ] **Step 2: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

- [ ] **Step 3: Manual smoke test (dev server)**

Run: `bun run dev --filter rakoi-web` (in another terminal)

- Open a group with 3+ members and at least one expense.
- In browser devtools console: `localStorage.setItem("rakoi:settlements-v2", "on")` and reload.
- Verify the new section renders, cards expand, and amounts match the manual calculation.
- Run `localStorage.removeItem("rakoi:settlements-v2")` and reload — confirm the old UI is unchanged.

- [ ] **Step 4: Commit**

```bash
git add apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx
git commit -m "feat(web): mount new settlements section behind localStorage flag"
```

---

## Phase 4 — Optimized view

### Task 17: view-mode-dropdown and consolidation-summary

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/view-mode-dropdown.tsx`
- Create: `apps/rakoi-web/src/components/settlements/consolidation-summary.tsx`

- [ ] **Step 1: Write `view-mode-dropdown.tsx`**

```tsx
// apps/rakoi-web/src/components/settlements/view-mode-dropdown.tsx
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@rakoi/web-ui";
import type { ViewMode } from "./use-view-mode";

export function ViewModeDropdown({
  mode,
  detailedCount,
  optimizedCount,
  onChange,
}: {
  mode: ViewMode;
  detailedCount: number;
  optimizedCount: number;
  onChange: (next: ViewMode) => void;
}) {
  return (
    <Select value={mode} onValueChange={(v) => onChange(v as ViewMode)}>
      <SelectTrigger className="w-auto h-8 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="detailed">
          Detailed ({detailedCount} debt{detailedCount !== 1 ? "s" : ""})
        </SelectItem>
        <SelectItem value="optimized">
          Optimized ({optimizedCount} payment{optimizedCount !== 1 ? "s" : ""})
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
```

- [ ] **Step 2: Write `consolidation-summary.tsx`**

```tsx
// apps/rakoi-web/src/components/settlements/consolidation-summary.tsx
import { formatAmount } from "@/lib/format";
import type { ConsolidationEntry } from "@/lib/balances";

export function ConsolidationSummary({
  entry,
  currencyCode,
  onComponentClick,
}: {
  entry: ConsolidationEntry;
  currencyCode: string;
  onComponentClick: (pairId: string) => void;
}) {
  const total = entry.components.reduce((s, c) => s + c.amountAbsorbed, 0);
  const redirected = entry.components.filter((c) => !c.isDirect).length;

  return (
    <div className="space-y-3 px-4 pb-4">
      <p className="text-xs text-fg-muted uppercase tracking-widest font-bold">
        This consolidation equals:
      </p>
      <ul className="space-y-1.5">
        {entry.components.map((c) => (
          <li key={c.pairDebt.id}>
            <button
              type="button"
              onClick={() => onComponentClick(c.pairDebt.id)}
              className="w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface border border-border hover:border-accent/40 transition-colors cursor-pointer"
            >
              <span className="text-xs text-fg">
                <span className="font-medium">{c.pairDebt.debtorName}</span>
                <span className="text-fg-muted"> → </span>
                <span className="font-medium">{c.pairDebt.creditorName}</span>
                {!c.isDirect && (
                  <span className="text-[10px] text-gold-400 ml-2">redirected</span>
                )}
              </span>
              <span className="font-mono text-xs text-accent font-bold tabular-nums">
                {formatAmount(c.amountAbsorbed, currencyCode)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface border border-accent/30 font-mono text-xs">
        <span className="text-fg-muted text-[10px] uppercase tracking-widest">Total</span>
        <span className="text-accent font-extrabold text-sm tabular-nums">
          {formatAmount(total, currencyCode)}
        </span>
      </div>
      {redirected > 0 && (
        <p className="text-[11px] text-fg-secondary">
          💡 Paying {formatAmount(total, currencyCode)} in one transfer avoids{" "}
          {entry.components.length - 1} extra payment{entry.components.length - 1 !== 1 ? "s" : ""}.
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Type-check and commit**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

```bash
git add apps/rakoi-web/src/components/settlements/view-mode-dropdown.tsx apps/rakoi-web/src/components/settlements/consolidation-summary.tsx
git commit -m "feat(web): add view-mode dropdown and consolidation summary"
```

---

### Task 18: simplified-debt-card and Optimized pay flow

**Files:**

- Create: `apps/rakoi-web/src/components/settlements/simplified-debt-card.tsx`
- Modify: `apps/rakoi-web/src/components/settlements/settlements-section.tsx`

- [ ] **Step 1: Add a helper inside `pay-actions.tsx` for the optimized batch flow**

Append to `apps/rakoi-web/src/components/settlements/pay-actions.tsx` (export a new component that orchestrates N settlements):

```tsx
// In apps/rakoi-web/src/components/settlements/pay-actions.tsx, append:

import type { ConsolidationComponent } from "@/lib/balances";

export type OptimizedPayActionsProps = {
  groupId: string;
  components: ConsolidationComponent[];
  totalAmount: number;
  creditorName: string;
  currencyCode: string;
  currentMemberId: string | undefined;
  isCurrentUserDebtor: boolean;
};

export function OptimizedPayActions(props: OptimizedPayActionsProps) {
  const {
    groupId,
    components,
    totalAmount,
    creditorName,
    currencyCode,
    currentMemberId,
    isCurrentUserDebtor,
  } = props;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");

  if (!isCurrentUserDebtor && !components.some((c) => c.pairDebt.creditorId === currentMemberId)) {
    return null;
  }

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["group-balances"] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!method) throw new Error("Select a payment method");
      const results = await Promise.allSettled(
        components.map(async (c) => {
          const settlement = await createSettlement({
            data: {
              groupId,
              debtorId: c.pairDebt.debtorId,
              creditorId: c.pairDebt.creditorId,
              amount: c.amountAbsorbed,
            },
          });
          if (settlement.error) throw new Error(settlement.error.message);
          const payment = await createPayment({
            data: {
              settlementId: settlement.data!.id,
              amount: c.amountAbsorbed,
              method,
              note: note || undefined,
            },
          });
          if (payment.error) throw new Error(payment.error.message);
          return payment.data;
        }),
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - ok;
      return { ok, failed };
    },
    onSuccess: ({ ok, failed }) => {
      track("settlements_pay_optimized");
      invalidateAll();
      if (failed === 0) {
        toast.success(`${ok} payment${ok !== 1 ? "s" : ""} submitted — awaiting confirmation`);
      } else {
        toast.warning(`${ok} of ${ok + failed} payments submitted — please review`);
      }
      setOpen(false);
      setMethod("");
      setNote("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "pay_optimized", groupId });
      toast.error(err.message || "Failed to submit payments");
    },
  });

  return (
    <div className="border-t border-border px-4 py-2.5 flex items-center gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <Button variant="positive" size="sm">
              {isCurrentUserDebtor ? `Pay ${formatAmount(totalAmount, currencyCode)}` : "Mark Paid"}
            </Button>
          }
        />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm consolidated payment</DialogTitle>
            <DialogDescription>
              You are paying {formatAmount(totalAmount, currencyCode)} to {creditorName}. This
              settles {components.length} real debt{components.length !== 1 ? "s" : ""}:
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 text-xs text-fg-secondary">
            {components.map((c) => (
              <li key={c.pairDebt.id} className="flex justify-between">
                <span>
                  {c.pairDebt.debtorName} → {c.pairDebt.creditorName}
                  {!c.isDirect && <span className="text-gold-400 ml-1">(redirected)</span>}
                </span>
                <span className="font-mono tabular-nums">
                  {formatAmount(c.amountAbsorbed, currencyCode)}
                </span>
              </li>
            ))}
          </ul>
          <div>
            <Label>Payment Method</Label>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                <Button
                  key={value}
                  variant={method === value ? "default" : "outline"}
                  size="sm"
                  onClick={() => setMethod(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="opt-note">Note (optional)</Label>
            <Textarea
              id="opt-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Sent via Yape at 3pm"
              rows={2}
            />
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button
              variant="positive"
              onClick={() => payMutation.mutate()}
              disabled={payMutation.isPending || !method}
            >
              {payMutation.isPending ? "..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
```

- [ ] **Step 2: Write `simplified-debt-card.tsx`**

```tsx
// apps/rakoi-web/src/components/settlements/simplified-debt-card.tsx
import { useState } from "react";
import { Card } from "@rakoi/web-ui";
import { CardHeader } from "./card-header";
import { ConsolidationSummary } from "./consolidation-summary";
import { OptimizedPayActions } from "./pay-actions";
import { track } from "@/lib/analytics";
import type { ConsolidationEntry, SimplifiedDebt } from "@/lib/balances";

export type SimplifiedDebtCardProps = {
  debt: SimplifiedDebt;
  entry: ConsolidationEntry;
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
  onComponentClick: (pairId: string) => void;
};

export function SimplifiedDebtCard(props: SimplifiedDebtCardProps) {
  const { debt, entry, currencyCode, groupId, currentMemberId, onComponentClick } = props;
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        debtorId={debt.fromMemberId}
        debtorName={debt.fromName}
        creditorId={debt.toMemberId}
        creditorName={debt.toName}
        amount={debt.amount}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
        status="pending"
        isExpanded={isExpanded}
        onToggle={() => {
          setIsExpanded((v) => !v);
          if (!isExpanded) track("settlements_card_expanded");
        }}
      />
      {isExpanded && (
        <div className="border-t border-border">
          <ConsolidationSummary
            entry={entry}
            currencyCode={currencyCode}
            onComponentClick={(pairId) => {
              track("settlements_consolidation_link_clicked");
              onComponentClick(pairId);
            }}
          />
        </div>
      )}
      <OptimizedPayActions
        groupId={groupId}
        components={entry.components}
        totalAmount={debt.amount}
        creditorName={debt.toName}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
        isCurrentUserDebtor={currentMemberId === debt.fromMemberId}
      />
    </Card>
  );
}
```

- [ ] **Step 3: Wire the toggle into `settlements-section.tsx`**

Replace the previous version of `settlements-section.tsx` with:

```tsx
// apps/rakoi-web/src/components/settlements/settlements-section.tsx
import { useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { getGroupBalances } from "@/server-functions/get-group-balances";
import { useBalancesDerived } from "./use-balances-derived";
import { useViewMode, type ViewMode } from "./use-view-mode";
import { ViewModeDropdown } from "./view-mode-dropdown";
import { PairDebtCard } from "./pair-debt-card";
import { SimplifiedDebtCard } from "./simplified-debt-card";
import { EmptyState } from "./empty-state";
import { PendingBanner } from "./pending-banner";
import { buildChain, simplifiedDebtId } from "@/lib/balances";
import type { PairDebt } from "@/lib/balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";
import { track } from "@/lib/analytics";

export const settlementsBalancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => getGroupBalances({ data: { groupId } }),
  });

export type SettlementsSectionProps = {
  groupId: string;
  currentMemberId: string | undefined;
  currencyCode: string;
};

export function SettlementsSection({
  groupId,
  currentMemberId,
  currencyCode,
}: SettlementsSectionProps) {
  const { data: response } = useQuery(settlementsBalancesQueryOptions(groupId));
  const [viewMode, setViewMode] = useViewMode(groupId);

  const data = response?.data;
  const expenses = data?.expenses ?? [];
  const memberBreakdown = data?.memberBreakdown ?? [];
  const simplifiedDebts = data?.simplifiedDebts ?? [];
  const settlements = data?.settlements ?? [];

  const { pairDebts, consolidationMap } = useBalancesDerived({
    expenses,
    memberBreakdown,
    simplifiedDebts,
    currentMemberId,
  });

  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const paymentsByPair = useMemo(() => {
    const map = new Map<string, typeof settlements[number]["payments"]>();
    for (const s of settlements) {
      const key = `pair-${s.debtorId}-${s.creditorId}`;
      const list = map.get(key) ?? [];
      list.push(...s.payments);
      map.set(key, list);
    }
    return map;
  }, [settlements]);

  const paidByPair = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of settlements) {
      const key = `pair-${s.debtorId}-${s.creditorId}`;
      const paid = s.originalAmount - s.remainingAmount;
      map.set(key, (map.get(key) ?? 0) + paid);
    }
    return map;
  }, [settlements]);

  const pending = useMemo(
    () =>
      settlements.flatMap((s) =>
        s.creditorId === currentMemberId
          ? s.payments
              .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
              .map((p) => ({ ...p, settlement: s }))
          : [],
      ),
    [settlements, currentMemberId],
  );

  if (pairDebts.length === 0) {
    return (
      <section>
        <h2 className="font-display font-bold text-base text-fg mb-3">Who owes who?</h2>
        <EmptyState />
      </section>
    );
  }

  const handleComponentClick = (pairId: string) => {
    setViewMode("detailed");
    requestAnimationFrame(() => {
      const el = cardRefs.current.get(pairId);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.setAttribute("data-highlight", "true");
      setTimeout(() => el.removeAttribute("data-highlight"), 1500);
    });
  };

  const handleViewChange = (next: ViewMode) => {
    setViewMode(next);
    track("settlements_view_mode_changed");
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display font-bold text-base text-fg">Who owes who?</h2>
        <ViewModeDropdown
          mode={viewMode}
          detailedCount={pairDebts.length}
          optimizedCount={simplifiedDebts.length}
          onChange={handleViewChange}
        />
      </div>
      <PendingBanner
        pending={pending}
        groupId={groupId}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
      />
      <div className="space-y-2.5">
        {viewMode === "detailed"
          ? pairDebts.map((pair: PairDebt) => (
              <PairDebtCard
                key={pair.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(pair.id, el);
                  else cardRefs.current.delete(pair.id);
                }}
                pair={pair}
                rows={buildChain(pair, expenses)}
                payments={paymentsByPair.get(pair.id) ?? []}
                paidAmount={paidByPair.get(pair.id) ?? 0}
                currencyCode={currencyCode}
                groupId={groupId}
                currentMemberId={currentMemberId}
              />
            ))
          : simplifiedDebts.map((debt) => {
              const id = simplifiedDebtId(debt.fromMemberId, debt.toMemberId);
              const entry = consolidationMap[id];
              if (!entry) return null;
              return (
                <SimplifiedDebtCard
                  key={id}
                  debt={debt}
                  entry={entry}
                  currencyCode={currencyCode}
                  groupId={groupId}
                  currentMemberId={currentMemberId}
                  onComponentClick={handleComponentClick}
                />
              );
            })}
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Add CSS for highlight ring**

Add to `apps/rakoi-web/src/styles/globals.css` (or the equivalent global stylesheet — find via `find apps/rakoi-web/src -name "*.css"`). Append:

```css
[data-highlight="true"] {
  box-shadow: 0 0 0 2px var(--accent, oklch(0.7 0.15 212)) !important;
  transition: box-shadow 0.3s ease;
}
```

- [ ] **Step 5: Type-check, manual smoke test**

Run: `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json`
Expected: 0 errors.

Manual smoke test (with `localStorage.setItem("rakoi:settlements-v2", "on")` already set):

- Open dropdown, switch to Optimized → cards reduce in count.
- Expand a simplified card → see consolidation list.
- Click a redirected component → view switches to Detailed and the matching card is scrolled and highlighted.
- Pay an Optimized debt with N>1 components → confirm dialog lists components → submit and verify N settlements appear in DB (use Drizzle Studio or check the Detailed view after invalidation).

- [ ] **Step 6: Commit**

```bash
git add apps/rakoi-web/src/components/settlements/simplified-debt-card.tsx apps/rakoi-web/src/components/settlements/pay-actions.tsx apps/rakoi-web/src/components/settlements/settlements-section.tsx apps/rakoi-web/src/styles/globals.css
git commit -m "feat(web): wire optimized view with consolidation pay flow"
```

---

## Phase 5 — QA, flag flip, cleanup

### Task 19: Manual QA checklist before flipping flag

This is a non-code task. Execute the checklist; do not move on until every item is green or has a documented follow-up.

- [ ] **Step 1: Type-check + all tests**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
bun run test
```

Expected: all green.

- [ ] **Step 2: QA scenarios with `rakoi:settlements-v2 = on`**

- [ ] Empty group (no expenses): empty state shown, no console errors.
- [ ] Group with 2 members and 1 expense: 1 detailed card, 1 optimized card (likely identical), chain expands.
- [ ] Group with 4+ members and 6+ expenses (use the canonical scenario manually): detailed = 5 cards, optimized = 3, consolidation links work.
- [ ] Multi-payer expense: chain shows the correct payer name(s); shares add up.
- [ ] Private group as non-admin member: only own debts visible, names anonymized as "Miembro".
- [ ] Pay a Detailed debt: settlement record created, UI updates, payment history visible on next expand.
- [ ] Pay an Optimized debt with 2 components: 2 DB settlements created, view reflects both as pending.
- [ ] Creditor confirms a pending payment: pending banner clears, status updates to settled.
- [ ] Creditor disputes a pending payment: banner clears, dispute reason persisted.
- [ ] Switch view mode: persists across reload (per group).
- [ ] Switch to a different group: previous group's view mode does not leak.
- [ ] Mobile viewport (375px): cards stack, dropdown remains accessible, no horizontal scroll.

- [ ] **Step 3: Flip the flag default**

Modify `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`:

```tsx
// BEFORE
const useNewSettlements =
  typeof window !== "undefined" &&
  window.localStorage.getItem("rakoi:settlements-v2") === "on";

// AFTER
const useNewSettlements =
  typeof window === "undefined" ||
  window.localStorage.getItem("rakoi:settlements-v2") !== "off";
```

- [ ] **Step 4: Re-run type-check and commit**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
git add apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx
git commit -m "chore(web): default new settlements section to on"
```

---

### Task 20: Remove the old code paths and components

**Files:**

- Modify: `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`
- Delete: `apps/rakoi-web/src/components/settlement-card.tsx`
- Delete: `apps/rakoi-web/src/components/accumulated-debts.tsx`
- Delete: `apps/rakoi-web/src/components/pending-payment-card.tsx`

- [ ] **Step 1: Edit the route to remove the legacy code paths**

In `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx`:

1. Remove the imports of `SettlementCard`, `AccumulatedDebtsSection`, `PendingPaymentCard`.
2. Remove the `useNewSettlements` constant and the legacy branch of the conditional. Always render `<SettlementsSection ... />`.
3. Remove the entire enrichment block: the `settlementMap`, `enrichedFromDebts`, `settledFromRecords`, `enrichedDebts`, `allSettlements`, `pendingPayments` declarations and the `pending Confirmations` section.
4. Remove the `<AccumulatedDebtsSection ... />` block at the bottom.
5. Keep the rest of the route untouched (header, stat strip, actions, recent expenses, drawers, FAB).

Resulting JSX for the settlements column:

```tsx
{/* Settlements Column */}
<div>
  <SettlementsSection
    groupId={groupId}
    currentMemberId={currentMemberId}
    currencyCode={group.currencyCode}
  />
</div>
```

- [ ] **Step 2: Delete the old component files**

```bash
git rm apps/rakoi-web/src/components/settlement-card.tsx
git rm apps/rakoi-web/src/components/accumulated-debts.tsx
git rm apps/rakoi-web/src/components/pending-payment-card.tsx
```

- [ ] **Step 3: Search for any remaining references**

Run: `grep -rn "settlement-card\|accumulated-debts\|pending-payment-card\|SettlementCard\|AccumulatedDebtsSection\|PendingPaymentCard\|PendingPaymentWithSettlement" apps/rakoi-web/src --include="*.ts" --include="*.tsx"`
Expected: 0 hits (other than the files we just removed in step 2).

If hits exist (likely in the route file leftover), fix them inline.

- [ ] **Step 4: Type-check and run all tests**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
bun run test
```

Expected: all green.

- [ ] **Step 5: Commit**

```bash
git add apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx
git commit -m "refactor(web): remove legacy settlement components and enrichment block"
```

---

### Task 21: Update feature documentation

**Files:**

- Modify: `apps/documentation/src/content/docs/features/expenses/balance-details.mdx`

- [ ] **Step 1: Read the current file**

Run: `cat apps/documentation/src/content/docs/features/expenses/balance-details.mdx | head -60`

- [ ] **Step 2: Replace section "Section 3: Who Owes Whom + Settlements" with the new model**

Replace the heading "#### Section 3: Who Owes Whom + Settlements" and the prose under it (up to but not including "### \"Mark as Paid\" Flow") with:

```markdown
#### Section 3: Who Owes Who — Detailed and Optimized

The "Who owes who?" section in the group detail page (not in this Balance Details drawer) renders with two interchangeable views, switchable via a dropdown. Default: **Detailed**.

##### Detailed view

Per-pair direct debts. For each ordered pair `(debtor, creditor)` with non-zero net, one card. Computed in the client by:

1. Building a raw matrix `matrix[debtor][creditor] = sum of debtor's share in expenses paid by creditor` (multi-payer expenses split proportionally to each payer's contribution).
2. Netting cara − reverso for each unordered pair, keeping only the positive direction.

Each card expands to show its **chain**: a list of `ChainRow` items where each row is either a **charge** (an expense the debtor consumed that the creditor paid for) or a **credit** (an expense the creditor consumed that the debtor paid for, applied as a discount). The chain footer shows the equation `+S/X − S/Y = S/Z` and the result equals the card's amount exactly.

##### Optimized view

The min-transfers result already returned by `getGroupBalances` (`simplifiedDebts`). Each card expands to a `ConsolidationSummary` listing the per-pair components that compose it. Components marked **direct** correspond to the same `(debtor, creditor)` pair; components marked **redirected** are flows from the same debtor to other creditors that Rakoi consolidated to reduce transfer count. Clicking a component switches the view to Detailed and scrolls the corresponding `PairDebtCard` into focus.

##### Pay flow

- **Detailed:** clicking Pay/Mark Paid creates a single `Settlement` record and a `Payment` against it (existing flow).
- **Optimized:** the user sees a single Pay button for the whole consolidated amount. On confirm, the client creates `N` settlements (one per component) in parallel via `Promise.allSettled`. Each component's per-pair settlement is recorded normally; the consolidation is purely a UX optimization to reduce transfer count.

Pending payments awaiting the current user's confirmation appear as a `PendingBanner` above the cards. Settlements where the current user is the debtor of a payment they submitted show a yellow "Awaiting confirmation" badge and hide the Pay button.

##### Where it lives

| Module | Path |
| --- | --- |
| Pure data layer | `apps/rakoi-web/src/lib/balances/` |
| Components | `apps/rakoi-web/src/components/settlements/` |
| Server function | `apps/rakoi-web/src/server-functions/get-group-balances.ts` (unchanged) |

Feature flag (transitional): `localStorage["rakoi:settlements-v2"]` — on by default, set to `"off"` to fall back. The flag is removed once the rollout is complete.
```

- [ ] **Step 3: Commit**

```bash
git add apps/documentation/src/content/docs/features/expenses/balance-details.mdx
git commit -m "docs: document new settlements section (detailed + optimized)"
```

---

### Task 22: Augment E2E coverage

**Files:**

- Modify: `apps/rakoi-web/e2e/settlements.spec.ts`

- [ ] **Step 1: Append new tests after the existing one**

Add to the bottom of `apps/rakoi-web/e2e/settlements.spec.ts`:

```ts
test("toggles between Detailed and Optimized views and persists", async ({ page }) => {
  const groupName = uniqueName("ToggleView");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();
  await page.getByLabel(/group name|name/i).fill(groupName);
  await page.getByRole("button", { name: /create|save/i }).click();

  await page.getByText(groupName).first().click();
  await page
    .getByRole("button", { name: /add member|invite/i })
    .first()
    .click();
  await page.getByLabel(/name/i).fill("Offline Bob");
  await page.getByRole("button", { name: /add|save/i }).click();

  await page.getByRole("button", { name: /add expense|new expense/i }).click();
  await page.getByLabel(/description/i).fill("Cena");
  await page.getByLabel(/amount/i).fill("20");
  await page.getByRole("button", { name: /save|add/i }).click();

  // Switch to Optimized
  await page.getByRole("combobox", { name: /detailed|optimized/i }).click();
  await page.getByRole("option", { name: /optimized/i }).click();
  await expect(page.getByText(/optimized/i).first()).toBeVisible();

  // Reload and verify persistence
  await page.reload();
  await expect(page.getByText(/optimized/i).first()).toBeVisible();
});

test("expands a Detailed card to show the chain rows", async ({ page }) => {
  const groupName = uniqueName("ChainExpand");

  await page.goto("/groups");
  await page.getByRole("button", { name: /create group|new group/i }).click();
  await page.getByLabel(/group name|name/i).fill(groupName);
  await page.getByRole("button", { name: /create|save/i }).click();

  await page.getByText(groupName).first().click();
  await page
    .getByRole("button", { name: /add member|invite/i })
    .first()
    .click();
  await page.getByLabel(/name/i).fill("Offline Bob");
  await page.getByRole("button", { name: /add|save/i }).click();

  await page.getByRole("button", { name: /add expense|new expense/i }).click();
  await page.getByLabel(/description/i).fill("Pizza Margherita");
  await page.getByLabel(/amount/i).fill("40");
  await page.getByRole("button", { name: /save|add/i }).click();

  // Click the first settlement card to expand it
  const firstCard = page.locator("[data-pair-id]").first();
  await firstCard.click();
  await expect(firstCard.getByText("Pizza Margherita")).toBeVisible();
});
```

- [ ] **Step 2: Run E2E**

Run: `bun run test:e2e -- settlements.spec.ts`
Expected: all tests pass.

If tests fail because of selector drift (e.g., dropdown role differences with `@base-ui/react`), adjust selectors using `page.locator` with the `data-` attributes added in components, then re-run.

- [ ] **Step 3: Commit**

```bash
git add apps/rakoi-web/e2e/settlements.spec.ts
git commit -m "test(web): cover settlements view toggle and chain expand in e2e"
```

---

### Task 23: Final cleanup

- [ ] **Step 1: Remove the feature flag entirely**

Modify `apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx` and delete the `useNewSettlements` constant if it's still present (it should already be gone after Task 20, but double-check). The render path should unconditionally use `<SettlementsSection />`.

Also remove this defensive line if present:

```tsx
const useNewSettlements = ...;
```

- [ ] **Step 2: Decide on `pay-all-settlements` server function**

Run: `grep -rn "payAllSettlements\|pay-all-settlements" apps/rakoi-web/src --include="*.ts" --include="*.tsx"`

If 0 hits in components/routes, delete the server function file:

```bash
git rm apps/rakoi-web/src/server-functions/pay-all-settlements.ts
```

If hits exist, leave the file and note it for a future cleanup spec.

- [ ] **Step 3: Final type-check + tests**

```bash
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
bun run test
```

Expected: all green.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(web): drop settlements feature flag and unused pay-all server fn"
```

---

## Final verification

- [ ] **Step 1: Lint everything**

Run from monorepo root:

```bash
bun run test
bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json
```

- [ ] **Step 2: E2E sanity**

```bash
bun run test:e2e -- settlements.spec.ts
```

- [ ] **Step 3: Browser smoke test**

```bash
bun run dev --filter rakoi-web
```

- Open a real group with several members and expenses.
- Verify both views render, both pay flows work, the chain is auditable.
- Verify mobile viewport.

If everything passes, the refactor is complete.

---

## Self-review notes (executed before handoff)

**Spec coverage:**

- §1 Problem → addressed by entire plan.
- §2 Concept (Detailed/Optimized + canonical fixture) → Tasks 1, 17–18.
- §3 Out of scope → respected throughout.
- §4 Data layer → Tasks 1–5.
- §5 Components (15 enumerated) → Tasks 6–18 cover all 15 + the helpers.
- §6 Layout integration → Task 16 (mount), Task 20 (cleanup).
- §7 View mode persistence → Task 6.
- §8 Pay flow Optimized → Task 18.
- §9 Privacy mode → inherited via `getGroupBalances` filtering; no new code (Task 19 QA item validates).
- §10 States → Tasks 14 (empty/pending) + 13 (status badges) + Task 19 QA scenarios.
- §11 Testing → unit in Tasks 2–7, component in Tasks 6, 7, 13, E2E in Task 22.
- §12 Migration plan → Tasks 16, 19, 20, 23.
- §13 Observability → analytics calls embedded in Tasks 12, 18.
- §14 Risks → mitigations baked into the relevant tasks (memoization, partial-success toast, confirm dialog).
- §15 Open questions → deferred as spec'd.
- §16 Files touched → matches the file map at the top of this plan.

**Placeholder scan:** none. All steps include the actual content.

**Type consistency:** `pairDebtId` / `simplifiedDebtId` helpers used uniformly. `PairDebt`, `ConsolidationEntry`, `ConsolidationComponent`, `ChainRow` types defined in Task 1 and consumed unchanged in Tasks 4, 5, 7, 13, 17, 18. `ViewMode` type defined in Task 6 and reused in Tasks 17, 18.
