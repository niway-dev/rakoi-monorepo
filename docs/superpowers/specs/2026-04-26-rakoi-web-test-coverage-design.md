# rakoi-web Test Coverage & Components Reorganization — Design Spec

**Date:** 2026-04-26
**Status:** Approved by user, ready for implementation plan
**Related plan:** `docs/superpowers/plans/2026-04-26-rakoi-web-test-coverage.md` (to be generated)

---

## 1. Context

The `rakoi-web` test suite currently has **172 tests across 26 files**, with strong coverage in:

- Component leaf logic (lib/balances, lib/format, hooks)
- A few high-value components (expense-form recently expanded to 36 tests; expenses-matrix; settlements)

But there are two concrete deficits:

1. **Server-functions are 17% covered** (4 of 24 have tests). The untested 20 include all the financially-critical paths: create/update/delete expense, payments, settlements, balance computation.
2. **`apps/rakoi-web/src/components/__tests__/` is a flat folder** mixing 6 unrelated components (auth forms, group home tiles, invite flows, share modal, expense form). The pattern from `expenses-matrix/` and `settlements/` (feature-grouped subfolders) is not applied to the rest of `components/`.

This spec defines:

- A **comprehensive test plan** (4 lotes) targeting ~135 new tests across components and server-functions
- A **components folder reorganization** by feature
- The **execution order** that minimizes rework

The expense-form expansion (2 → 36 tests) completed in the same session is the **reference implementation pattern** for everything below.

---

## 2. Goals

| #   | Goal                                                                                               | How we measure                                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Cover all financially-critical server-functions with unit tests                                    | 100% of expense/payment/settlement/balance server-functions have a test file with auth gate, validation, and happy-path cases                 |
| G2  | Bring component test coverage of `components/__tests__/` to feature-parity with `expenses-matrix/` | Every existing component file in scope has a test file with mode/state coverage of its visible behaviors                                      |
| G3  | Group components by feature so future contributors can navigate by domain                          | `components/` shows feature subfolders only — no flat-root component files except the existing `expenses-matrix/` and `settlements/` siblings |
| G4  | Preserve all existing passing tests through the reorganization                                     | `bun run test:web` reports the same or higher passing count after the reorg PR                                                                |
| G5  | Maintain consistent testing conventions across the whole rakoi-web suite                           | Every new test follows the mocking and assertion patterns documented in §6                                                                    |

---

## 3. Non-Goals (YAGNI)

These are explicitly **out of scope** for this work:

- **E2E tests (Playwright)** — separate suite, separate workflow
- **Tests for hooks without external consumers** — covered if a component test exercises the hook indirectly
- **Tests for re-export/barrel files or pure constants**
- **Refactoring component internals** unless required to make the component testable
- **Moving `expenses-matrix/` or `settlements/` content** — they're already well-organized
- **Tests for `mobile/` app or `rakoi-api`** — different surfaces with their own coverage tracks
- **Integration tests against a real DB** — repos are trusted (per CLAUDE.md)
- **Coverage reports / coverage thresholds in CI** — separate concern, evaluate after this batch lands
- **Snapshot tests** — we assert on observable behavior, not DOM shape

---

## 4. Folder Reorganization

### 4.1 Current state

```
apps/rakoi-web/src/components/
├── __tests__/
│   ├── actions-tiles.test.tsx
│   ├── expense-form.test.tsx          (36 tests)
│   ├── invite-card.test.tsx
│   ├── members-drawer.test.tsx
│   ├── share-summary-modal.test.tsx
│   └── sign-in-form.test.tsx
├── actions-tiles.tsx
├── expense-form.tsx
├── expenses-matrix/                   (already organized)
├── header.tsx
├── invite-card.tsx
├── loader.tsx
├── members-drawer.tsx
├── notification-bell.tsx
├── settlements/                       (already organized)
├── share-summary-modal.tsx
├── sign-in-form.tsx
├── sign-up-form.tsx
└── user-menu.tsx
```

### 4.2 Target state

