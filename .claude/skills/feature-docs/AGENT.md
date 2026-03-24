# Feature Docs — Agent Memory

Last Updated: 2026-03-24 (listGroups N+1 batch optimization, success logs disabled)

---

## Project Map

| Doc Path                                             | Topic                                                                                                        | Last Updated |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------ |
| `features/recurring-groups/index.mdx`                | Recurring Groups parent — billing periods, auto-expenses, pay-all shortcuts                                  | 2026-03-18   |
| `features/recurring-groups/billing-periods.mdx`      | Billing period generation, auto-expenses, settlements per cycle, pay-all/pay-latest                          | 2026-03-18   |
| `features/privacy/index.mdx`                         | Group Privacy parent — open/private modes                                                                    | 2026-03-18   |
| `features/privacy/privacy-modes.mdx`                 | Query-layer filtering, name anonymization, share blocking, admin toggle                                      | 2026-03-18   |
| `architecture/data-migration-guide.mdx`              | 5-step safe migration: add columns → migrate data → verify → remove → push                                   | 2026-03-18   |
| `plans/migration-deprecated-columns.mdx`             | First migration: settlement columns + group recurring → completed                                            | 2026-03-18   |
| `features/payments/index.mdx`                        | Payments parent — settlement lifecycle, payment confirmations, disputes                                      | 2026-03-17   |
| `features/payments/payment-confirmations.mdx`        | Two-table model, debtor-submit/creditor-confirm, partial payments, disputes                                  | 2026-03-17   |
| `features/social/index.mdx`                          | Social & Sharing parent — offline members, friends, notifications, sharing, collections, join requests       | 2026-03-18   |
| `features/social/offline-members.mdx`                | Offline member support — claim flow, regenerate token, invite settings                                       | 2026-03-17   |
| `features/social/friends.mdx`                        | Friendship system — request/accept/reject, search, friend picker                                             | 2026-03-16   |
| `features/social/notifications.mdx`                  | In-app notifications — bell dropdown, batching, rate limiting, mark-as-read                                  | 2026-03-18   |
| `features/social/sharing.mdx`                        | Shareable summaries — public /s/:slug, snapshots, WhatsApp, OG meta, auth-aware CTAs                         | 2026-03-18   |
| `features/social/join-requests.mdx`                  | Full join request lifecycle — request, admin approve/reject, cancel, notifications, offline linking          | 2026-03-18   |
| `features/social/collections.mdx`                    | Collections dashboard — cross-group debts, remind, mark-as-paid (settlement+payment)                         | 2026-03-17   |
| `architecture/member-id-migration.mdx`               | Why expense/settlement tables reference group_member.id instead of user.id                                   | 2026-03-16   |
| `features/landing/index.mdx`                         | Public `/` marketing landing page — header, hero, brand story, features grid                                 | 2026-03-16   |
| `features/landing/brand-story.mdx`                   | Quechua etymology of "Rakoi" — RA+KO+I cards, card order, English copy decision                              | 2026-03-16   |
| `architecture/frontend/pending-navigation.mdx`       | GlobalPendingIndicator + per-route pendingComponent/pendingMs pattern                                        | 2026-03-16   |
| `frontend/rakoi-design-system.mdx`                   | Rakoi Design System — OKLch tokens, Cyan accent, typography, Avatar, component patterns                      | 2026-03-16   |
| `frontend/web-ui-package.mdx`                        | `@rakoi/web-ui` — build, add components, import patterns                                                     | 2026-03-15   |
| `frontend/mobile-app.mdx`                            | Mobile app — imports only from `@rakoi/domain`, not web-ui                                                   | —            |
| `frontend/data-loading.mdx`                          | TanStack Router + Query data loading patterns                                                                | —            |
| `architecture/application-layer.mdx`                 | Application layer pattern — 4 use cases: createGroup, createExpense, listGroups, getGroupDetail              | 2026-03-20   |
| `architecture/domain-layer-contracts.mdx`            | Repository interfaces (10), entity types (10+Payment), invite code in domain                                 | 2026-03-17   |
| `architecture/group-expense-repositories.mdx`        | 9 infra-db repository classes, drizzle queries                                                               | 2026-03-16   |
| `features/expenses/edit-expense.mdx`                 | Edit expense flow — shared ExpenseForm, pre-filled splits                                                    | 2026-02-21   |
| `features/expenses/expense-form-v2.mdx`              | Expense form v2 — hero amount, thousand separators, fixed bottom bar, improved messages                      | 2026-03-19   |
| `architecture/frontend/shared-format-utility.mdx`    | Shared `formatAmount` with thousand separators — replaced 10+ local duplicates                               | 2026-03-19   |
| `architecture/security-hardening.mdx`                | Security hardening — auth fixes, soft delete, N+1 batch, transaction, invite enforcement                     | 2026-03-17   |
| `features/expenses/delete-expense.mdx`               | Delete expense — soft delete with deleted_at, creator-or-admin permission                                    | 2026-03-17   |
| `features/expenses/expense-splitting.mdx`            | Split v2 — even/amounts/extras, MembersDrawer integration, splitting alone CTA                               | 2026-03-17   |
| `components/members-drawer.tsx`                      | Shared MembersDrawer — extracted from group detail, used in expense pages                                    | 2026-03-17   |
| `features/payments/group-detail-consolidation.mdx`   | Consolidated /balances into group detail — natural language settlements, FAB, WhatsApp, label improvements   | 2026-03-19   |
| `architecture/frontend/settlement-components.mdx`    | Settlement components: shared Drawer wrapper, settled column, mobile subtitle layout, content-only skeletons | 2026-03-19   |
| `architecture/frontend/groups-page-redesign.mdx`     | Groups page redesign: favorites, filter chips, rich cards, avatars, category icons                           | 2026-03-24   |
| `architecture/frontend/custom-drawer.mdx`            | Custom Drawer: direction-aware wrappers, handle bar negative offset, body scroll lock, replaces vaul         | 2026-03-19   |
| `features/expenses/balance-details.mdx`              | Balance details — split type detection, split detail dialog (🗑️ page deleted, content in drawer)             | 2026-03-18   |
| `plans/split-v2-plan.mdx`                            | Split v2 implementation plan — spec + JSX prototype + status checklist                                       | 2026-03-17   |
| `features/observability/index.mdx`                   | Observability parent — error handling, logging, monitoring strategy                                          | 2026-03-24   |
| `features/observability/error-handling-overhaul.mdx` | withErrorHandling wrapper, AppError, requireAuth, structured JSON logging, 52 files sanitized                | 2026-03-24   |
| `architecture/observability.mdx`                     | Observability architecture — 3 layers, error flow, sanitization rules, Phases 2-6 roadmap                    | 2026-03-24   |
| `features/analytics/posthog-integration.mdx`         | PostHog event tracking, error boundaries, `rakoi-web:` prefix                                                | 2026-02-21   |
| `features/api-proxy/env-validation.mdx`              | App-specific Zod env schemas with URL validation                                                             | 2026-02-27   |
| `features/api-proxy/groups-module.mdx`               | oRPC contract + router: 6 endpoints, 4 delegate to application use cases                                     | 2026-03-20   |
| `features/api-proxy/proxy-infrastructure.mdx`        | Service binding proxy handlers, rakoi-web → rakoi-api; VITE_SERVER_URL removed                               | 2026-03-16   |
| `features/api-proxy/package-naming.mdx`              | `@monorepo-template/*` → `@rakoi/*` migration                                                                | 2026-02-27   |
| `backend/list-groups-optimization.mdx`               | listGroups N+1 → batch query refactor, 6 constant queries, Option B doc pointer                              | 2026-03-24   |

