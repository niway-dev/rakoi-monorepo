# Development Rules

## Development Workflow: MVP First, Then Refactor

When building new features, follow a two-phase approach:

### Phase 1: MVP (Speed)

Build the feature the simplest way possible. All logic can live inline in the frontend:

- Add serverFn with inline logic in `apps/rakoi-web/src/server-functions/`
- Use `@rakoi/infra-db` repositories directly from serverFn handlers
- Focus on making it work end-to-end (UI -> serverFn -> DB)
- No need for use cases, domain interfaces, or mappers at this stage

### Phase 2: Refactor to Architecture Standards

Once the feature works, refactor to follow the layer architecture:

1. **Domain** (`packages/domain/`) -- Extract interfaces, schemas, types, constants
2. **Application** (`packages/application/`) -- Extract use cases that depend only on domain interfaces
3. **Infrastructure** (`packages/infra-db/`, `packages/infra-auth/`) -- Repository implementations, mappers
4. **Consumers** (`apps/*`) -- Thin handlers that wire application use cases with infra implementations

The dependency rule is strict: domain <- application <- infra, and only apps wire them together.

### When to Refactor

- When a second consumer needs the same logic (e.g., both fullstack serverFn and mobile API)
- When business logic exceeds ~15 lines in a serverFn handler
- When the feature is stable and tested

## Testing Policy: TDD First

TDD is the default workflow for new features, bug fixes, and any behavior change. See the `superpowers:test-driven-development` skill for the full discipline; this section is the project-level policy.

### The Iron Law

NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST. Tests written after the implementation pass on the first run and prove nothing — they are not TDD.

### Red-Green-Refactor

Write one minimal failing test → run it and confirm it fails for the EXPECTED reason → write the minimum code to make it pass → refactor while green. Repeat per behavior, not per file.

### Reconciliation with MVP-First

The two-phase workflow above describes architectural maturity, not testing maturity. Even in Phase 1 MVP, tests come first — TDD does not require domain interfaces or use cases, it requires that behavior is verified before code ships. Phase 2 refactors must keep the existing tests green; if a refactor needs new tests, write them first too.

### Bug Fixes

Reproduce the bug as a failing test before touching the fix. The test locks in the regression guard; the fix turns it green.

### Anti-Patterns

- Don't test mock behavior — assert on real outputs and observable side effects, not on `*-mock` test IDs
- Don't add test-only methods to production classes — put helpers in test utilities
- Don't mock without understanding — over-mocking can break the very behavior the test is supposed to cover
- Don't write incomplete mocks — mirror the full shape of the real data, not just the fields the current test reads
- Don't write tests as an afterthought — they are part of the implementation, not a follow-up step

### Rationalizations to Reject

"Too simple to test", "I'll test after", "already manually tested", "deleting the throwaway code is wasteful", "TDD is dogmatic" — all of these are how the Iron Law gets violated. Reject them.

### Exceptions

Skipping tests requires explicit user approval and is limited to: throwaway prototypes, generated code, and pure configuration files. Everything else needs a failing test first.

Violating the letter of the rules is violating the spirit of the rules.

### Conventions

For project-specific test layout, fixtures, mocks, E2E rules, and Vitest config, see the "Testing conventions" section at the bottom of this file.

## Architecture

This project uses DDD + Hexagonal Architecture with layer-first package structure:

```
packages/domain/        Pure. Mobile-safe. Constants, schemas, types, interfaces.
packages/application/   Use cases. Server-only. Depends on domain interfaces.
packages/infra-db/      Infrastructure. Server-only. Drizzle repos, mappers, schemas.
packages/infra-auth/    Infrastructure. Server-only. Better Auth configuration.
packages/infra-cloudflare/ Infrastructure. Cloudflare Service Bindings, proxy utilities.
packages/infra-env/     Infrastructure. Zod env validation schemas per app.
```

Infrastructure packages use the `infra-*` naming convention to make architectural intent explicit.

## rakoi-api (Hono + oRPC)

`apps/rakoi-api/` is a Cloudflare Worker running Hono with oRPC for contract-first APIs.