```
apps/rakoi-web/src/components/
├── auth/
│   ├── __tests__/
│   │   ├── sign-in-form.test.tsx
│   │   └── sign-up-form.test.tsx
│   ├── sign-in-form.tsx
│   └── sign-up-form.tsx
│
├── expenses/
│   ├── __tests__/
│   │   └── expense-form.test.tsx
│   └── expense-form.tsx
│
├── expenses-matrix/                   (unchanged)
│
├── group/
│   ├── __tests__/
│   │   ├── actions-tiles.test.tsx
│   │   ├── invite-card.test.tsx
│   │   ├── members-drawer.test.tsx
│   │   └── share-summary-modal.test.tsx
│   ├── actions-tiles.tsx
│   ├── invite-card.tsx
│   ├── members-drawer.tsx
│   └── share-summary-modal.tsx
│
├── layout/
│   ├── __tests__/
│   │   ├── header.test.tsx
│   │   ├── notification-bell.test.tsx
│   │   └── user-menu.test.tsx
│   ├── header.tsx
│   ├── loader.tsx
│   ├── notification-bell.tsx
│   └── user-menu.tsx
│
└── settlements/                       (unchanged)
```

### 4.3 Rationale per group

| Group       | Members                                                         | Why these together                                                                                                                      |
| ----------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `auth/`     | sign-in-form, sign-up-form                                      | Single feature: authentication forms. Both share validation patterns and Better Auth integration                                        |
| `expenses/` | expense-form                                                    | Single component today; folder leaves room for `expense-row`, `expense-detail`, etc.                                                    |
| `group/`    | actions-tiles, invite-card, members-drawer, share-summary-modal | All operate _inside_ a group context. Recent commits (`feat(invite)`, `feat(group-home)`, `feat(members)`) confirm they evolve together |
| `layout/`   | header, loader, notification-bell, user-menu                    | Application chrome — not bound to a feature domain. `loader` is generic and stays here even though it has no test                       |

### 4.4 Migration steps

1. Create the four new folders with empty `__tests__/` subfolders
2. `git mv` each `.tsx` file and its corresponding test (preserves history)
3. Update imports across the codebase using a global search:
   - From: `@/components/<file>` → To: `@/components/<group>/<file>`
   - Expected impact: routes (`apps/rakoi-web/src/routes/**`), other components, possibly hooks
4. Run `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` — no errors
5. Run `bun run test:web` — same or higher passing count
6. Smoke-test with `bun run dev --filter rakoi-web` — render the main routes
7. Commit as a single `refactor(components): group by feature` commit

### 4.5 Tradeoffs accepted

- **Many imports change**: 20–40 files expected. Mitigated by single-PR scope and predictable rename pattern
- **`group/` boundary is fuzzy**: `members-drawer` could arguably live in a future `group/invite/`. Decision: keep `group/` flat until a sub-feature has 3+ files, then extract
- **Reorg PR is large diff**: file moves dominate; reviewable because the changes are mechanical

---

## 5. Test Inventory

This section enumerates every test file the plan will create or expand, with the specific cases each must cover. Numbers in parentheses are `current → target` test counts.

### 5.1 Lote A — Existing components in `components/__tests__/`

#### `sign-in-form.test.tsx` (2 → ~9)

Scope: validation gating, submit happy/error paths, navigation links.

- ✅ (existing) renders email and password fields
- ✅ (existing) renders submit button
- email input rejects empty submit (button disabled or no server-fn call)
- email input rejects malformed email (toast or inline error)
- password input rejects empty submit
- submit success → calls Better Auth `signIn` with `{ email, password }`
- submit error → `toast.error` shown, no navigation
- `isPending` → button disabled, label "Signing in..." (or equivalent)
- form preserves typed email after server error

Mocks: `sonner`, `@tanstack/react-router` (for navigation), Better Auth client (`@/lib/auth-client` or similar).

#### `sign-up-form.test.tsx` (0 → ~10)

Scope: full validation, submit paths, link to sign-in.

- name input rejects empty submit
- email input rejects empty + malformed email
- password input rejects empty + below-minimum length (if applicable)
- submit success → calls Better Auth `signUp` with `{ name, email, password }`
- submit error → `toast.error` shown
- `isPending` → button disabled, label adjusted
- duplicate email error → specific message surfaced (if backend distinguishes)
- form preserves inputs after server error
- link to `/sign-in` exists and routes correctly
- terms-of-service / consent checkbox if present

Mocks: same as sign-in plus any signup-specific server function.

#### `actions-tiles.test.tsx` (4 → ~7)

Scope: tile rendering, navigation targets, conditional disabled states.

- ✅ (existing — verify actual coverage against current 4 tests; preserve their intent)
- click tile → `to` prop on Link matches expected route (`/groups/$groupId/...`) for each tile
- disabled-state styling when prerequisite data missing (e.g., no expenses yet → "Settle up" disabled, if applicable)
- count badges render when data passed (e.g., notification count, member count)
- accessible names per tile match the visible label

Mocks: `@tanstack/react-router` (Link).

