# `/groups` Page Refactor — Design

**Date:** 2026-04-30
**Status:** Approved, ready for implementation plan
**Target file:** `apps/rakoi-web/src/routes/_authenticated/groups/index.tsx`
**Reference mockup:** `apps/documentation/src/content/docs/Rakoi Groups v7 Merged.jsx` (rendered live during brainstorming)

## Goal

Replace the current single-column `/groups` page with a two-pane SPA: a left sidebar (group list with auto-segmentation by debt status) and a right pane (preview of the selected group). Mobile collapses the sidebar to a full-screen sheet that hides when a group is selected; a back arrow in the right-pane header restores the sidebar.

## Non-goals

- No changes to `/groups/$groupId/index.tsx` (the detail page).
- No notifications / unread system.
- No per-group recent activity feed (deferred — needs backend work).
- No server-side search; client-side filter over the loaded list is sufficient.
- No pagination on the groups list. Most users have < 20 groups; revisit on data.
- No re-introduction of favorites / important / archived. The DB columns stay, the page just stops surfacing them. A "More filters" overflow can be added later if missed.

## Navigation model

| Action                                                     | Result                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| User selects a group in the sidebar                        | `setSelectedId(id)`. URL does **not** change. Right pane swaps to that group's preview. On mobile, sidebar also closes. |
| User clicks "Open group" in the preview                    | `router.navigate({ to: "/groups/$groupId", params: { groupId: selectedId } })`. Standard route navigation.              |
| User clicks the back arrow in the mobile right-pane header | `setSelectedId(null)` + reopen sidebar.                                                                                 |
| Initial load                                               | `selectedId = null` → right pane shows empty state. Intentional first-load, no auto-pick.                               |

Reasoning for state-only selection: navigating routes for every row click breaks the snappy two-pane feel and forces a full data refetch chain through TanStack Router. Selection is ephemeral UI state.

## Tech stack — sidebar primitive

