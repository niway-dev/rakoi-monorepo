# Testing Foundation — Design Spec

**Date:** 2026-04-19
**Status:** Draft — pending implementation plan
**Scope:** Rakoi monorepo (`rakoi-web`, `application`, `domain`)

## Goal

Establish a testing foundation that covers the consolidated product flows (**Groups**, **Expenses**, **Balances**) with unit, component, and end-to-end tests. The foundation must be usable and extendable before any further feature or refactor work lands.

## Non-goals

- Integration tests against `@rakoi/infra-db` are **out of scope**. We trust Neon + Drizzle.
- `apps/mobile` is not covered in this iteration.
- `apps/rakoi-api` is not tested in isolation; its flows are exercised through the Playwright E2E suite.
- CI workflow is documented but not implemented as part of this spec unless explicitly requested later.

## Test Layers

### 1. Unit — pure logic

| Layer       | Location                                          | Runner        | Purpose                                             |
| ----------- | ------------------------------------------------- | ------------- | --------------------------------------------------- |
| Domain      | `packages/domain/src/**/__tests__/*.test.ts`      | Vitest (node) | Validate schemas, constants, `generateInviteCode()` |
| Application | `packages/application/src/**/__tests__/*.test.ts` | Vitest (node) | Use cases with mocked repositories                  |

Coverage targets:

- **Domain**
  - `generateInviteCode()` — length, alphabet, statistical uniqueness across N invocations
  - Zod schemas for Group / Expense / Settlement — valid and invalid inputs
  - Split-type and category constants are exported and typed correctly
- **Application — Groups**
  - `createGroup`
  - `joinGroupByInviteCode` (valid code, expired/invalid code, already member)
  - `listUserGroups`
  - `leaveGroup`
- **Application — Expenses**
  - `createExpense` with `equal` split
  - `createExpense` with `exact` split (sum must equal total)
  - `createExpense` with `percentage` split (sum must equal 100%)
  - Validation errors when splits do not match totals
- **Application — Balances**
  - `computeGroupBalances` — member owes/owed amounts across multiple expenses and settlements
  - Debt simplification algorithm — minimum number of transfers

### 2. Component / route — rakoi-web unit

| Target                | Location                                                | Runner                           | Purpose                                       |
| --------------------- | ------------------------------------------------------- | -------------------------------- | --------------------------------------------- |
| Components with logic | `apps/rakoi-web/src/components/**/__tests__/*.test.tsx` | Vitest + jsdom + Testing Library | Render + user interaction                     |
| Routes                | `apps/rakoi-web/src/routes/**/__tests__/*.test.tsx`     | Vitest + jsdom                   | Route components with mocked server functions |

Coverage targets:

- Expense form — renders all three split types, validates sums, calls `onSubmit` with correct payload
- Group form — validates inputs, submits shape
- `details-drawer` — open/close states, conditional content
- Routes: `/groups`, `/groups/$id`, `/groups/$id/expenses/new` — render happy path and loading/error states with server functions mocked via `vi.mock`

### 3. E2E — Playwright

| Target       | Location                          | Runner     | Purpose                                  |
| ------------ | --------------------------------- | ---------- | ---------------------------------------- |
| Golden paths | `apps/rakoi-web/e2e/**/*.spec.ts` | Playwright | Full stack against real Neon test branch |

Golden paths:

1. Signup → redirect to `/groups`
2. Create group → appears in list
3. Join group via invite code → membership visible
4. Add expense with `equal` split → balance reflects debt
5. Add expense with `exact` split → balance updates
6. Record settlement → balance settles
7. Login → logout → redirect correct

## Tooling

- **Vitest** — unit + component runner. Workspace config at repo root routes to per-package configs.
- **@testing-library/react**, **@testing-library/jest-dom**, **@testing-library/user-event** — component testing.
- **@faker-js/faker** — fixture generation for domain objects.
- **Playwright** (`@playwright/test`) — E2E runner and browser automation.

Jest is intentionally not used: it conflicts with Vite + TanStack Start + Bun. Vitest offers a near-identical API.

## Repository Layout

```
rakoi-monorepo/
├── vitest.workspace.ts                     # workspace config, enumerates projects
├── packages/
│   ├── domain/
│   │   ├── vitest.config.ts
│   │   └── src/
│   │       ├── testing/                    # factory builders: makeGroup, makeExpense, ...
│   │       └── **/__tests__/*.test.ts
│   └── application/
│       ├── vitest.config.ts
│       └── src/
│           └── **/__tests__/*.test.ts      # use case tests with mocked repos
└── apps/
    └── rakoi-web/
        ├── vitest.config.ts                # jsdom environment, Testing Library setup
        ├── playwright.config.ts
        ├── e2e/
        │   ├── auth.spec.ts
        │   ├── groups.spec.ts
        │   ├── expenses.spec.ts
        │   └── balances.spec.ts
        └── src/
            └── **/__tests__/*.test.tsx
```