- Contracts in `src/contract/` define routes with Zod input/output schemas
- Routers in `src/modules/{feature}/{feature}.router.ts` implement contracts
- Auth middleware in `src/middleware/auth.ts` validates sessions via Better Auth
- `src/index.ts` mounts: `/api/auth/*` (Better Auth), `/api/v1/health`, `/api/v1/*` (oRPC OpenAPI)
- Response pattern: `{ data: T | null, error: { message: string } | null }` via `response-helpers.ts`
- `tsdown.config.ts` bundles `@rakoi/*` workspace packages into the worker with `noExternal: [/@rakoi\/.*/]`

## Proxy Pattern (rakoi-web → rakoi-api)

- rakoi-web forwards `/api/auth/*` and `/api/v1/*` to rakoi-api via `@rakoi/infra-cloudflare` proxy handlers
- Production: Cloudflare Service Binding `API_SERVICE` (zero-latency inter-worker)
- Local dev: falls back to `fetch()` against `VITE_SERVER_URL` (rakoi-api dev server)
- `cloudflare:workers` must use dynamic `await import()` with try/catch in rakoi-web — top-level import crashes in local dev
- `getAuthSession()` in rakoi-web server functions still works (validates cookies against DB directly, independent of auth handler)

## API Client Architecture (isomorphic oRPC)

- The oRPC client at `apps/rakoi-web/src/lib/api-client.ts` is **isomorphic** via `createIsomorphicFn` from `@tanstack/react-start`. The same `api`/`orpc` import works in browser code AND SSR contexts (route loaders).
  - `.client()` branch: native `fetch` with `credentials: "include"`. Browser cookie jar attaches the better-auth session automatically.
  - `.server()` branch: forwards the inbound cookie via `getRequestHeaders()` and routes through `apiFetch` (Cloudflare Service Binding via `@rakoi/infra-cloudflare`). The `url` is a function (`() => getRequestUrl().origin + "/api/v1"`) so it evaluates per-request inside the active request context. TanStack Start's Vite plugin tree-shakes this branch out of the browser bundle, so static imports of `@/lib/api-fetch` and `@tanstack/react-start/server` do NOT leak `cloudflare:workers` or `node:stream` into the client.
- `api` is typed as `JsonifiedClient<ContractRouterClient<Contract>>`. Contract `Date` fields appear as `string` at the call site because JSON serialization on the wire delivers ISO strings; `OpenAPILink` does not run output validation by default. Treat date fields as strings; cast with `new Date(s)` only at the leaf where a `Date` is needed (e.g. `formatDate` internals).
- Hooks in `apps/rakoi-web/src/hooks/use-*.ts` should build query/mutation specs through `orpc.x.y.queryOptions(...)` / `orpc.x.y.mutationOptions(...)`. Some existing hooks still hand-roll `queryFn`; new code should use the helper. Override `queryKey` only when matching an SSR loader.
- SSR route loaders call `api.x.y(...)` directly (no server function indirection). The loader and the consumer hook share the same `queryKey` so the cache hydrates on the client.
- Server functions (`apps/rakoi-web/src/server-functions/`) are reserved for **web-only** cookie work (theme toggle, `get-theme.ts`/`set-theme.ts`). They are NOT the SSR data path for API resources.
- Web consumers must import API row types (`ExpenseRow`, `PaymentRow`, `SettlementRow`, `MemberBreakdown`, `SimplifiedDebt`, `BalancesData`, `GroupSummary`, `GroupDetail`, `GroupMember`, `GroupDetailResult`, `Group`, `Expense`, `Settlement`, `Payment`) from `@rakoi/api-contract`, NEVER from `@rakoi/application/*`. The contract types are wrapped in `JsonifiedValue<>` and match what the wire delivers; the application package returns Date instances and is the wrong source for web consumers.
- All date fields in `packages/api-contract/src/*.contract.ts` use `z.coerce.date()` (the standard for transport schemas).
- Mobile uses the same oRPC client over public HTTPS.
- See `apps/documentation/src/content/docs/architecture/api-client.mdx` for the full pattern, the migration history (devalue → JSON), and the JSON-wire-vs-Date rationale.

