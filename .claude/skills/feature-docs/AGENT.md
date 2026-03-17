# Feature Docs — Agent Memory

Last Updated: 2026-03-16 (pending navigation indicator + brand story)

---

## Project Map

| Doc Path                                       | Topic                                                                                   | Last Updated |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- | ------------ |
| `features/landing/index.mdx`                   | Public `/` marketing landing page — header, hero, brand story, features grid            | 2026-03-16   |
| `features/landing/brand-story.mdx`             | Quechua etymology of "Rakoi" — RA+KO+I cards, card order, English copy decision         | 2026-03-16   |
| `architecture/frontend/pending-navigation.mdx` | GlobalPendingIndicator + per-route pendingComponent/pendingMs pattern                   | 2026-03-16   |
| `frontend/rakoi-design-system.mdx`             | Rakoi Design System — OKLch tokens, Cyan accent, typography, Avatar, component patterns | 2026-03-16   |
| `frontend/web-ui-package.mdx`                  | `@rakoi/web-ui` — build, add components, import patterns                                | 2026-03-15   |
| `frontend/mobile-app.mdx`                      | Mobile app — imports only from `@rakoi/domain`, not web-ui                              | —            |
| `frontend/data-loading.mdx`                    | TanStack Router + Query data loading patterns                                           | —            |
| `architecture/application-layer.mdx`           | Application layer pattern + real Rakoi examples (createGroup, createExpense, repos obj) | 2026-03-16   |
| `architecture/domain-layer-contracts.mdx`      | Repository interfaces, entity types, invite code in domain package                      | 2026-02-21   |
| `architecture/group-expense-repositories.mdx`  | 5 infra-db repository classes, drizzle queries moved from server functions              | 2026-02-21   |
| `features/expenses/edit-expense.mdx`           | Edit expense flow — shared ExpenseForm, pre-filled splits                               | 2026-02-21   |
| `features/expenses/balance-details.mdx`        | Balance details — split type detection, split detail dialog                             | 2026-02-21   |
| `features/analytics/posthog-integration.mdx`   | PostHog event tracking, error boundaries, `rakoi-web:` prefix                           | 2026-02-21   |
| `features/api-proxy/env-validation.mdx`        | App-specific Zod env schemas with URL validation                                        | 2026-02-27   |
| `features/api-proxy/groups-module.mdx`         | oRPC contract + router for group balances and settlements                               | 2026-02-27   |
| `features/api-proxy/proxy-infrastructure.mdx`  | Service binding proxy handlers, rakoi-web → rakoi-api; VITE_SERVER_URL removed          | 2026-03-16   |
| `features/api-proxy/package-naming.mdx`        | `@monorepo-template/*` → `@rakoi/*` migration                                           | 2026-02-27   |

---

## Recent Decisions

1. **Brand card order is RA → KO → I, not RA → I → KO** (2026-03-16) — Spells RAKOI. The wrong order (RA → I → KO) shipped briefly and spells RAIKO. Always verify the three-card sequence matches the brand name.
2. **`loading-bar` keyframe must live in `index.css`** (2026-03-16) — Tailwind v4 has no `tailwind.config.ts`; custom keyframes for inline `animation:` style must be in global CSS. Cannot be defined in component files.
3. **Service Bindings work locally via Miniflare — VITE_SERVER_URL eliminated** (2026-03-16) — Both production and local dev use `env.API_SERVICE`; start rakoi-api first with `wrangler dev` so Miniflare wires the binding. `http://internal` is the dummy host for proxy URL construction (CF ignores host, routes by binding name).
4. **`repos` object pattern for use cases** (2026-03-16) — Use cases receive a `repos: { fooRepo, barRepo }` object, not individual positional params. Easier to extend and explicit at the call site. See `packages/application/src/expenses/create-expense.ts`.
5. **Transport vs. business logic split** (2026-03-16) — Auth session check, DB client creation, repo instantiation, and input boundary validation stay in server functions. Only business logic (membership checks, domain rules, computation) moves to use case.
6. **Avatar shape circular, not rounded-md** (2026-03-16) — Avatar component uses `rounded-full`. Prior inline initial-spans were `rounded-md` — those are gone. If a rounded-md avatar is needed, pass `className="rounded-md"` at the usage site.
7. **CSS hover tooltip for PaidByAvatar** (2026-03-16) — No Tooltip component in web-ui. Used `group/paid-by-avatar` + absolute-positioned span. Add a Tooltip component if hover pattern is needed in 2+ more places.
8. **AvatarFallback as photo placeholder** (2026-03-16) — Initials via `AvatarFallback` are the placeholder until photo upload lands. Drop-in compatible: add `AvatarImage` src; Fallback renders only when image fails.
9. **⚠️ TWO BRAND COLORS** (2026-03-15) — The design system has Cyan AND Gold. Any UI refactor must handle both. Cyan = navigation/UI/inline amounts. Gold = totals/accumulated value/settlements. Never collapse them into one.
10. **OKLch for all color tokens** (2026-03-15) — Project rule: never write raw hex in CSS. Convert all values to `oklch(L C H)` format before writing to `styles.css`. Alpha variants use `oklch(L C H / alpha%)`.
11. **Cyan accent independent from semantic colors** (2026-03-15) — `#22D3EE` = `oklch(0.80 0.13 212)` chosen because it doesn't collide with green (positive/owed) or red (negative/owes), which are fixed semantic colors in a financial UI.
12. **Compat aliases for shadcn token names** (2026-03-15) — Old token names (`--color-background`, `--color-primary`, etc.) kept as aliases in `@theme inline` to avoid breaking third-party or unconverted code during migration.
13. **Tailwind v4 `@theme inline` — no tailwind.config.js** (2026-03-15) — All tokens defined in CSS; Tailwind auto-generates utilities from `--color-{name}`. No config file needed.
14. **Font amounts always use `font-display`** (2026-03-16) — All money amounts (inline and large) use Space Grotesk Variable (`font-display font-bold` min). Inter Variable is body/UI only. Fonts are self-hosted via `@fontsource-variable/*` npm packages — no Google Fonts.