## Database Strategy

Single Neon branch dedicated to testing, exposed via `TEST_DATABASE_URL`.

Rules:

- **Used only by E2E** (Playwright). Unit and component tests never touch a database.
- **Not wiped between tests.** Each E2E test generates unique data (email, group name) using `crypto.randomUUID()` or `Date.now()` suffixes. Tests must be written to be non-colliding by design.
- **`test:seed`** — one-shot script that inserts a known "seed" user (`e2e-seed@rakoi.dev`) and a seed group. Used by tests that need a pre-existing logged-in state. Re-running is idempotent (uses upsert by email).
- **`test:clean`** — manual truncation of test tables. Never called automatically. For occasional cleanup when the branch grows large.

Playwright session reuse:

- A `global-setup.ts` performs a single signup → stores cookie/session in `apps/rakoi-web/e2e/.auth/user.json` via `storageState`.
- Tests that need an authenticated user start from this storage state. Tests that must verify signup itself opt out.

## Fixtures and Builders

- `packages/domain/src/testing/` exports factory functions: `makeGroup(overrides?)`, `makeExpense(overrides?)`, `makeMember(overrides?)`. Typed against domain entities.
- `packages/application/src/**/__tests__/mocks/` — per-use-case mock repository objects built with `vi.fn()`. One helper per repository interface keeps tests readable.
- rakoi-web component tests use `vi.mock("@/server-functions/...")` and return typed mock responses. Shared mock responses live alongside the test file, not in a global fixtures dir (YAGNI).

## Scripts (root `package.json`)

| Script               | Purpose                                          |
| -------------------- | ------------------------------------------------ |
| `bun run test`       | Vitest unit + component tests (parallel, no DB)  |
| `bun run test:watch` | Vitest in watch mode                             |
| `bun run test:unit`  | Alias for `test` focused on domain + application |
| `bun run test:web`   | Vitest component/route tests for rakoi-web only  |
| `bun run test:e2e`   | Playwright; requires `TEST_DATABASE_URL` set     |
| `bun run test:seed`  | Seed the Neon test branch with known fixtures    |
| `bun run test:clean` | Truncate all app tables in the Neon test branch  |

## Playwright Configuration

- `fullyParallel: false`, `workers: 1` — serialized to avoid collisions on the single shared branch.
- `webServer`: launches both `rakoi-api` and `rakoi-web` with `TEST_DATABASE_URL` injected.
- `use.storageState` references `.auth/user.json` produced in `global-setup.ts`.
- `retries: 1` in CI, `0` locally.
- Screenshots and traces captured on failure.

## Environment Variables

- `TEST_DATABASE_URL` — Neon connection string for the testing branch. Required for `test:e2e`, `test:seed`, `test:clean`.
- All other env vars (`BETTER_AUTH_SECRET`, `VITE_PUBLIC_*`) supplied via `.env.test` checked into `apps/rakoi-web/` with safe defaults. Secrets excluded.

## Documentation Deliverables

- `apps/documentation/src/content/docs/testing/overview.mdx`
- `apps/documentation/src/content/docs/testing/unit-tests.mdx`
- `apps/documentation/src/content/docs/testing/e2e-tests.mdx`
- `apps/documentation/src/content/docs/testing/fixtures.mdx`
- Update `CLAUDE.md` with testing commands and conventions section.

## Risks and Mitigations

| Risk                                                 | Mitigation                                                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| E2E tests collide on shared Neon branch              | Unique data per test; `workers: 1`; periodic `test:clean`                                                   |
| Neon latency slows E2E suite                         | Accept for now; only golden paths run E2E                                                                   |
| Drizzle schema drift vs test branch                  | Seed script runs `drizzle-kit push` against `TEST_DATABASE_URL` as a prerequisite step (documented, manual) |
| Server function mocking diverges from real responses | Use type-level contracts — server function return types imported and used in mocks                          |
| TanStack Router route tests require router context   | Use `createMemoryRouter` or TanStack testing helpers; documented in `fixtures.mdx`                          |

## Open Questions (to address during implementation)

- Exact shape of `storageState` produced by `global-setup.ts` for TanStack Start + Better Auth cookies — verify cookie name and domain during first test run.
- Whether `apps/rakoi-api` needs its own test invocation for oRPC contract validation, or if E2E coverage suffices. Default: E2E suffices.

## Out of Scope (explicit)

- `infra-db` integration tests
- Mobile app tests
- Performance / load tests
- Visual regression tests
- CI workflow file implementation