## Domain Layer Status

Domain repository interfaces (`IGroupRepository`, `IGroupMemberRepository`, `IExpenseRepository`, `ISettlementRepository`, `IBalanceRepository`) and entity types (`Group`, `GroupMember`, `Expense`, `Settlement`, `MemberBalance`) are extracted. Infra-db repos implement these interfaces. See `architecture/domain-layer-contracts.mdx`.

## Domain modeling

Rakoi uses a pragmatic middle-path DDD. The canonical strategy lives in `apps/documentation/src/content/docs/architecture/domain-modeling-strategy.mdx`. Read it before extending domain types, adding value objects, or deciding where invariant enforcement lives.

Headlines:

- **Contract types are the wire source of truth.** Web AND server consume `@rakoi/api-contract`. Domain types coexist for branded IDs and value object factories, not for redefining the wire shape.
- **Branded IDs come from `@rakoi/domain`.** `GroupId`, `UserId`, `MemberId`, `ExpenseId`, `SettlementId`, `PaymentId`, etc. Compile-time only, zero runtime cost.
- **Value Objects are limited.** Initial set: `Money`, `InviteCode`, `Email`. Use `Data.Class` from Effect, not raw class. Skip VOs for primitives whose only invariant is "right kind of string"; use branded types instead.
- **Entities are documented in markdown, not implemented as classes.** Per-entity files live in `packages/domain/docs/entities/`. Domain rules (invariants, state transitions, common queries) are documented there; runtime enforcement happens in application use cases via Effect and `Data.TaggedError`.
- **No Hibernate-style entity classes, no hand-rolled `Result` validation, no VOs for every primitive.** See the strategy doc's "What this strategy explicitly does NOT adopt" section.

## Releases

`main` is not production. Merging to `main` deploys nothing; merging the release pull request that release-please maintains does. Pull requests run the fast checks only; integration and Playwright run on the release. PR titles must be Conventional Commits, because they become the changelog. See `docs/features/ci-and-releases.md`.

## Documentation Structure

Docs live at `apps/documentation/src/content/docs/` with these categories:

- `architecture/` — Code structure patterns (layers, repos, DDD, naming, constants, schemas)
- `authentication/` — Auth proxy pattern, Better Auth, caching strategy
- `backend/` — Server function patterns (response types, error handling, Result type)
- `frontend/` — Data loading (TanStack Router+Query), web-ui components, mobile app
- `features/` — Domain knowledge (what the app does, decisions, gotchas)

Rules in `.claude/rules/` auto-read the relevant docs when modifying matching file paths.

### Skill Configuration

Skills in `.claude/skills/` may have a **Configuration** table with paths (e.g., `DOCS_BASE`). If you detect a mismatch between a skill's configured path and the actual project path, update the skill's Configuration table directly so future sessions use the correct path without re-discovering it.

## Package Import Rules

- `domain` never imports from `application` or `infra-*`
- `application` never imports from `infra-*` (uses domain interfaces)
- `infra-*` never imports from `application`
- Mobile app (`apps/mobile/`) only imports from `@rakoi/domain`

## Common Commands

- `bun run db:generate --name <change>` — Write the SQL migration for a schema change (run from monorepo root). Every schema change needs one; tests fail without it
- `bun run db:migrate` — Apply pending migrations. `db:push` is only for disposable databases, never production. Read `docs/features/database-migrations.md` before removing or renaming anything
- `bun run db:studio` — Open Drizzle Studio to inspect DB
- `bunx tsc --noEmit -p apps/rakoi-web/tsconfig.json` — Type-check the web app
- `bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json` — Type-check the API app
- `bun run dev --filter rakoi-api` — Start rakoi-api dev server (port 3000)
- `bun run dev --filter rakoi-web` — Start rakoi-web dev server
- `bun run test` — Vitest unit + component tests (no DB)
- `bun run test:unit` — Domain + application unit tests
- `bun run test:web` — rakoi-web component/route tests
- `bun run test:e2e` — Playwright E2E (loads `.env.test` via `NODE_ENV=test`)
- `bun run test:seed` / `bun run test:clean` — manage Neon test branch state