#### `invite-card.test.tsx` (4 → ~7)

Scope: copy/share affordances and regenerate flow.

- ✅ (existing) renders the invite code
- ✅ (existing) renders the invite link
- ✅ (existing) Copy button copies to clipboard
- ✅ (existing) Copy success → `toast.success`
- Share button → invokes Web Share API or fallback copy
- Regenerate token → calls server function, shows new code
- Regenerate error → `toast.error`

Mocks: `sonner`, `navigator.clipboard`, `regenerateInviteToken` server function.

#### `share-summary-modal.test.tsx` (4 → ~7)

Scope: open/close, fetch states, copy actions.

- ✅ (existing) renders modal trigger
- ✅ (existing) opens on click
- ✅ (existing) closes on close button / overlay
- ✅ (existing) calls generateShareSummary with groupId
- generateShareSummary error → `toast.error`, empty state visible
- Copy summary text → clipboard + `toast.success`
- Copy share link → clipboard + `toast.success`

Mocks: `sonner`, `@/server-functions/share-summary`, clipboard.

#### `members-drawer.test.tsx` (3 → ~12)

Scope: full drawer behavior including invite sub-cases (claim/add/rejoin), member management.

- ✅ (existing — verify actual coverage against current 3 tests; preserve their intent)
- distinguishes offline vs registered members visually
- "Add member" entry triggers add-offline flow
- add offline → calls `addOfflineMember` server fn with `{ groupId, displayName }`
- click on placeholder member triggers claim flow (renders claim CTA)
- remove-member action triggers confirm prompt
- remove-member confirmed → calls `removeGroupMember` server fn
- remove-member error → `toast.error`, member stays in list
- rejoin sub-case: a member with `left_at` set shows "Rejoin" affordance
- loading state during mutations disables interactive elements

Mocks: `sonner`, all member-related server functions, `@tanstack/react-query` for mutation states.

### 5.2 Lote B — Layout components (`components/layout/`)

#### `header.test.tsx` (0 → ~5)

- renders Rakoi brand/logo
- when authenticated: renders user-menu and notification-bell
- when not authenticated: renders link to sign-in
- brand link routes to `/groups`
- conditional rendering when `auth.session` is null vs populated

Mocks: route context (auth session), `@tanstack/react-router`.

#### `user-menu.test.tsx` (0 → ~5)

- renders avatar with first-letter initial of user name
- click opens dropdown
- dropdown shows user name and email
- "Sign out" → calls Better Auth `signOut` and redirects
- link to settings/profile if present

Mocks: Better Auth client, `@tanstack/react-router`.

#### `notification-bell.test.tsx` (0 → ~6)

- renders bell icon
- unread-count badge shows when `unreadCount > 0`
- no badge when `unreadCount === 0`
- click opens dropdown listing notifications
- empty state "No notifications" when list empty
- click on a notification → marks read + navigates to target

Mocks: notifications server fn, `@tanstack/react-router`.

### 5.3 Lote C — Server-functions financieras (`apps/rakoi-web/src/server-functions/__tests__/`)

These follow the existing pattern from `add-offline-member.test.ts`: mock `@tanstack/react-start`, the relevant repo class from `@rakoi/infra-db/repositories`, `requireAuth`, and `@/env/server`.

#### `create-expense.test.ts` (~10)

- throws when no session
- throws when user is not a member of `groupId`
- Zod: rejects `amount <= 0`
- Zod: rejects empty `description`
- Zod: rejects empty `payers`
- Zod: rejects empty `splits`
- mode `even`: persists expense + payers + splits via `ExpenseRepository`
- mode `amounts`: persists expense with custom split amounts
- mode `extras`: persists expense with `extraAmount` populated per split
- multi-payer: payers array with multiple entries persists correctly
- payers total ≠ amount → throws/returns error
- splits total ≠ amount (>1¢ tolerance) → throws/returns error

#### `update-expense.test.ts` (~8)

- throws when no session
- throws when expense `id` not found
- throws when user is not a member
- updates description, amount, payers, splits atomically
- preserves `createdAt`, updates `updatedAt`
- allows changing splitType across modes
- recomputes splits when amount changes (server side)
- Zod validation matches create

#### `delete-expense.test.ts` (~5)

- throws when no session
- throws when user is not a member
- soft delete: sets `deleted_at`, does not hard-delete row
- idempotent: deleting twice does not throw
- does not affect existing payments referencing the expense

#### `create-payment.test.ts` (~7)