---

## Recent Decisions

1. **Batch queries (Option A) over single SQL query (Option B)** (2026-03-24) — Simpler, incremental, uses existing repo pattern with `IN` + `GROUP BY`. Option B (lateral joins, 1 query) documented in `docs/list-groups-single-query.md` for when sub-200ms is needed.
2. **Success logs disabled in withErrorHandling** (2026-03-24) — Commented out success `console.log` to reduce log volume in prod. Error logging remains active. Comment in code explains how to re-enable.
3. **withErrorHandling wrapper over inline try/catch** (2026-03-24) — Centralized error envelope, structured logging, and timing in a single HOF. Eliminates ~5 lines of boilerplate per handler across 28 server functions (~51 handlers). Handlers throw `AppError` subclasses, return raw data.
4. **AppError with 7 typed error codes** (2026-03-24) — UNAUTHORIZED, FORBIDDEN, NOT_FOUND, RATE_LIMITED, VALIDATION, CONFLICT, INTERNAL. `Errors.forbidden(msg)` uses the same message for internal log and user display (business-level messages are safe). `Errors.internal()` always shows generic message.
5. **Structured JSON logging for Cloudflare Workers Logs** (2026-03-24) — `logError()` utility wraps `console.error(JSON.stringify({...}))`. Cloudflare auto-indexes JSON fields (`fn`, `error`, `code`, `duration_ms`, `groupId`, etc.) for filtering in the Query Builder.
6. **Timestamps over booleans for group states** (2026-03-24) — `pinnedAt`, `importantAt`, `archivedAt` are nullable timestamps instead of boolean flags. Null = not in state. Preserves when the action happened.
7. **Opaque backgrounds for stacked avatars** (2026-03-24) — `bg-accent-muted` is semi-transparent; overlapping avatars in `AvatarGroup` bleed through. Use opaque `bg-teal-950` instead.
8. **Standard button variants, not custom overrides** (2026-03-24) — Use `variant="secondary" size="lg"` instead of custom `py-3.5 rounded-2xl`. Custom overrides drift from the design system.
9. **Privacy filtering in application layer** (2026-03-20) — `getGroupDetail` use case handles private mode anonymization and expense filtering. Both web serverFn and API get the same behavior without duplicating the logic.
10. **Notifications stay in server functions only** (2026-03-20) — API endpoints do NOT send notifications. Notification batching is a web-specific side effect. Mobile will need its own strategy later.
11. **Use cases return Result with discriminated union errors** (2026-03-20) — `GetGroupDetailError` = `NOT_MEMBER | GROUP_NOT_FOUND`. API maps these to `ORPCError` types. Server functions map to `{ message }`. Exhaustive matching means no catch-all branch needed.
12. **Amount+edit merged into clickable accent badge** (2026-03-19) — Amount and edit pencil are a single `inline-flex` pill with accent tokens (`bg-accent-muted border-accent-border`). Entire badge is a `Link` to edit page. Uses inline styling, not Badge component (Badge's `h-5 text-xs` too small). `stopPropagation` on the TableCell.
13. **Split column replaces inline badge** (2026-03-19) — Split badge moved from Expense cell subtitle to its own column. Mobile shows badge only, desktop shows badge + "· N members" text. Removes redundancy.
14. **Member Breakdown mobile: 3 separate rows** (2026-03-19) — "Spent [amount]", "Fair share [amount]", "Settled [±amount]" each on own line. Settled row conditionally hidden when no settlement activity.
15. **Drawers refactored to shared Drawer component** (2026-03-19) — DetailsDrawer and MembersDrawer no longer own overlay/positioning. Parent page wraps with `Drawer`/`DrawerContent` from `@rakoi/web-ui`. Skeletons are content-only. Scroll lock, escape key, overlay all centralized.
16. **Drawer direction-aware wrapper styles** (2026-03-19) — Added `wrapperStyles` map to Drawer component. Bottom drawers need `flex-col justify-end`, right drawers need `flex justify-end`. Single `flex` class doesn't position bottom drawers correctly.
17. **Member Breakdown terminology redesign** (2026-03-19) — 5 columns (Paid/Owed/Settled/Balance) → 4 columns (Spent for group/Fair share/Status). Status shows "Owes/Owed/Settled" in natural language with color. Sorted by actionability. Mobile shows Spent/Share as subtitle.
18. **Settled debts visible + card redesign** (2026-03-19) — Fully-paid debts supplemented from settlement DB records (simplifiedDebts drops them). Card shows past-tense message ("X paid You"), original amount in green, "Completely paid" label, no action buttons.
19. **Unified settlement sections + three-way message** (2026-03-19) — Removed separate "Other Settlements" section. All debts under "Who owes who?" sorted user-first. Settlement card message handles three cases: debtor/creditor/third-party. Third-party cards use neutral accent avatar styling, gold amount color.
20. **Settlement natural language messaging** (2026-03-19) — "X needs to pay You" / "You need to pay X" replaces arrow notation. Single avatar for the other party. Red border on debtor cards. WhatsApp reminder button for creditors. Section renamed "Who owes who?".
21. **Shared `formatAmount` with thousand separators** (2026-03-19) — `src/lib/format.ts` replaces 10+ identical local functions. Uses regex-based comma insertion. All money displays now show `S/1,000.25` format.
22. **Expense form text input for amounts** (2026-03-19) — Changed from `type="number"` to `type="text"` with `inputMode="decimal"`. Avoids browser step validation popups. Thousand-separator formatting via `formatAmountDisplay`/`parseAmountInput` helpers.
23. **FAB button for add expense** (2026-03-19) — Fixed bottom-right button with solid `bg-accent` color. Always visible when scrolling. Links to add expense page.
24. **Fixed bottom Save bar on mobile** (2026-03-19) — Expense form Save button + split summary legend fixed to viewport bottom on mobile (`md:static` on desktop). Spacer div prevents content hiding.
25. **Replaced vaul Drawer with custom implementation** (2026-03-18) — vaul's modal focus trap intercepted pointer events and prevented nested Dialog components inside drawers from closing. Custom Drawer uses pure React + Tailwind with enter/exit slide animations, body scroll lock, Escape key support, and no external dependencies. Bundle dropped ~134KB.
26. **Sectioned MembersDrawer layout** (2026-03-18) — Reorganized from flat list with `<hr>` separators into 4 labeled sections: Members, Add People, Share, Group Settings. Added Recurring Payments link under Group Settings navigating to `/groups/$groupId/recurring`.
27. **Skeleton fallbacks for lazy drawers** (2026-03-18) — Replaced `<Suspense fallback={null}>` with skeleton components (`DetailsDrawerSkeleton`, `MembersDrawerSkeleton`) that render the drawer shell with slide animation + Skeleton blocks, so the drawer appears to open immediately while the chunk loads.
28. **Balance formula fixed at repo level** (2026-03-18) — `totalPaid - totalOwed + totalSent - totalReceived`. The old formula had flipped signs (`-totalSent + totalReceived`), causing inflated balances. Removed redundant manual `confirmedPaymentAdjustments` in `get-group-balances.ts` that was compensating for the wrong repo formula.
29. **Preload balances in route loader** (2026-03-18) — `Promise.all([groupDetail, balances])` in the route loader. Settlements render server-side with no skeleton flash, matching the Recent Expenses pattern. `useQuery` still allows cache invalidation.
30. **Removed Settlement History section** (2026-03-18) — Enriched settlement cards in "Your Settlements" already show all payment data (history, progress, status, actions). Settlement History was a display-only duplicate.
31. **Consolidated /balances into group detail page** (2026-03-18) — Deleted the entire balances route. "Details" opens a drawer (All Expenses + Member Breakdown). Settlements, actions, pending confirmations, and accumulated debts all live on the group home page.
32. **Settlement records as source of truth for enriched amounts** (2026-03-18) — The client-side enrichment uses settlement `originalAmount`/`remainingAmount` from DB rather than computing from simplified debts + confirmed payments. The server-side balance adjustment has edge cases; settlement records are atomically updated on payment confirmation.
33. **Cancel join request = hard delete** (2026-03-18) — Deletes the pending record rather than setting a "cancelled" status. No audit value in MVP; keeps the partial unique index clean for re-requests.
34. **Approve flow: inline expansion, not dialog** (2026-03-18) — Approve options (role picker + offline member linking) expand inline within the PendingRequestCard in the MembersDrawer. Avoids stacking a dialog on top of the drawer overlay.
35. **Offline member linking reuses `claimMember`** (2026-03-18) — When an admin approves a join request and links to an offline member, the existing `GroupMemberRepository.claimMember()` method handles all state transitions (userId, isOffline, claimedAt, inviteToken).
36. **Pending count badge via separate query** (2026-03-18) — Group detail page queries `getPendingJoinRequests` independently (admin-only, `enabled: isAdmin`). Shares query key `["pending-join-requests", groupId]` with MembersDrawer for automatic invalidation.
37. **Partial unique index for join requests** (2026-03-18) — `uniqueIndex ON (groupId, userId) WHERE status = 'pending'` ensures one active request per user per group while allowing re-requests after rejection.
38. **Auth links preserve redirect via `?redirect=`** (2026-03-18) — Shared page auth CTAs pass current pathname as `search={{ redirect: currentPath }}`. Auth routes already support this pattern — no new infrastructure needed.
39. **Separate `getJoinRequestStatus` server function** (2026-03-18) — Checks membership first, then pending requests. Returns `"member"`, `"pending"`, or `"none"`. Avoids coupling share summary data with user-specific state.
40. **DropdownMenu for bell, not Popover** (2026-03-18) — `@base-ui/react` has no Popover component. Use DropdownMenu for all popup/dropdown patterns. Bell fetches last 5 unread via dedicated `getRecentUnread` endpoint with server-side `isRead = false` filtering.
41. **Privacy is query-layer filtering, not data-layer** (2026-03-18) — All data lives in same tables. Server functions check `group.privacyMode` and filter responses. Non-admin members in private groups see only their own data, other names shown as "Miembro".
42. **Multiple recurring configs per group** (2026-03-18) — Moved from `recurring_*` fields on group to separate `recurring_config` table. Each config has its own name, amount, frequency, payer, and member list. Supports per-config disable without losing history.
43. **Add new columns, never rename** (2026-03-18) — Old columns (`from_member_id`, `to_member_id`, `amount`, `method`, `note`) kept alongside new ones (`debtor_id`, `creditor_id`, `original_amount`, `remaining_amount`). Flagged `@deprecated` in schema. Data migration populates new columns, old ones removed later.
44. **Two-table design: settlement + payment** (2026-03-17) — Settlements are recalculated debts; payments are immutable money-transfer events. Enables partial payments, disputes, and audit trails. Balance repo joins both tables filtering `payment.status = 'confirmed'`.
45. **No circular Drizzle imports** (2026-03-17) — Removed `many(paymentTable)` from `settlementRelations` to avoid circular dependency between `settlement.ts` and `payment.ts`. Payments queried via `PaymentRepository.findBySettlementId` instead.
46. **Expense delete changed to soft delete** (2026-03-17) — `deleted_at` timestamp on expense table. All expense queries + balance queries filter `deletedAt IS NULL`. Reverses the earlier hard-delete decision after code review.
47. **markAsRead scoped to userId at DB level** (2026-03-17) — `markAsRead(notificationId, userId)` prevents any user from marking another user's notifications.

---

## Domain Vocabulary

| Term                | Meaning                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --------- | ------------ | ---------- | -------- | --------- |
| `settlement`        | A calculated debt between two group members. Has `debtorId`, `creditorId`, `originalAmount`, `remainingAmount`                               |
| `payment`           | An actual money transfer record against a settlement. Has `amount`, `method`, `status`, `submittedBy`                                        |
| `debtorId`          | `settlement.debtor_id` — the group member who owes money (was `from_member_id`)                                                              |
| `creditorId`        | `settlement.creditor_id` — the group member who is owed (was `to_member_id`)                                                                 |
| `remaining_amount`  | How much of the settlement's original debt is still unpaid after confirmed payments                                                          |
| `payment_submitted` | Payment status: debtor says they paid, awaiting creditor confirmation                                                                        |
| `memberId`          | `group_member.id` — canonical business identity within a group. Used by expense_payer, expense_split, settlement                             |
| `offline member`    | GroupMember with `userId = null`, `isOffline = true`. Added by name, claims via invite_token                                                 |
| `claim`             | Process of linking a registered user account to an offline member placeholder                                                                |
| `invite_token`      | 8-char code on offline group_member — used in `/claim/:token` URL for personal invite                                                        |
| `group invite`      | Separate group_invite table row with code — used in `/join/:code` URL for new members                                                        |
| `join request`      | A request from a non-member to join a group. Status: `pending`, `approved`, `rejected`. Lives in `join_request` table                        |
| `splitType`         | `expense.split_type` — stored mode: `"even"`, `"amounts"`, or `"extras"`. Used to restore edit form                                          |
| `extraAmount`       | `expense_split.extra_amount` — personal extra in centimos for "extras" mode. 0 for other modes                                               |
| `Model B`           | Extras model where personal extras are subtracted from the shared pool (not added on top of total)                                           |
| `gold-400`          | Gold `oklch(0.83 0.18 88)` — **totals and settlement amounts** (second brand color, from Kori = oro)                                         |
| `accent`            | Cyan `oklch(0.80 0.13 212)` — brand color for CTAs, inline expense amounts, active states                                                    |
| `positive`          | Emerald `oklch(0.77 0.15 163)` — "you are owed" / positive balance                                                                           |
| `negative`          | Red `oklch(0.71 0.17 22)` — "you owe" / negative balance                                                                                     |
| `font-display`      | Space Grotesk Variable — used for headings and all money amounts (tabular figures, geometric)                                                |
| `font-body`         | Inter Variable — used for body text, labels, buttons                                                                                         |
| `recurring group`   | Group with `type = 'recurring'` — has one or more `recurring_config` entries                                                                 |
| `recurring config`  | One recurring payment setup within a group. Has name, amount, frequency, payer, member list. Lives in `recurring_config` table               |
| `billing period`    | One cycle of a recurring group. Links to auto-generated expense. Status: `active` or `closed`                                                |
| `recurringPayerId`  | The group member who pays the provider and collects from others in a recurring group                                                         |
| `forward-compat`    | Nullable fields added now for future phases (e.g., `billing_period_id`, `category_id`) to avoid future migrations                            |
| `enrichedDebt`      | Client-side merge of a `simplifiedDebt` (computed remaining amount) with matching `settlement` records (payment history, DB amounts)         |
| `DetailsDrawer`     | Bottom sheet drawer showing All Expenses table + Member Breakdown with Settled column. Opened by the "Details" button. Lazy-loaded           |
| `simplifiedDebt`    | Computed debt between two members derived from expense balances. Has `fromMemberId`, `toMemberId`, `amount` (remaining)                      |
| `totalSent`         | Sum of confirmed payments where the member is the debtor (money they sent to settle debts). Part of `MemberBalance`                          |
| `totalReceived`     | Sum of confirmed payments where the member is the creditor (money they collected from debtors). Part of `MemberBalance`                      |
| `netSettled`        | `totalSent - totalReceived` — displayed in the Member Breakdown "Settled" column. Positive = sent, negative = received                       |
| `SectionLabel`      | Uppercase section header in MembersDrawer (e.g., MEMBERS, ADD PEOPLE, SHARE, GROUP SETTINGS) — `text-[11px] font-semibold uppercase`         |
| `DrawerSkeleton`    | Suspense fallback component matching a drawer's shell (overlay + panel + slide animation) filled with `<Skeleton>` blocks                    |
| `ANIMATION_MS`      | 200ms constant in the custom Drawer component — must match CSS exit animation duration for clean unmount                                     |
| `formatAmount`      | Shared utility in `src/lib/format.ts` — converts centimos + currency code to display string with symbol and thousand separators              |
| `pinnedAt`          | Nullable timestamp on Group entity — if set, group appears in Favorites horizontal scroll section. Replaces boolean `isPinned`               |
| `importantAt`       | Nullable timestamp on Group entity — if set, group appears in Important filter chip. Replaces boolean `isImportant`                          |
| `archivedAt`        | Nullable timestamp on Group entity — if set, group appears in Archived filter chip with reduced opacity. Null = active                       |
| `MemberPreview`     | Application-layer type: `{ memberId, displayName, initials }`. Top 3 members per group, served in `GroupSummary` for avatar display          |
| `FilterChip`        | UI component: pill-shaped toggle (All/Important/Archived) for filtering the groups list. Active chip uses solid accent, inactive uses border |
| `FAB`               | Floating Action Button — fixed bottom-right circular button for quick add expense. Uses solid `bg-accent` color                              |
| `withErrorHandling` | HOF wrapper for server function handlers. Adds try/catch, timing, context extraction, structured logging, and `{ data, error }` envelope     |
| `AppError`          | Typed error class with `code` (ErrorCode), `userMessage` (safe for display), and `context` (logging metadata). Thrown inside handler bodies  |
| `Errors`            | Factory object: `Errors.forbidden(msg)`, `Errors.notFound(resource)`, etc. Creates `AppError` instances with correct codes                   |
| `requireAuth`       | Helper that calls `getAuthSession()` and throws `Errors.unauthorized()` if null. Replaces inline session+null check pattern                  |
| `logError`          | Structured logging utility: `logError(fn, error, context?)` → `console.error(JSON.stringify({...}))` for Cloudflare Workers Logs indexing    |
| `ErrorCode`         | Union type: `UNAUTHORIZED                                                                                                                    | FORBIDDEN | NOT_FOUND | RATE_LIMITED | VALIDATION | CONFLICT | INTERNAL` |

---

## Known Gotchas

- ⚠️ **Settlement schema has BOTH old and new columns** — `from_member_id`/`to_member_id`/`amount`/`method`/`note` (deprecated, nullable) coexist with `debtor_id`/`creditor_id`/`original_amount`/`remaining_amount`. Data migration must run before deploy. New columns are `.notNull()`.
- ⚠️ **`getActiveMembers` does NOT return `role`** — use `verifyActiveMembership` for admin permission checks. `getActiveMembersWithUserInfo` returns role but also joins user table.
- ⚠️ **`ExpenseRepository.create` takes payers+splits inline** — single call creates expense + payer rows + split rows. No separate `createPayer`/`createSplit` methods.
- ⚠️ **`recurringCustomSplits` is JSON stored as text** — parse with try/catch, fall back to equal split on parse failure.
- ⚠️ **Privacy filtering in EVERY data server function** — `get-group.ts`, `get-group-balances.ts`, `share-summary.ts` all check `group.privacyMode`. Any new server function returning group data MUST include the same check.
- ⚠️ **Balance repo joins settlement→payment** — `totalSent`/`totalReceived` now require `INNER JOIN payment ON settlement_id` with `payment.status = 'confirmed'` AND `settlement.deleted_at IS NULL`. Old code summed settlements directly.
- ⚠️ **Drizzle circular dep avoidance** — `settlementRelations` does NOT have `many(paymentTable)`. Query payments via `PaymentRepository.findBySettlementId()` instead.
- ⚠️ **markAsPaid creates two records** — settlement (settled, remaining=0) + payment (confirmed). Both needed for balance calculation.
- ⚠️ **`settlement-method.ts` deleted** — replaced by `payment-method.ts`. Import `PAYMENT_METHODS` / `PaymentMethod` instead.
- ⚠️ All hex must be converted to OKLch before writing CSS — this is a hard project rule.
- ⚠️ **Batch repo methods return `Record<string, T>` not `Map`** — missing keys mean zero/empty for that group. Always use `?? 0` or `?? []` when reading.
- ⚠️ **N+1 risk in use case loops** — any `for (const x of items) { await repo.method(x.id) }` pattern should use a batch method instead. The `listGroups` N+1 caused prod Neon HTTP timeouts.
- ⚠️ **TWO BRAND COLORS** — Cyan and Gold both exist. UI refactors must handle both themes.
- ⚠️ Cyan vs Gold rule: inline expense amounts in lists → `text-accent`. Totals and settlement amounts → `text-gold-400`. Never swap.
- ⚠️ `@rakoi/web-ui` requires `bun run build` in `packages/web-ui/` to regenerate `dist/`.
- ⚠️ **tsdown owns `exports`/`publishConfig`** in `packages/*/package.json`.
- ⚠️ `routeTree.gen.ts` is auto-generated by TanStack Router — never edit manually.
- ⚠️ `cloudflare:workers` must use dynamic `await import()` with try/catch in rakoi-web.
- ⚠️ **Server functions cannot import `drizzle-orm` directly** — keep DB queries in `@rakoi/infra-db/repositories`.
- ⚠️ **Expense delete is soft delete** — ALL expense queries AND balance queries must filter `deletedAt IS NULL`.
- ⚠️ **Batch expense queries return flat arrays** — caller must group into Maps by `expenseId`.
- ⚠️ **Settlement creation requires party check** — `createSettlement` verifies caller is `debtorId` or `creditorId`. `markAsPaid` verifies caller is `creditorId` (creditor).
- ⚠️ **Concurrent payment validation** — `confirmPayment` re-checks `payment.amount <= settlement.remainingAmount` before confirming. Without this, two simultaneous payments could overshoot.
- ⚠️ **db:push + data migration needed** — Schema includes column renames, new columns, new table. Existing settlements need conversion.
- ⚠️ **`@base-ui/react` has no Popover** — use `DropdownMenu` for all popup/dropdown patterns. Bell dropdown uses div wrappers (not `DropdownMenuItem`) for custom layout with mark-as-read button.
- ⚠️ **`join_request` table requires db:push** — New table with partial unique index. Full lifecycle implemented: request, approve (with role + offline linking), reject, cancel.
- ⚠️ **`@base-ui/react` Select `onValueChange` passes `string | null`** — not `string`. Wrap setState calls: `(v) => setter(v ?? "")`. Tripped the TS check on first try.
- ⚠️ **`getShareSummary` exposes `group_id`** — Needed for join requests from shared pages. The group UUID is visible in the public API response.
- ⚠️ **`/balances` route deleted** — All balance/settlement UI now lives on the group detail page. `routeTree.gen.ts` auto-regenerates. Deep links to `/balances` will 404.
- ⚠️ **Settlement enrichment uses `Math.min`** — `remainingAmount = Math.min(debt.amount, totalSettlementRemaining)` prevents inflated amounts when simplified debts and settlement records disagree.
- ⚠️ **Four components independently invalidate queries** — `settlement-card.tsx`, `pending-payment-card.tsx`, `accumulated-debts.tsx`, and the group detail page each define their own `invalidateAll()` with the same three keys. If query key structure changes, all must be updated.
- ⚠️ **Balance formula signs** — `totalPaid - totalOwed + totalSent - totalReceived`. `totalSent` reduces debt (positive), `totalReceived` reduces credit (negative). Flipping signs causes inflated balances visible in the "Your Balance" stat card.
- ⚠️ **Route loader dual query** — Group detail page loads both `groupDetailQueryOptions` and `balancesQueryOptions` via `Promise.all`. Both must succeed before the page renders. A failure in either blocks the entire page.
- ⚠️ **Lazy drawer imports need `.then()` wrapper** — `React.lazy(() => import(...).then(m => ({ default: m.NamedExport })))` because both drawers use named exports, not default exports.
- ⚠️ **vaul Drawer removed from web-ui** — Replaced with custom Drawer in `packages/web-ui/src/components/drawer.tsx`. vaul's modal focus trap broke nested Dialog modals inside drawers. Do not re-add vaul.
- ⚠️ **Drawer exit animation timing** — `ANIMATION_MS` (200ms) in the Drawer component must match the CSS `drawer-*-out` keyframe durations in `styles.css`. Mismatch causes visual glitches (early unmount or delayed disappearance).
- ⚠️ **Skeleton fallbacks must match drawer shell** — `DetailsDrawerSkeleton` and `MembersDrawerSkeleton` render the same fixed overlay + panel + animation structure as the real drawers. If drawer direction or dimensions change, update skeletons too.
- ⚠️ **neon-http driver does NOT support `db.transaction()`** — use `db.batch()` instead. Batch sends all queries in one HTTP request, Neon wraps them in a PostgreSQL transaction server-side. The `ExpenseRepository.update()` uses this pattern.
- ⚠️ **`type="number"` step validation** — if `step` doesn't divide evenly from `min`, the browser shows "Please enter a valid value" popup. Use `type="text"` with `inputMode="decimal"` for formatted amount inputs.
- ⚠️ **`stopPropagation` on interactive table cells** — when table rows are clickable, any interactive elements inside (buttons, links, badges with dialogs) must have `onClick stopPropagation` on their `<TableCell>` to prevent the row handler from firing.
- ⚠️ **Amount badge uses inline accent styling, not Badge component** — Badge's fixed `h-5 text-xs` is too small for amount text. The pill manually uses `bg-accent-muted border-accent-border rounded-md` with custom padding/text size.
- ⚠️ **`formatAmount` is shared** — all money display must use `import { formatAmount } from "@/lib/format"`. Do NOT create local `formatAmount` functions.
- ⚠️ **MembersDrawer is content-only** — after the drawer refactor, it renders a fragment. MUST be wrapped in `<Drawer direction="right"><DrawerContent>` by the parent page. Rendering without wrapper shows content inline (broke expense pages).
- ⚠️ **Exhaustive discriminated unions → `never` on catch-all** — `GetGroupDetailError` covers all codes. After matching both, TS narrows to `never`. Do NOT add a catch-all `throw` — it won't compile. Just `throw new ORPCError(...)` inside the `if (result.error)` block.
- ⚠️ **`inviteToken` was missing from domain interface** — `IGroupMemberRepository.getActiveMembersWithUserInfo` return type lacked `inviteToken`. The infra implementation returned it, but the interface didn't declare it. Fixed in this session.
- ⚠️ **`bg-accent-muted` is semi-transparent** — NEVER use it for overlapping elements like `AvatarGroup`. Stacked avatars bleed through. Use opaque `bg-teal-950` instead.
- ⚠️ **Don't override Button sizing with custom className** — Use `size="lg"` (or sm/xs) instead of `py-3.5 rounded-2xl`. Custom overrides drift from the design system and look inconsistent.
- ⚠️ **Group state timestamps require `db:push`** — `pinnedAt`, `importantAt`, `archivedAt`, `category` are new columns on `group` table. Must run migration before deploy.
- ⚠️ **Settlement card message needs THREE cases** — debtor/creditor/third-party. A two-case ternary (`isDebtor ? ... : "pays You"`) silently shows "You" for third-party viewers in open groups. Always use `isDebtor ? ... : isCreditor ? ... : ...` pattern.
- ⚠️ **simplifiedDebts drops fully-paid pairs** — balance algorithm returns 0, pair excluded. Must supplement with settlement DB records (`remainingAmount === 0`) using a `debtKeys` Set to avoid duplicates.
- ⚠️ **Member Breakdown Status column uses `balance` field** — `balance = totalPaid - totalOwed + totalSent - totalReceived`. Positive = "Owed", negative = "Owes", zero = "Settled". No +/- signs — direction communicated by the word.
- ⚠️ **Bottom Drawer needs `flex-col justify-end` wrapper** — The Drawer component's `DrawerContent` wrapper must use direction-aware flex. A single `flex` class positions bottom drawers at the top of the viewport.
- ⚠️ **`withErrorHandling` handlers return raw data** — NOT `{ data, error }`. The wrapper adds the envelope. Writing `return { data: result, error: null }` inside a wrapped handler double-wraps the response.
- ⚠️ **`getShareSummary` and `getClaimPreview` are unauthenticated** — do NOT add `requireAuth()`. Use `withErrorHandling` wrapper only.
- ⚠️ **`getJoinRequestStatus` allows null session** — keeps `getAuthSession` import (not `requireAuth`), returns `null` when unauthenticated.
- ⚠️ **`createGroupUseCase` returns `Result` now** — changed from `Promise<Group>` to `Promise<Result<Group, CreateGroupError>>`. Both callers (server fn + API router) must check `result.error`.
- ⚠️ **sign-in/sign-up forms still show raw Better Auth errors** — needs allowlist of known messages with generic fallback. Files have uncommitted changes — fix separately.
- ⚠️ **Use cases use inline `console.error(JSON.stringify(...))` not `logError()`** — they're in `packages/application/` (shared package), no app-specific imports.
- ⚠️ **Bottom drawer handle bar bleed-through** — The handle bar needs `sticky -top-5` with solid `bg-surface` and explicit height. Without this, page content bleeds through the rounded corners when scrolling.
- ⚠️ **Drawer skeletons must be content-only** — When drawers use the shared `Drawer`/`DrawerContent` wrapper, skeleton fallbacks must NOT include their own overlay/positioning shell. The `Drawer` component provides the shell. Adding a shell to skeletons causes double overlays.