---

## Domain Vocabulary

| Term             | Meaning                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `gold-400`       | Gold `oklch(0.83 0.18 88)` — **totals and settlement amounts** (second brand color, from Kori = oro) |
| `gold-muted`     | `oklch(0.83 0.18 88 / 10%)` — gold badge backgrounds                                                 |
| `gold-border`    | `oklch(0.83 0.18 88 / 18%)` — gold badge borders                                                     |
| `accent`         | Cyan `oklch(0.80 0.13 212)` — brand color for CTAs, inline expense amounts, active states            |
| `positive`       | Emerald `oklch(0.77 0.15 163)` — "you are owed" / positive balance                                   |
| `negative`       | Red `oklch(0.71 0.17 22)` — "you owe" / negative balance                                             |
| `surface`        | Card/container background `oklch(0.21 0 0)`                                                          |
| `surface-raised` | Table headers, badges `oklch(0.24 0 0)`                                                              |
| `fg`             | Primary text `oklch(0.94 0 0)`                                                                       |
| `fg-secondary`   | Labels, subtitles `oklch(0.60 0 0)`                                                                  |
| `fg-muted`       | Placeholders, metadata `oklch(0.45 0 0)`                                                             |
| `font-display`   | Space Grotesk Variable — used for headings and all money amounts (tabular figures, geometric)        |
| `font-body`      | Inter Variable — used for body text, labels, buttons                                                 |
| `border-subtle`  | Row separator color `oklch(0.23 0 0)` — lighter than `border`                                        |

---

## Known Gotchas

- ⚠️ All hex must be converted to OKLch before writing CSS — this is a hard project rule.
- ⚠️ **TWO BRAND COLORS** — Cyan and Gold both exist. UI refactors must handle both themes.
- ⚠️ Cyan vs Gold rule: inline expense amounts in lists → `text-accent`. Totals and settlement amounts → `text-gold-400`. Never swap.
- ⚠️ Gold ≠ positive balance. Gold = total accumulated value. Positive balance = `text-positive` (green).
- ⚠️ Button `default` uses a CSS gradient (`from-accent to-accent-light`) — cannot be a single token; it's hardcoded in the CVA class string.
- ⚠️ `@rakoi/web-ui` requires `bun run build` in `packages/web-ui/` to regenerate `dist/` — "Cannot find module" error otherwise. This applies after any new export is added to `index.ts` too.
- ⚠️ **tsdown owns `exports`/`publishConfig`** in `packages/*/package.json` — never manually edit those fields, they get overwritten on the next build. Only edit `tsdown.config.ts` entry points.
- ⚠️ Avatar overlap (`-space-x-1` + `ring-2 ring-background`) is applied at usage site, not inside Avatar — keeps the component generic.
- ⚠️ `routeTree.gen.ts` is auto-generated by TanStack Router — never edit manually.
- ⚠️ `cloudflare:workers` must use dynamic `await import()` with try/catch in rakoi-web — top-level import crashes in local dev.
- ⚠️ **Better Auth `INVALID_ORIGIN` is CSRF, not browser CORS** — browser sets `Origin` header, proxy forwards it, Better Auth validates it server-side. Fix: add web app origin to `trustedOrigins` via `CORS_ORIGIN`. Applies even with Service Bindings.
- ⚠️ **Service Binding local dev order** — start rakoi-api first with `wrangler dev`, then rakoi-web. If reversed, `env.API_SERVICE` is undefined and all proxy calls fail silently.
- ⚠️ `new Request(relativeUrl)` throws — always pass an absolute URL to `apiFetch`. Use `getRequestUrl().origin + path` in server functions, or `http://internal` as dummy host.
- ⚠️ **Fontsource install location**: `bun add --filter @rakoi/web-ui <package>` fails with 404 (tries npm registry). Must `cd packages/web-ui && bun add <package>` directly.
- ⚠️ Real SVG logo (`logo.svg`) and favicon (`favicon.svg`) are in `apps/rakoi-web/public/`. The old CSS gradient "R" placeholder is gone. Do not revert to inline gradient boxes.
- ⚠️ **Brand card order is RA → KO → I** (spells RAKOI). RA → I → KO spells RAIKO — wrong. Always verify this when touching the landing page brand section.
- ⚠️ `loading-bar` keyframe must be in `index.css` (global CSS) — not in component files or Tailwind config. Tailwind v4 has no `tailwind.config.ts` in this project.
- ⚠️ `features/expenses/home-page.mdx` documents `/groups` (post-login). `features/landing/` documents `/` (public marketing). They are different routes — do not conflate.