- throws when no session
- throws when payer is not the current user (per business rule, if enforced)
- Zod: rejects `amount <= 0`
- initial status is `pending`
- links to correct debt/pair via `(fromMemberId, toMemberId)`
- transaction wraps payment + balance update (if applicable)
- toast/notification side effect (if applicable in handler)

#### `confirm-payment.test.ts` (~5)

- throws when no session
- throws when current user is not the receiver
- transitions `pending → confirmed`
- throws when payment is already `confirmed` or `disputed`
- sets `confirmedAt`

#### `dispute-payment.test.ts` (~5)

- throws when no session
- throws when current user is not the receiver
- transitions `pending → disputed`
- throws when payment is already `confirmed`
- sets `disputedAt` and stores `reason`

#### `create-settlement.test.ts` (~6)

- throws when no session
- throws when user is not a member
- computes diff between balances correctly
- creates settlement row with computed amount
- marks affected debts as covered
- Zod: rejects `amount <= 0`

#### `get-group-balances.test.ts` (~10) — **CRITICAL**

This is the core read path for financial data. Each test isolates one balance scenario.

- throws when no session
- throws when user is not a member
- empty group → balances all zero
- single expense, even split, two members → expected per-member balance
- multi-payer expense → balances reflect each payer's contribution
- custom splits (amounts) → uses provided amounts
- extras splits → applies `extraAmount` correctly per the model
- existing settlements reduce outstanding debt
- soft-deleted expenses (`deleted_at IS NOT NULL`) are excluded
- left members (`left_at IS NOT NULL`) are excluded from active balances but kept for historical reads (per current behavior)

### 5.4 Lote D — Server-functions de grupo/invite

#### `create-group.test.ts` (~6)

- throws when no session
- generates a unique invite code via `generateInviteCode()`
- adds creator as a member with admin role
- Zod: rejects empty name
- Zod: rejects unsupported currency code
- returns `{ groupId }` (or equivalent shape) on success

#### `claim-member.test.ts` (~7)

- throws when no session
- throws when placeholder `memberId` does not exist
- throws when placeholder is already claimed (`userId IS NOT NULL`)
- associates `userId` with the placeholder row
- preserves the placeholder's expense history (no row reassignment needed)
- preserves splits and payments referring to the member
- sets `claimedAt`

#### `merge-members.test.ts` (~7)

- throws when no session
- throws when target/source belong to different groups
- reassigns expense payers from source → target
- reassigns expense splits from source → target
- reassigns settlements from source → target
- soft-deletes source member
- refuses to merge if source has pending (unconfirmed) payments

#### `manage-invite.test.ts` (~6)

- throws when no session
- throws when user is not a group admin
- approve request → adds requester as a member
- reject request → soft-deletes the join request
- throws when request is not in `pending` state
- audit fields (`reviewedBy`, `reviewedAt`) populated

#### `regenerate-invite-token.test.ts` (~4)

- throws when no session
- throws when user is not an admin
- generates a new invite code (different from previous)
- invalidates the previous code (per current behavior — verify in source)

### 5.5 Test counts summary

| Lote      | Files        | Tests added                   |
| --------- | ------------ | ----------------------------- |
| A         | 6            | ~35 (current 17 → target ~52) |
| B         | 3 (new)      | ~16                           |
| C         | 8 (new)      | ~56                           |
| D         | 5 (new)      | ~30                           |
| **Total** | **22 files** | **~137 new tests**            |

---

## 6. Testing Conventions

These apply uniformly to every new test file. Deviations require justification.

### 6.1 Stack

- **Runner:** Vitest (already configured at root via projects)
- **DOM:** jsdom
- **Library:** `@testing-library/react` + `@testing-library/user-event` for components; pure assertions for server-functions
- **Setup file:** `apps/rakoi-web/src/__tests__/setup.ts` (cleanup + clearAllMocks + jest-dom matchers)

### 6.2 Mocking

Every test file declares mocks at the top, before importing the SUT, in the order that matches the dependency graph.

**Components:**

```ts
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));
// Plus any server functions or hooks the component calls
```

**Server-functions:**

```ts
vi.mock("@tanstack/react-start", () => ({ createServerFn: <pass-through builder> }));
vi.mock("@/env/server", () => ({ env: { /* required keys */ } }));
vi.mock("@rakoi/infra-db/repositories", () => ({
  ExpenseRepository: vi.fn().mockImplementation(() => ({ /* methods */ })),
  GroupMemberRepository: vi.fn().mockImplementation(() => ({ /* methods */ })),
  // etc.
}));
vi.mock("@/lib/server/auth", () => ({ requireAuth: vi.fn() }));
```

