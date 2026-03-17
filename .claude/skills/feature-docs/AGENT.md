# Feature Docs — Agent Memory

Last Updated: 2026-03-17 (Security hardening — 12 fixes across auth, data safety, performance)

---

## Project Map

| Doc Path                                       | Topic                                                                                    | Last Updated |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------ |
| `features/social/index.mdx`                    | Social & Sharing parent — offline members, friends, notifications, sharing, collections  | 2026-03-16   |
| `features/social/offline-members.mdx`          | Offline member support — claim flow, regenerate token, invite settings                   | 2026-03-17   |
| `features/social/friends.mdx`                  | Friendship system — request/accept/reject, search, friend picker                         | 2026-03-16   |
| `features/social/notifications.mdx`            | In-app notifications — bell badge, batching, rate limiting, EXPENSE_UPDATED trigger      | 2026-03-17   |
| `features/social/sharing.mdx`                  | Shareable summaries — public /s/:slug, snapshots, WhatsApp, OG meta tags                 | 2026-03-17   |
| `features/social/collections.mdx`              | Collections dashboard — cross-group debts, remind (with rate limit), mark as paid        | 2026-03-17   |
| `architecture/member-id-migration.mdx`         | Why expense/settlement tables reference group_member.id instead of user.id               | 2026-03-16   |
| `features/landing/index.mdx`                   | Public `/` marketing landing page — header, hero, brand story, features grid             | 2026-03-16   |
| `features/landing/brand-story.mdx`             | Quechua etymology of "Rakoi" — RA+KO+I cards, card order, English copy decision          | 2026-03-16   |
| `architecture/frontend/pending-navigation.mdx` | GlobalPendingIndicator + per-route pendingComponent/pendingMs pattern                    | 2026-03-16   |
| `frontend/rakoi-design-system.mdx`             | Rakoi Design System — OKLch tokens, Cyan accent, typography, Avatar, component patterns  | 2026-03-16   |
| `frontend/web-ui-package.mdx`                  | `@rakoi/web-ui` — build, add components, import patterns                                 | 2026-03-15   |
| `frontend/mobile-app.mdx`                      | Mobile app — imports only from `@rakoi/domain`, not web-ui                               | —            |
| `frontend/data-loading.mdx`                    | TanStack Router + Query data loading patterns                                            | —            |
| `architecture/application-layer.mdx`           | Application layer pattern + real Rakoi examples (createGroup, createExpense, repos obj)  | 2026-03-16   |
| `architecture/domain-layer-contracts.mdx`      | Repository interfaces, entity types, invite code in domain package                       | 2026-03-16   |
| `architecture/group-expense-repositories.mdx`  | 9 infra-db repository classes, drizzle queries                                           | 2026-03-16   |
| `features/expenses/edit-expense.mdx`           | Edit expense flow — shared ExpenseForm, pre-filled splits                                | 2026-02-21   |
| `architecture/security-hardening.mdx`          | Security hardening — auth fixes, soft delete, N+1 batch, transaction, invite enforcement | 2026-03-17   |
| `features/expenses/delete-expense.mdx`         | Delete expense — soft delete with deleted_at, creator-or-admin permission                | 2026-03-17   |
| `features/expenses/expense-splitting.mdx`      | Split v2 — even/amounts/extras, MembersDrawer integration, splitting alone CTA           | 2026-03-17   |
| `components/members-drawer.tsx`                | Shared MembersDrawer — extracted from group detail, used in expense pages                | 2026-03-17   |
| `features/expenses/balance-details.mdx`        | Balance details — split type detection, split detail dialog                              | 2026-02-21   |
| `plans/split-v2-plan.mdx`                      | Split v2 implementation plan — spec + JSX prototype + status checklist                   | 2026-03-17   |
| `features/analytics/posthog-integration.mdx`   | PostHog event tracking, error boundaries, `rakoi-web:` prefix                            | 2026-02-21   |
| `features/api-proxy/env-validation.mdx`        | App-specific Zod env schemas with URL validation                                         | 2026-02-27   |
| `features/api-proxy/groups-module.mdx`         | oRPC contract + router for group balances and settlements                                | 2026-02-27   |
| `features/api-proxy/proxy-infrastructure.mdx`  | Service binding proxy handlers, rakoi-web → rakoi-api; VITE_SERVER_URL removed           | 2026-03-16   |
| `features/api-proxy/package-naming.mdx`        | `@monorepo-template/*` → `@rakoi/*` migration                                            | 2026-02-27   |

---

## Recent Decisions

