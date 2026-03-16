# Group Membership Middleware Refactor

## Problem

Every group-scoped server function repeats the same boilerplate:

1. `getAuthSession()` + null check
2. `createDatabaseClient(env.DATABASE_URL)`
3. `new GroupMemberRepository(db)` + `verifyActiveMembership(groupId, userId)`

Additionally, payer/split active-member validation is inconsistent:

- `create-expense.ts` validates payers against active members
- `update-expense.ts` does **NOT** validate payers (only validates splits)
- `create-settlement.ts` does **NOT** validate that `fromUserId`/`toUserId` are active members

## Solution

Use TanStack Start's `createMiddleware` API (imported from `@tanstack/react-start`) to centralize auth + membership checks.

---

## New Files

### `apps/fullstack-fn-only/src/middleware/auth.ts`

```ts
import { createMiddleware } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const authMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const session = await getAuthSession();
    if (!session) {
      throw new Error("Unauthorized");
    }

    const db = createDatabaseClient(env.DATABASE_URL);

    return next({
      context: {
        session,
        db,
        userId: session.user.id,
      },
    });
  },
);
```

**Provides to downstream:** `ctx.context.session`, `ctx.context.db`, `ctx.context.userId`

### `apps/fullstack-fn-only/src/middleware/group-member.ts`

```ts
import { createMiddleware } from "@tanstack/react-start";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { authMiddleware } from "./auth";

export const groupMemberMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context, data }) => {
    const { groupId } = data as unknown as { groupId: string };

    const memberRepo = new GroupMemberRepository(context.db);

    const membership = await memberRepo.verifyActiveMembership(
      groupId,
      context.userId,
    );
    if (!membership) {
      throw new Error("Not a member of this group");
    }

    const activeMembers = await memberRepo.getActiveMembers(groupId);
    const activeMemberIds = new Set(activeMembers.map((m) => m.userId));

    return next({
      context: {
        memberRepo,
        activeMembers,
        activeMemberIds,
      },
    });
  });
```

**Provides to downstream:** everything from `authMiddleware` plus `ctx.context.memberRepo`, `ctx.context.activeMembers`, `ctx.context.activeMemberIds`

### `apps/fullstack-fn-only/src/middleware/index.ts`

```ts
export { authMiddleware } from "./auth";
export { groupMemberMiddleware } from "./group-member";
```

---

## Server Function Changes

### `create-expense.ts`

**Remove:**

- Imports: `createDatabaseClient`, `GroupMemberRepository`, `getAuthSession`, `env`
- Lines 45-73: auth check, db creation, membership verification, activeMembers/activeMemberIds setup

**Add:**

- Import: `groupMemberMiddleware` from `@/middleware`
- `.middleware([groupMemberMiddleware])` chained before `.inputValidator(...)`
- Destructure from `ctx.context`: `const { db, userId, activeMembers, activeMemberIds } = ctx.context;`

**Keep unchanged:** input validation, payer validation, split validation, equal split computation, `expenseRepo.create()` call, `groupRepo.findById()` for currency code.

```ts
// BEFORE
export const createExpense = createServerFn({ method: "POST" })
  .inputValidator((input: CreateExpenseInput) => { ... })
  .handler(async (ctx) => {
    const session = await getAuthSession();                    // REMOVE
    if (!session) { ... }                                      // REMOVE
    const db = createDatabaseClient(env.DATABASE_URL);         // REMOVE
    const userId = session.user.id;                            // REMOVE
    const memberRepo = new GroupMemberRepository(db);          // REMOVE
    const membership = await memberRepo.verifyActiveMembership(groupId, userId);  // REMOVE
    if (!membership) { ... }                                   // REMOVE
    const activeMembers = await memberRepo.getActiveMembers(groupId);             // REMOVE
    const activeMemberIds = new Set(activeMembers.map((m) => m.userId));          // REMOVE
    // ... rest stays
  });

// AFTER
export const createExpense = createServerFn({ method: "POST" })
  .middleware([groupMemberMiddleware])                          // ADD
  .inputValidator((input: CreateExpenseInput) => { ... })
  .handler(async (ctx) => {
    const { db, userId, activeMembers, activeMemberIds } = ctx.context;  // ADD
    const groupRepo = new GroupRepository(db);
    const expenseRepo = new ExpenseRepository(db);
    // ... rest stays (group lookup, payer/split validation, equal split computation)
  });
```

---

### `update-expense.ts`

Same boilerplate removal as `create-expense.ts`, plus **add missing payer validation**.

**Remove:**

- Imports: `createDatabaseClient`, `GroupMemberRepository`, `getAuthSession`, `env`
- Lines 41-66: auth check, db creation, membership verification, activeMembers setup

**Add:**

- `.middleware([groupMemberMiddleware])`
- Destructure `ctx.context`
- **Payer validation** (was missing, only splits were validated):

```ts
// ADD this block (matches create-expense.ts behavior)
const invalidPayers = payers.filter((p) => !activeMemberIds.has(p.userId));
if (invalidPayers.length > 0) {
  return { data: null, error: { message: "Payers include non-active members" } };
}
```