The exact mock shapes are defined per file but always mirror the real interface — partial mocks that omit fields the SUT reads are forbidden (per CLAUDE.md anti-pattern).

### 6.3 Selectors

- Prefer `getByRole(...)` and `getByLabelText(...)` over text/class queries
- For ambiguous text (same word appears in multiple sections), scope with `within(card)` where `card = element.closest('[data-slot="card"]')`
- Number inputs query as `role="spinbutton"`
- Never assert on `data-testid` values that have `-mock` suffixes — assert on observable behavior

### 6.4 Assertions

- For server-fn tests: assert on the **arguments** the repo methods receive AND on the **return value** the server fn produces
- For component tests with mutations: assert on `vi.fn()` call args AND on visible state change
- For toast assertions: assert on the literal message text passed to `toast.error`/`toast.success`
- Use `expect.arrayContaining([...])` for splits/payers when order is not guaranteed

### 6.5 Fixtures

- Domain entities: use `@rakoi/domain/testing` builders when present
- Inline minimal fixtures otherwise — keep close to the test
- Avoid shared global fixtures across test files (drift hazard)

### 6.6 What NOT to test

- Internal state shapes (e.g., `useState` values)
- Implementation of mocked dependencies (we trust them by definition)
- CSS classes or Tailwind utility presence
- Snapshot diffs of rendered HTML

---

## 7. Execution Order (Locked)

Phases run sequentially. Each phase is a separate PR/commit.

| #   | Phase                                           | Output                                                         | Verification gate                                                                    |
| --- | ----------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | Lote A — expand 6 existing component test files | ~38 new tests in current `components/__tests__/`               | `bun run test:web` reports 210+ tests passing                                        |
| 2   | Components reorg                                | File moves + import updates only, no logic changes             | `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` clean; `bun run test:web` passes |
| 3   | Lote C — financial server-functions             | 8 new test files, ~56 tests                                    | `bun run test:web` adds passing count                                                |
| 4   | Lote D — group/invite server-functions          | 5 new test files, ~30 tests                                    | `bun run test:web` adds passing count                                                |
| 5   | Lote B — layout components                      | 3 new test files, ~16 tests, in `components/layout/__tests__/` | `bun run test:web` adds passing count                                                |

**Why this order:**

- Phase 1 finishes the work the user is already engaged with (extending what exists)
- Phase 2 reorg happens _after_ Phase 1 because moving and expanding in the same PR creates a noisy diff; doing it once after captures all current files in one move
- Phase 3 is highest business-risk (touches money) — runs as soon as the structure is stable
- Phase 4 follows the same pattern with lower stakes
- Phase 5 (layout) lands last, in the new structure, with no rework

---

## 8. Risks and Mitigations

| Risk                                                                                 | Mitigation                                                                                                                                                 |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reorg breaks imports somewhere not caught by `tsc` (e.g., runtime-only string paths) | Smoke-test `bun run dev` and exercise main routes before merging                                                                                           |
| Mocks drift from real repo signatures                                                | Each test file imports the real type to assert shape compatibility (e.g., `Parameters<ExpenseRepository["create"]>`)                                       |
| Server-fn tests pass against mocked repos but production behavior differs            | Acceptable per project policy (no integration tests against `infra-db`); offset by domain-level tests of `splitEvenly`, `splitWithExtras`, etc. that exist |
| Test file count grows faster than CI tolerates                                       | Vitest projects already partition; rakoi-web suite runs in ~5s for 172 tests, headroom available                                                           |
| Phase 1 finds component bugs that block writing the test                             | Document the bug in a comment; create the failing test (red) and a follow-up commit fix in the same phase                                                  |

---

## 9. Success Criteria

The project is complete when **all** of these hold:

1. `bun run test:web` reports **≥ 309 tests passing** (172 baseline + ~137 new)
2. `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` exits clean
3. `apps/rakoi-web/src/components/` contains only feature-grouped subfolders (`auth/`, `expenses/`, `expenses-matrix/`, `group/`, `layout/`, `settlements/`)
4. Every server-function listed in §5.3 and §5.4 has a test file in `apps/rakoi-web/src/server-functions/__tests__/`
5. Every test file follows the conventions in §6 — same mocking patterns, same assertion style, no `.skip`/`.only`/`.todo`
6. No production component or server function changed except where required to make a test deterministic

---

## 10. Open Questions

None. All decisions logged in §4–§7.