1. **Expense delete changed to soft delete** (2026-03-17) — `deleted_at` timestamp on expense table. All expense queries + balance queries filter `deletedAt IS NULL`. Reverses the earlier hard-delete decision after code review.
2. **markAsRead scoped to userId at DB level** (2026-03-17) — `markAsRead(notificationId, userId)` prevents any user from marking another user's notifications. Authorization enforced in the WHERE clause, not just server function.
3. **Batch queries for expense payers/splits** (2026-03-17) — `getPayersForExpenses(ids)` and `getSplitsForExpenses(ids)` use `IN (...)` clause. Eliminates N+1 in getGroupBalances and getGroup.
4. **MembersDrawer extracted as shared component** (2026-03-17) — Reused on group detail, new expense, and edit expense pages. Parent page owns open/close state via `onAddMember` callback. Drawer invalidates `group-detail` query on add, so member list updates automatically.
5. **Split v2: Model B for extras** (2026-03-17) — Extras are subtracted from the shared pool, not added on top. `person_total = (total - sum_extras) / N + their_extra`. More intuitive for users.
6. **Store split_type in DB, don't derive** (2026-03-17) — Edit form needs to restore the correct mode. Deriving from split amounts can't distinguish "amounts" from "extras" mode.
7. **memberId everywhere for expenses/settlements** (2026-03-16) — expense_payer, expense_split, settlement now reference group_member.id. Auth tables untouched. No data migration on offline member claim.
8. **Admin/member roles only, no "owner"** (2026-03-16) — Group creator gets "admin". Simpler permission model, GROUP_ROLES constant unchanged.
9. **Two link types: /claim/:token vs /join/:code** (2026-03-16) — Personal claim link auto-links offline member. Group join link creates new membership. Prevents identity confusion.
10. **Settlement lifecycle: pending → confirmed** (2026-03-16) — Status field added to track payment confirmation. Balance calculation unchanged — status is UX only.
11. **deactivated_at timestamps for group_invite and share_summary** (2026-03-16) — Project convention: nullable timestamp, not boolean is_active.
12. **group_invite table replaces invite_code column** (2026-03-16) — Separate table with max_uses, use_count, expires_at for richer invite management.
13. **onDelete: "set null" for group_member.userId** (2026-03-16) — Preserves expense history when user deletes account. Was "cascade".
14. **Brand card order is RA → KO → I, not RA → I → KO** (2026-03-16) — Spells RAKOI. The wrong order shipped briefly and spells RAIKO.
15. **`loading-bar` keyframe must live in `index.css`** (2026-03-16) — Tailwind v4 has no `tailwind.config.ts`; custom keyframes must be in global CSS.
16. **Service Bindings work locally via Miniflare — VITE_SERVER_URL eliminated** (2026-03-16) — Both production and local dev use `env.API_SERVICE`.
17. **`repos` object pattern for use cases** (2026-03-16) — Use cases receive `repos: { fooRepo, barRepo }`, not positional params.
18. **Transport vs. business logic split** (2026-03-16) — Auth, DB client, repo instantiation stay in server functions. Only business logic moves to use case.

---

## Domain Vocabulary

| Term             | Meaning                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `memberId`       | `group_member.id` — canonical business identity within a group. Used by expense_payer, expense_split, settlement |
| `offline member` | GroupMember with `userId = null`, `isOffline = true`. Added by name, claims via invite_token                     |
| `claim`          | Process of linking a registered user account to an offline member placeholder                                    |
| `invite_token`   | 8-char code on offline group_member — used in `/claim/:token` URL for personal invite                            |
| `group invite`   | Separate group_invite table row with code — used in `/join/:code` URL for new members                            |
| `splitType`      | `expense.split_type` — stored mode: `"even"`, `"amounts"`, or `"extras"`. Used to restore edit form              |
| `extraAmount`    | `expense_split.extra_amount` — personal extra in centimos for "extras" mode. 0 for other modes                   |
| `Model B`        | Extras model where personal extras are subtracted from the shared pool (not added on top of total)               |
| `gold-400`       | Gold `oklch(0.83 0.18 88)` — **totals and settlement amounts** (second brand color, from Kori = oro)             |
| `gold-muted`     | `oklch(0.83 0.18 88 / 10%)` — gold badge backgrounds                                                             |
| `gold-border`    | `oklch(0.83 0.18 88 / 18%)` — gold badge borders                                                                 |
| `accent`         | Cyan `oklch(0.80 0.13 212)` — brand color for CTAs, inline expense amounts, active states                        |
| `positive`       | Emerald `oklch(0.77 0.15 163)` — "you are owed" / positive balance                                               |
| `negative`       | Red `oklch(0.71 0.17 22)` — "you owe" / negative balance                                                         |
| `surface`        | Card/container background `oklch(0.21 0 0)`                                                                      |
| `surface-raised` | Table headers, badges `oklch(0.24 0 0)`                                                                          |
| `fg`             | Primary text `oklch(0.94 0 0)`                                                                                   |
| `fg-secondary`   | Labels, subtitles `oklch(0.60 0 0)`                                                                              |
| `fg-muted`       | Placeholders, metadata `oklch(0.45 0 0)`                                                                         |
| `font-display`   | Space Grotesk Variable — used for headings and all money amounts (tabular figures, geometric)                    |
| `font-body`      | Inter Variable — used for body text, labels, buttons                                                             |
| `border-subtle`  | Row separator color `oklch(0.23 0 0)` — lighter than `border`                                                    |