**Decision:** Vendor shadcn's `Sidebar` source into `apps/rakoi-web/src/components/ui/sidebar/`, replacing its mobile `Sheet` (Radix Dialog) with `@rakoi/web-ui`'s base-ui `Dialog`. This keeps the project on a single UI primitive system (base-ui per `@rakoi/web-ui`'s convention) while reusing shadcn's keyboard, ARIA, and state machinery.

Files added:

```
apps/rakoi-web/src/components/ui/sidebar/
  sidebar.tsx       ← vendored shadcn primitives, mobile sheet swapped for base-ui Dialog
  use-sidebar.ts    ← hook re-export for convenience
  index.ts          ← public exports
```

Not added to `@rakoi/web-ui` — only `rakoi-web` needs it. Per the project's "extract on second consumer" rule, leave it local until another app demands it.

## Data — server function additions

| Field used by V7                                                                                   | Source                                                                  | Plan                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                                                                                             | `GroupSummary.name`                                                     | Use as-is.                                                                                                                                                                        |
| Group icon (mockup uses `emoji`)                                                                   | Existing `category` string + `CATEGORY_ICONS` map in current route      | Keep existing pattern. Move map to `lib/groups/category-icon.ts` so multiple components share it.                                                                                 |
| Member initials + per-member color                                                                 | `GroupSummary.memberPreviews[].initials` + new `member-color.ts` helper | Initials already there. Color derived deterministically from `memberId` hash against a fixed palette.                                                                             |
| Per-group balance                                                                                  | `GroupSummary.userBalance`                                              | Use as-is.                                                                                                                                                                        |
| `summary.youOwe` / `summary.owedToYou` (global aggregates for the summary tiles)                   | Reduction over `groups` array                                           | `useMemo` client-side. O(N) over 8–50 items, no extra DB hit.                                                                                                                     |
| `expenseCount`, `totalSpent` (preview header subtitle "3 members · 15 expenses · S/1450.00 total") | Not on list endpoint today                                              | **Extend `listGroups`.** Add `expenseCount: number` and `totalSpent: number` to `GroupSummary`. Cheap aggregations, computed in the application use case via `ExpenseRepository`. |
| Per-member balance breakdown (preview "Members" section)                                           | Existing `getGroupBalances` server function                             | Fetch on-demand via `useQuery` keyed on `selectedId`. Skips network when nothing is selected.                                                                                     |
| `lastActivity { who, text, when }` (row subtitle + preview "Recent activity" feed)                 | Not available                                                           | **Drop for v1.** Row subtitle becomes "{N} members". Preview "Recent activity" section hidden. Add in a follow-up when backend supports it.                                       |
| `unread` count (row badge)                                                                         | No notifications system                                                 | **Drop for v1.** Add when notifications exist.                                                                                                                                    |

**Server-side breaking-change risk:** none. `GroupSummary` gets new fields; existing consumers are unaffected.

## Component decomposition

```
apps/rakoi-web/src/
├── routes/_authenticated/groups/index.tsx       Thin route. Owns selection/filter/search state.
├── components/groups/
│   ├── groups-sidebar.tsx                       Composes the left panel.
│   ├── groups-sidebar-header.tsx                Title + Create / Join CTA pair.
│   ├── groups-summary-tiles.tsx                 The two interactive tiles (You owe / Owed to you).
│   ├── groups-search.tsx                        Search input with ⌘K hint, client-side filter.
│   ├── groups-segment.tsx                       Colored section header wrapper.
│   ├── groups-list-row.tsx                      Single row: emoji + name + members + balance.
│   ├── groups-preview-pane.tsx                  Right pane router (empty / preview / mobile back-header).
│   ├── groups-preview-header.tsx                Emoji + name + meta + "Open group" CTA.
│   ├── groups-preview-balance-hero.tsx          Big balance + Settle/Request CTA.
│   ├── groups-preview-members.tsx               Per-member balance list (uses getGroupBalances).
│   └── groups-preview-empty-state.tsx           Right pane when nothing selected.
├── components/ui/sidebar/                       Vendored shadcn (base-ui Dialog for mobile).
└── lib/groups/
    ├── groups-summary.ts                        Pure: groups → { youOwe, owedToYou, ... }.
    ├── groups-segments.ts                       Pure: groups → { actionNeeded, theyOweYou, settled }.
    ├── member-color.ts                          Pure: memberId → palette color.
    └── category-icon.ts                         The CATEGORY_ICONS map (moved from inline).
```

Each component answers one question and can be tested in isolation. The route stays thin (~80 lines): three pieces of state + composition.

## State model

In the route component:

```ts
const [selectedId, setSelectedId] = useState<string | null>(null);
const [filter, setFilter] = useState<"all" | "owe" | "owed">("all");
const [search, setSearch] = useState("");
```

- `selectedId` is the only selection source. Default `null` keeps first-load intentional.
- `filter` toggled by clicking summary tiles. `null` ⇄ `"owe"` ⇄ `"owed"`.
- `search` filters the loaded list client-side (substring match on `group.name`, case-insensitive).
- Sidebar's `useSidebar()` `setOpen(false)` is called inside the row's `onClick` when `isMobile` (derived from the sidebar context).
- The mobile right-pane back arrow calls `setSelectedId(null)` and `setOpen(true)`.

## Styling

Tailwind tokens, no raw hex in production code. Mockup → token mapping:

| Mockup hex      | Semantic                 | Tailwind class                  | Notes                                                                                                                                                                                     |
| --------------- | ------------------------ | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#22d3ee` cyan  | accent (primary CTA)     | `text-accent` / `bg-accent`     | exists                                                                                                                                                                                    |
| `#34d399` green | positive (owed to you)   | `text-positive` / `bg-positive` | exists                                                                                                                                                                                    |
| `#f87171` red   | negative (you owe)       | `text-negative` / `bg-negative` | exists                                                                                                                                                                                    |
| `#fbbf24` amber | warning (Settle now CTA) | `text-warning` / `bg-warning`   | **add to `packages/web-ui/src/styles.css`** as `--color-warning` (oklch ≈ `0.83 0.16 86`) plus `-muted` and `-border` siblings, matching the existing `positive`/`negative` triplet shape |
| `#5b6573` muted | settled / neutral        | `text-fg-muted`                 | exists                                                                                                                                                                                    |

Monetary amounts use the existing `font-mono` Tailwind class.

## Testing

Per project TDD policy (`CLAUDE.md` § Testing Policy):

- **Pure functions** (`groups-summary`, `groups-segments`, `member-color`): unit tests with full edge-case coverage (all settled, all owed, all owe, mixed, empty).
- **Components**: one Vitest render test each asserting visible behavior. Examples:
  - `groups-summary-tiles`: clicking "You owe" tile fires `onFilterChange("owe")`.
  - `groups-list-row`: shows badge when `unread > 0` (skipped — `unread` deferred).
  - `groups-preview-pane`: empty state when `selectedId === null`; back-arrow only renders on mobile.
- **Server function**: extend the existing `listGroups` test to assert `expenseCount` and `totalSpent` are present and correct for a seeded group.
- **No E2E** in this PR. The current `/groups` page has none and adding one expands scope.

## Files touched (summary)

**Added:**

- `apps/rakoi-web/src/components/ui/sidebar/{sidebar.tsx, use-sidebar.ts, index.ts}`
- `apps/rakoi-web/src/components/groups/*` (11 files per the decomposition above)
- `apps/rakoi-web/src/lib/groups/{groups-summary.ts, groups-segments.ts, member-color.ts, category-icon.ts}`
- Tests under `__tests__/` co-located with each new file.

**Modified:**

- `apps/rakoi-web/src/routes/_authenticated/groups/index.tsx` — full rewrite to the thin-route shape.
- `packages/application/src/groups/list-groups.ts` — add `expenseCount` + `totalSpent` to the use case output.
- `packages/application/src/groups/types.ts` (or wherever `GroupSummary` lives) — add the two new fields.
- `apps/rakoi-web/src/server-functions/list-groups.ts` — re-exports already cover the type change; verify no other edits needed.
- `packages/web-ui/src/styles.css` — add `--color-warning`, `--color-warning-muted`, `--color-warning-border` (Tailwind v4 config-in-CSS; matches existing `positive`/`negative` token shape).

**Deleted:** none.

## Migration / rollout

Single PR, no feature flag. The current page has no measured traffic-critical metric to A/B against. Replace and ship.