## Known TS Errors

- TanStack Router Link `to` types only resolve after all referenced route files exist — create all routes before expecting clean type checks
- `routeTree.gen.ts` is auto-generated by TanStack Router — never edit manually, it regenerates on dev server start
- When adding a `Link` to a new route, create a minimal route stub file so types resolve — there is no standalone `tsr generate` command
- PostHog `capture_exceptions` config object requires ALL three fields (`capture_unhandled_errors`, `capture_unhandled_rejections`, `capture_console_errors`) — omitting any one causes a TS error even though they have runtime defaults

## Code Quality Notes

- `Route.useRouteContext()` must be called before any early returns in route components (React hook rules) — some existing routes may violate this
- ALL hooks (`useEffect`, `useState`, custom hooks) must be called before any early returns — when adding hooks to existing components with early returns, restructure to call hooks first with conditional guards inside

## Conventions

- Soft deletes use `left_at`/`deleted_at` timestamps (nullable), NOT boolean `is_active` fields
- Financial amounts are stored as integers in the smallest currency unit (centimos for PEN: 100 = S/1.00)
- Enum-like values use `as const` objects in `packages/domain/src/constants/` — never DB tables or TS enums. See `constants-pattern.mdx` for the full pattern
- `generateInviteCode()` lives in `packages/domain/src/constants/invite-code.ts` — domain-level concern, not infra
- Branded ID types (`GroupId`, `UserId`, `MemberId`, `ExpenseId`, `SettlementId`, `PaymentId`, etc.) live in `@rakoi/domain`. Use them in function signatures wherever a `string` carries identity — they cost nothing at runtime and prevent passing the wrong UUID
- Value Objects are limited to high-leverage primitives only (`Money`, `InviteCode`, `Email`). Implement with Effect's `Data.Class`, not raw `class` + Zod. Do NOT wrap every primitive — branded `string` covers identity; Zod at the contract boundary covers shape
- Entity-level rules (invariants, state transitions, common queries) are documented in `packages/domain/docs/entities/{entity}.md`, NOT implemented as entity classes. Read the relevant entity doc before adding business logic that touches it
- Application use cases (`packages/application/src/{module}/`) are the enforcement layer for cross-entity business rules. Use Effect with `Data.TaggedError` for typed failures — never hand-rolled `Result<T, E>` or `{ isValid, error }` shapes
- Repositories stay aggregate-shaped (one repo per concern, e.g. `GroupRepository` covers group + members + invites). Do NOT split a repo per entity
- `@rakoi/web-ui` is StyleX components on `@base-ui/react`, shipped as source. Read `packages/web-ui/README.md` before adding or updating one
- Override a component with its `style` prop (a StyleX style), never `className`. Set `paddingBlock`/`paddingInline`, not `padding`
- Global CSS goes in `@layer reset`; a rule outside a layer beats every component style. There is no Tailwind
- A new source folder that holds StyleX styles must be covered by the `include` of `apps/rakoi-web/postcss.config.cjs`, or it renders unstyled with a green build
- Custom triggers use Base UI's `render` prop (`<DialogTrigger render={<Button />}>`). `@rakoi/web-ui` has no `RadioGroup`; use `SegmentedControl` from `components/v2/primitives`
- App brand name is "Rakoi" — use in UI copy, headers, and footer
- Auth redirects after login/signup go to `/inbox` (the main authenticated landing)
- Server functions returning user names for display must also include user IDs, so the frontend can substitute "You" for `currentUserId`
- Export TypeScript types from server functions (e.g., `export type ExpenseRow`) when frontend components need them for props
- When a form is needed for both add and edit pages, extract a shared component in `apps/rakoi-web/src/components/` that owns all form state and calls `onSubmit(data)` — the parent page owns the mutation
- For edit forms, load existing data from available server functions (e.g., `getGroupBalances`) rather than creating new single-entity endpoints until needed
- Query options (e.g., `balancesQueryOptions`) are currently defined locally in route files — when a second consumer needs them, extract to a shared hook in `apps/rakoi-web/src/hooks/`
- Hooks build query/mutation specs through `orpc.x.y.queryOptions/mutationOptions` from `@/lib/api-client`, not hand-rolled `queryFn: () => api.x.y(...)`. Override `queryKey` only when matching an SSR loader's prefetch key
- SSR route loaders call `api.x.y(...)` directly from `@/lib/api-client` (the oRPC client is isomorphic) and share the `queryKey` with the consumer hook — see `architecture/api-client.mdx` "SSR loader pattern" section
- Web consumers import API row types from `@rakoi/api-contract` (e.g. `import type { ExpenseRow, GroupMember } from "@rakoi/api-contract"`), NOT from `@rakoi/application/*`. Contract types are `JsonifiedValue<>`-wrapped to match the wire (Date fields as `string`)
- Server functions in `apps/rakoi-web/src/server-functions/` must NOT import `drizzle-orm` or `@rakoi/infra-db/schemas` directly — use repository classes from `@rakoi/infra-db/repositories` instead
- Repository classes (`GroupRepository`, `GroupMemberRepository`, `ExpenseRepository`, `SettlementRepository`, `BalanceRepository`) live in `packages/infra-db/src/repositories/` and accept `DatabaseClient` in their constructor
- Server functions instantiate repos inline: `const repo = new GroupRepository(db)` — no DI container
- Business logic (split computation, debt simplification, validation) stays in server functions; repos only handle DB queries
- Prefer deriving display-only values client-side from existing server data (e.g., split type from `splits` array) rather than adding new server fields or endpoints
- `apps/documentation/src/content/docs/backend/middleware-refactor.mdx` contains a detailed plan for extracting auth + group membership boilerplate from server functions into TanStack Start middleware — read before refactoring server function auth patterns
- Analytics events use `track()`, `identify()`, `reset()`, `captureException()` from `@/lib/analytics` — never import `posthog-js` directly in components
- All custom analytics events are auto-prefixed with `rakoi-web:` by the wrapper — pass event names without prefix (e.g., `track("group_created")`)
- `captureException()` attaches `app: "rakoi-web"` property — PostHog `$exception` is a reserved event name that cannot be prefixed
- Every mutation `onError` callback must call both `captureException(error, { source: "..." })` and show a `toast.error()` — tracking and UX feedback are separate concerns
- `PostHogErrorBoundary` and `capture_exceptions` config in `__root.tsx` handle unhandled errors automatically — manual `captureException` is for caught errors in callbacks
- Env schemas are app-specific: `rakoiWebClientEnvSchema`, `rakoiWebServerEnvSchema`, `rakoiApiServerEnvSchema` in `@rakoi/infra-env`
- Client-side env vars (`VITE_PUBLIC_*`) validated via `@rakoi/infra-env` and accessed through `@/env/client` — never use `import.meta.env` directly
- Server-side env vars validated via `@rakoi/infra-env` and accessed through `@/env/server` (rakoi-web) or `src/env.ts` (rakoi-api)
- URL env vars (`BETTER_AUTH_URL`, `VITE_SERVER_URL`, `VITE_PUBLIC_POSTHOG_HOST`) use Zod `.url()` — must include protocol

## Testing conventions

- Co-locate tests under `**/__tests__/*.test.ts(x)`
- Use `@rakoi/domain/testing` builders for fixtures; never hand-roll entities in tests
- Mock repositories with helpers in `packages/application/src/__tests__/mocks/repos.ts`
- E2E must generate unique data per test (`uniqueEmail`, `uniqueName`) — the Neon branch is not wiped between tests
- No integration tests of `@rakoi/infra-db` repositories — trust Drizzle + Neon. The exceptions are `src/migration-history` and `recurring-cycle.repository.test.ts` (a cycle charges people unattended, so its all-or-nothing write is tested), both on an in-memory Postgres (PGlite)
- rakoi-web vitest config dedupes `react`, `react-dom` and `@base-ui/react`: `@rakoi/web-ui` ships source, and two copies break hooks