---

## Known Gotchas

- ⚠️ All hex must be converted to OKLch before writing CSS — this is a hard project rule.
- ⚠️ **TWO BRAND COLORS** — Cyan and Gold both exist. UI refactors must handle both themes.
- ⚠️ Cyan vs Gold rule: inline expense amounts in lists → `text-accent`. Totals and settlement amounts → `text-gold-400`. Never swap.
- ⚠️ Gold ≠ positive balance. Gold = total accumulated value. Positive balance = `text-positive` (green).
- ⚠️ Button `default` uses a CSS gradient (`from-accent to-accent-light`) — cannot be a single token; it's hardcoded in the CVA class string.
- ⚠️ `@rakoi/web-ui` requires `bun run build` in `packages/web-ui/` to regenerate `dist/` — "Cannot find module" error otherwise.
- ⚠️ **tsdown owns `exports`/`publishConfig`** in `packages/*/package.json` — never manually edit those fields.
- ⚠️ Avatar overlap (`-space-x-1` + `ring-2 ring-background`) is applied at usage site, not inside Avatar.
- ⚠️ `routeTree.gen.ts` is auto-generated by TanStack Router — never edit manually.
- ⚠️ `cloudflare:workers` must use dynamic `await import()` with try/catch in rakoi-web.
- ⚠️ **Better Auth `INVALID_ORIGIN` is CSRF, not browser CORS** — add web app origin to `trustedOrigins`.
- ⚠️ **Service Binding local dev order** — start rakoi-api first with `wrangler dev`, then rakoi-web.
- ⚠️ `new Request(relativeUrl)` throws — always pass an absolute URL to `apiFetch`.
- ⚠️ **Fontsource install location**: must `cd packages/web-ui && bun add <package>` directly.
- ⚠️ Real SVG logo in `apps/rakoi-web/public/`. Do not revert to inline gradient boxes.
- ⚠️ **Brand card order is RA → KO → I** (spells RAKOI).
- ⚠️ `loading-bar` keyframe must be in `index.css` (global CSS).
- ⚠️ `features/expenses/home-page.mdx` documents `/groups` (post-login). `features/landing/` documents `/` (public marketing). Different routes.
- ⚠️ **Server functions cannot import `drizzle-orm` directly** — keep DB queries in `@rakoi/infra-db/repositories`.
- ⚠️ **Global `Notification` type collision** — use `NotificationItem` as local type name in frontend.
- ⚠️ **New routes require dev server restart** for `routeTree.gen.ts` regeneration — no standalone `tsr generate` command.
- ⚠️ **group_member.userId is now nullable** — `onDelete` is `set null`, not `cascade`.
- ⚠️ PostgreSQL unique on `(group_id, user_id)` allows multiple NULLs — correct for offline members.
- ⚠️ **expense.createdById still references user.id** (auth identity) — only payers/splits use memberId.
- ⚠️ **WhatsApp invite must use `inviteToken`, not `member.id`** — was a bug, fixed in Phase 4.
- ⚠️ **Expense delete is soft delete** — `deleted_at` timestamp. ALL expense queries AND balance queries must filter `deletedAt IS NULL`. Forgetting the filter silently includes deleted expenses.
- ⚠️ **neon-http supports `db.transaction()`** — uses Neon's HTTP transaction API for atomic batches. Don't assume HTTP = no transactions.
- ⚠️ **Batch expense queries return flat arrays** — `getPayersForExpenses`/`getSplitsForExpenses` return rows with `expenseId` field. Caller must group into Maps.
- ⚠️ **Settlement creation requires party check** — `createSettlement` verifies caller is `fromMemberId` or `toMemberId`. `markAsPaid` verifies caller is `toMemberId` (creditor).
- ⚠️ **Claim rejects removed members** — both `getClaimPreview` and `claimMember` check `member.leftAt`. Easy to fix one and forget the other.
- ⚠️ **Invite enforcement at query level** — `findActiveByCode` checks `expiresAt` and `maxUses` in the WHERE clause, not in server function logic.
- ⚠️ **Reminder rate limiting checks ALL notifications** (read + unread) via `findRecentByType` — not just unread ones.
- ⚠️ **Balance details table uses `table-fixed`** — all non-flex columns need explicit widths (w-18, w-22.5, w-25). Description column takes remaining space with `truncate`.
- ⚠️ **OG meta tags use TanStack Router `head()` with `loaderData`** — the head function receives route loader data for dynamic values.
- ⚠️ **Edit form must pass `splitType` + `extraAmount` in initialValues** — without these, extras mode data is lost on edit.
- ⚠️ **`splitEvenly` remainder goes to first N members** — member order matters for centavo distribution.
- ⚠️ **MembersDrawer invalidates `group-detail` query** — expense pages using `useGroupDetail` will auto-refresh their member list when a member is added via the drawer.