```ts
// AFTER
export const updateExpense = createServerFn({ method: "POST" })
  .middleware([groupMemberMiddleware])
  .inputValidator((input: UpdateExpenseInput) => { ... })
  .handler(async (ctx) => {
    const { db, activeMembers, activeMemberIds } = ctx.context;
    const expenseRepo = new ExpenseRepository(db);
    const { expenseId, groupId, description, amount, payers, splits } = ctx.data;

    const existingExpense = await expenseRepo.findByIdAndGroup(expenseId, groupId);
    if (!existingExpense) { ... }

    if (activeMembers.length === 0) { ... }

    // NEW: validate payers reference active members
    const invalidPayers = payers.filter((p) => !activeMemberIds.has(p.userId));
    if (invalidPayers.length > 0) {
      return { data: null, error: { message: "Payers include non-active members" } };
    }

    // existing: validate splits
    if (splits) { ... }

    // existing: compute equal splits, call expenseRepo.update()
  });
```

---

### `create-settlement.ts`

**Remove:**

- Imports: `createDatabaseClient`, `GroupMemberRepository`, `getAuthSession`, `env`
- Lines 22-38: auth check, db creation, membership verification

**Add:**

- `.middleware([groupMemberMiddleware])`
- **Validation that `fromUserId` and `toUserId` are active members** (was missing):

```ts
// AFTER
export const createSettlement = createServerFn({ method: "POST" })
  .middleware([groupMemberMiddleware])
  .inputValidator((input: CreateSettlementInput) => { ... })
  .handler(async (ctx) => {
    const { db, activeMemberIds } = ctx.context;
    const settlementRepo = new SettlementRepository(db);
    const { groupId, fromUserId, toUserId, amount } = ctx.data;

    // NEW: validate both users are active members
    if (!activeMemberIds.has(fromUserId) || !activeMemberIds.has(toUserId)) {
      return { data: null, error: { message: "Both users must be active members" } };
    }

    const settlement = await settlementRepo.create({ groupId, fromUserId, toUserId, amount });
    return { data: settlement, error: null };
  });
```

---

### `get-group.ts`

**Remove:**

- Imports: `createDatabaseClient`, `GroupMemberRepository`, `getAuthSession`, `env`
- Lines 47-64: auth check, db creation, membership verification

**Add:**

- `.middleware([groupMemberMiddleware])`
- Destructure `ctx.context`

```ts
// AFTER
export const getGroup = createServerFn({ method: "GET" })
  .middleware([groupMemberMiddleware])
  .inputValidator((input: { groupId: string }) => { ... })
  .handler(async (ctx) => {
    const { db, userId } = ctx.context;
    const { groupId } = ctx.data;
    const groupRepo = new GroupRepository(db);
    const expenseRepo = new ExpenseRepository(db);
    const balanceRepo = new BalanceRepository(db);

    const group = await groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { message: "Not found" } };
    }

    // ... rest stays unchanged (stats, members, recent expenses, etc.)
  });
```

Note: `get-group.ts` calls `memberRepo.getActiveMembersWithUserInfo()` (not `getActiveMembers()`), so it still needs its own member query for the richer data. The middleware's `activeMembers` isn't directly used here, but the auth + membership guard is.

---

### `get-group-balances.ts`

Same pattern as `get-group.ts`.

**Remove:**

- Imports: `createDatabaseClient`, `GroupMemberRepository`, `getAuthSession`, `env`
- Lines 53-71: auth check, db creation, membership verification

**Add:**

- `.middleware([groupMemberMiddleware])`
- Destructure `ctx.context`

```ts
// AFTER
export const getGroupBalances = createServerFn({ method: "GET" })
  .middleware([groupMemberMiddleware])
  .inputValidator((input: { groupId: string }) => { ... })
  .handler(async (ctx) => {
    const { db } = ctx.context;
    const { groupId } = ctx.data;
    const groupRepo = new GroupRepository(db);
    const expenseRepo = new ExpenseRepository(db);
    const settlementRepo = new SettlementRepository(db);
    const balanceRepo = new BalanceRepository(db);

    const group = await groupRepo.findById(groupId);
    if (!group) {
      return { data: null, error: { message: "Not found" } };
    }

    // ... rest stays unchanged (expenses, member breakdown, simplified debts, settlements)
  });
```

Same note as `get-group.ts` — calls `getActiveMembersWithUserInfo()` for name data.

---

## NOT Changed

| File                          | Reason                                                   |
| ----------------------------- | -------------------------------------------------------- |
| `list-groups.ts`              | No group context — lists all groups for the user         |
| `create-group.ts`             | User is creating a new group, not yet a member           |
| `join-group.ts`               | User is joining, not yet a member                        |
| `get-group-by-invite-code.ts` | Checks `isAlreadyMember` flag differently, doesn't guard |

## Error Handling Note

Middleware throws `new Error(...)` instead of returning `{ data: null, error }`. This matches TanStack Start's middleware pattern. The handlers continue returning `{ data, error }` for business-logic errors (e.g., "Group not found", "Expense not found").

## Verification

- `bunx tsc --noEmit -p apps/fullstack-fn-only/tsconfig.json`
- Manual test: create/edit expense, create settlement, view group/balances pages
