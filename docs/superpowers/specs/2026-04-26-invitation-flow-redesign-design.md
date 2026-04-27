# Invitation Flow Redesign — Design

**Date:** 2026-04-26
**Branch:** `feat/improve-user-invitation`
**Status:** Design approved, pending implementation plan

## Overview

Simplify Rakoi's user onboarding by collapsing four overlapping entry paths into a single shareable group invite link. Force the most common case — claiming an offline placeholder — to be the primary action, and remove the merge UI entirely. Reorganize the group home around a unified "Acciones" section so future actions slot in cleanly.

## Goals

- One way to enter a group: the group invite link (`/join/:code`).
- When offline placeholders exist, force the joiner to claim one of them; allow self-add only as a secondary escape hatch.
- When no offline placeholders exist, allow self-add directly (admin's debt distribution still works).
- Remove all merge UX and the per-member claim-token flow. Confusing "merge two members" is replaced by the simpler "delete an offline duplicate" admin action.
- Flatten the admin role: gatekeep only destructive operations (delete member with history, delete group). Anyone can invite, anyone can add offline placeholders, anyone can copy/share the public summary link.
- Reorganize the group home actions into an extensible "Acciones" block.

## Non-goals

- Rebuilding merge with a better UX. Acknowledged as a future improvement; not in scope.
- Notification/email rework around invitations.
- Mobile app changes (this redesign targets `apps/rakoi-web`; mobile only consumes the domain layer).
- Migrating users with pending join requests gracefully (we drop the table; users re-join via invite link).

## Business reasoning

Rakoi follows the Splitwise / Settle Up pattern: expense-splitting apps treat members as peers rather than as a community hierarchy. The "admin" role exists to resolve conflicts (destructive operations need gatekeeping), but everything else — inviting, adding placeholders, sharing summary links — is something any participant in a small group of friends should be able to do without asking permission.

For the primary use case (a group of friends planning a trip or splitting a dinner), making the organizer a bottleneck for routine actions creates friction. A friend should be able to add Pedro to the trip, or share the invite link with another friend, without pinging the admin. Adding an offline placeholder is a low-stakes, reversible action: balances start at zero, and the admin can always delete a wrongly-added member.

This also reduces code complexity: every `if (role === 'admin')` check we remove is one less branch to maintain.

## Permission model

| Action                                                              | Who can                                        |
| ------------------------------------------------------------------- | ---------------------------------------------- |
| View / copy / share group invite link                               | All members                                    |
| View / copy / share public summary link (`/s/:slug`)                | All members                                    |
| Regenerate public summary link (revokes prior access)               | Admin only                                     |
| Add offline member (by name)                                        | All members                                    |
| Delete offline member without history (no expenses, no settlements) | All members                                    |
| Delete offline member with history                                  | Admin only                                     |
| Delete registered member                                            | Admin only                                     |
| Edit group name / metadata                                          | Admin only                                     |
| Delete group                                                        | Admin only                                     |
| Leave group (self)                                                  | Any member; admin only if another admin exists |

## The new `/join/:code` flow

The route handles five mutually exclusive cases based on the requesting user's authentication state and existing membership:

| Case | State                                                          | UI                                                                       |
| ---- | -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1    | Not authenticated                                              | Redirect to login/signup → return to `/join/:code`                       |
| 2    | Active member of this group                                    | "Ya eres miembro" + "Ir al grupo" CTA                                    |
| 3    | Previously left this group (`leftAt` set)                      | "Bienvenido de vuelta" + "Volver al grupo" CTA (rejoin: clears `leftAt`) |
| 4    | Not a member, **at least one unclaimed offline member exists** | Picker (see below)                                                       |
| 5    | Not a member, **no unclaimed offline members**                 | Single "Unirme al grupo" CTA                                             |

### Case 4 — picker UX

```
[Group avatar / name]

"Alguien te invitó a {Group}. ¿Quién eres?"

┌─────────────────────────────┐
│  N   newton                 │
├─────────────────────────────┤
│  J   jp                     │
├─────────────────────────────┤
│  A   angelo                 │
└─────────────────────────────┘

  ─ No estoy en la lista — agregarme como nuevo ─
```

Click on an offline member tile → confirmation step: "¿Confirmas que eres Newton? Vas a heredar el historial asignado a ese nombre" → confirm → `joinGroup({ code, claimMemberId })` → redirect to `/groups/:groupId`.

Click on the secondary escape hatch → confirmation step: "Agregarme como nuevo a {Group}" → confirm → `joinGroup({ code })` → redirect.

The escape hatch is intentionally less prominent (link-style, not button) to keep claim as the dominant action while not trapping legitimately new members.

### Case 3 — leftAt edge case

When the user previously left the group (`leftAt` set), we hide the picker entirely and only offer rejoin. This avoids the ambiguity of "claim an offline placeholder while having a stale left record". If a returning user actually wants to claim an offline placeholder, the admin needs to delete the user's stale record first — an edge case rare enough to accept manual handling.

### Backend

#### `getGroupByInviteCode(code)`

Returns:

```ts
{
  group: { id, name, memberCount, ... },
  userMembershipStatus: 'active' | 'left' | 'none',
  offlineMembers: Array<{
    id: string,
    displayName: string,
    avatarColor: string,
  }>, // filter: isOffline = true AND claimedAt IS NULL AND leftAt IS NULL
}
```

Existing return shape (`{ group, isAlreadyMember }`) is replaced by the richer envelope.

#### `joinGroup({ code, claimMemberId? })`

Single server function covering three sub-cases:

- `claimMemberId` provided → claim flow:
  - Validate code (active, not expired, under `maxUses`).
  - Open Postgres transaction.
  - `SELECT ... FOR UPDATE` on the offline member row.
  - Re-check: `groupId` matches the code's group, `isOffline = true`, `claimedAt IS NULL`, `leftAt IS NULL`.
  - Re-check: requesting user is not already an active member of this group.
  - Update: `userId = currentUserId`, `isOffline = false`, `claimedAt = now()`.
  - Increment `group_invite.useCount`.
  - Commit.
- No `claimMemberId`, no prior membership → existing addMember path (current behavior).
- No `claimMemberId`, `leftAt` set → rejoin (clear `leftAt`, increment `useCount`).

#### Server-side validation (defense in depth)

- Code is active, not expired, `useCount < maxUses` (or `maxUses` is null).
- Offline member belongs to the same group as the code (no cross-group manipulation via URL).
- User is not already an active member of the group.
- The page UI also validates these and shows friendly errors, but server checks are authoritative.

## UI: home card, drawer, actions section

### Group home layout

```
[← Group: new test group  👥 7]

┌── TOTAL SPENT ──┐  ┌── YOUR PART ──┐
│     S/0.00      │  │    Settled    │
└─────────────────┘  └───────────────┘

┌─────────────────────────────────────────┐
│       + Agregar gasto                   │   primary CTA
└─────────────────────────────────────────┘


ACCIONES

┌─────────────────────────────────────────┐
│  Invita al grupo                        │
│  http://localhost:3001/join/6M27HNVJ    │
│  [📋 Copiar]   [💬 WhatsApp]             │
└─────────────────────────────────────────┘

┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Compartir    │  │ Recurrentes  │  │ Miembros     │
│ resumen      │  │              │  │              │
└──────────────┘  └──────────────┘  └──────────────┘


EXPENSES
─────────
[expense list]
```

### Invite card (always at top of "Acciones")

- Visible to all members.
- Copy button → clipboard + toast.
- WhatsApp button → opens `wa.me/?text=…` with template:
  > `Te invito a *{groupName}* en Rakoi.\n\nÚnete: {url}`
- The current per-user picker on this card is removed entirely; it always returns the group invite link.

### Action tiles

Compact tiles under the invite card. Each tile = icon + label (+ optional subtitle/badge), tap → opens drawer/modal/route. Initial set:

1. **Compartir resumen** — opens modal with the public summary URL + Copy + WhatsApp + (admin only) Regenerate.
2. **Recurrentes** — navigates to existing `/groups/:groupId/recurring` route.
3. **Miembros** — opens the simplified members drawer (see below). The current header `Settings` button is removed; this tile is the only entry point for the drawer.

Group-level admin actions (rename group, delete group) live inside the drawer in an admin-only section at the bottom. If they need their own entry point in a later iteration, a fourth tile can be added.

The grid is designed to be extended. Future candidates documented but not built in this redesign: Activity log, Insights, Export.

### "Compartir resumen" modal

```
┌────────────────────────────────────────────┐
│  Compartir resumen del grupo          [✕]  │
├────────────────────────────────────────────┤
│  Cualquiera con este link puede ver los    │
│  gastos del grupo en modo solo lectura.    │
│  No requiere cuenta.                       │
│                                            │
│  http://localhost:3001/s/abc123def         │
│                                            │
│  [📋 Copiar link]  [💬 Compartir WhatsApp] │
│                                            │
│  ─── (admin only) ──────────────────────── │
│  [↻ Regenerar link]                        │
│  Esto invalida el link anterior.           │
└────────────────────────────────────────────┘
```

WhatsApp template:

> `Mira los gastos de *{groupName}* en Rakoi (sin cuenta): {url}`

Backend reuses the existing `share-summary.ts` server function. If no slug exists when the modal opens, it is generated lazily.

### Simplified members drawer

What stays:

```
MEMBERS

[C]  You              admin            Settled
     cristian@gmail.com

[N]  newton          offline    ⋯      Settled
[J]  jp              offline    ⋯      Settled
[A]  angelo          offline    ⋯      Settled
[J]  juan                       ⋯      Settled

ADD PEOPLE
[Nombre…]                       [+ Agregar]
```

What is removed from the drawer:

- Per-offline "Claim" button.
- Per-offline link icon (per-member share).
- Per-offline refresh icon (regenerate token).
- Per-member "..." → "Merge into another member" action.
- "Add by email" form for registered users.
- Invite link section (moved to home card).
- Public summary share section (moved to "Compartir resumen" tile/modal).
- Pending join requests section.
- Privacy mode toggle.

The "..." menu per member contains:

- For **offline without history** (no expenses, no settlements): "Borrar" — visible to all members.
- For **offline with history** or **registered member**: "Borrar" — admin only.
- For **self**: "Salir del grupo" (admin self-leave gated by "another admin exists" rule).

### Add offline member form

The "ADD PEOPLE" form changes from admin-only to any-member. This unlocks a useful flow: any member can add Pedro before sharing the invite link, so Pedro sees "Pedro" in the picker on arrival and self-claims it.

Validation (server-side):

- Name non-empty, max 80 characters.
- Not duplicating an active member's `displayName` (case-insensitive) within the group.

## Cleanup

### Routes

- `apps/rakoi-web/src/routes/_authenticated/claim/$token.tsx` — delete.

### Server functions (`apps/rakoi-web/src/server-functions/`)

- `claim-member.ts` — delete.
- `merge-members.ts` — delete.
- `regenerate-invite-token.ts` — delete.
- `add-registered-member.ts` — delete.
- `join-request.ts` — delete.
- `update-privacy-mode.ts` — delete.

### Lib

- `apps/rakoi-web/src/lib/server/member-merge.ts` — delete.

### Domain (`packages/domain/`)

- Remove `inviteToken` field from `GroupMember` entity and schema.
- Remove `MergeCounts` and related merge types.
- Remove `JoinRequest` types.
- Remove `PrivacyMode` constants/types.
- Keep `claimedAt` (still set during claim flow; useful for analytics).

### Infra-db (`packages/infra-db/`)

- Drop column `group_member.inviteToken` and its unique index.
- Drop column `group.privacyMode` (or whichever column tracks privacy mode).
- Drop table `join_request` entirely.
- Remove repository methods: `findByInviteToken`, `regenerateInviteToken`, all merge-related logic.

### UI components

- Heavy refactor of `MembersDrawer` per the "what stays / what is removed" lists above.
- Remove header `Settings` button on the group home page.
- Remove per-member claim/merge modals and supporting components.
- Add new components: `InviteCard`, `ActionsTiles`, `ShareSummaryModal`.

### rakoi-api

If `apps/rakoi-api/src/modules/` contains routers/contracts that mirror any of the deleted server functions (claim, merge, join-request, privacy-mode, regenerate-token, add-registered-member), delete those routers and contracts too. Implementation plan should audit `apps/rakoi-api/src/modules/` and `apps/rakoi-api/src/contract/` against the deletion list above.

## Database migration

Order (single migration, single transaction where Postgres allows):

1. If any group has `privacyMode = 'private'`, set it to `'open'` first (defensive — preserves data integrity if column drop is staged).
2. Drop `group.privacyMode` column.
3. Drop `join_request` table. Pending requests are discarded; users with pending requests must re-join via the invite link. (Communicated as conscious trade-off; the join_request feature is being removed entirely.)
4. Drop `group_member.inviteToken` column and the unique index on it. Any pre-distributed `/claim/:token` URLs return 404 from this point on.

Existing `/join/:code` URLs continue to work unchanged.

## Edge cases

| Case                                                        | Behavior                                                                                                              |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| User `leftAt` set, opens `/join/:code` with offline members | Show only the rejoin CTA. Picker hidden.                                                                              |
| Two users race to claim the same offline member             | Postgres `SELECT ... FOR UPDATE` + re-check. Second user receives "Este miembro ya fue reclamado, recarga la página". |
| Offline member deleted between page render and claim click  | Server detects the row is gone or no longer offline, returns "Este miembro ya no existe, recarga".                    |
| Non-admin tries to delete offline member with history       | Server returns 403 with explanatory error. UI hides the "Borrar" option for that member based on the same check.      |
| Code expired / deactivated / over `maxUses`                 | Page renders error state "Link no válido o expirado" + CTA to `/groups`.                                              |
| URL manipulation: claim an offline from a different group   | Server rejects on `groupId` mismatch.                                                                                 |
| Regenerate share summary link while users hold the old URL  | Old URL returns 404 immediately; admin warned in regenerate confirmation.                                             |

## Testing plan

We use TDD throughout. Each behavior gets a failing test first, then minimal implementation to pass, then refactor.

### Unit tests (domain / application)

- `joinGroup({ code, claimMemberId })` — happy path: claim succeeds, `userId` linked, `isOffline = false`, `claimedAt` set, `useCount` incremented.
- `joinGroup` — claim against an already-claimed offline member returns the expected error.
- `joinGroup` — claim across groups (mismatched `groupId`) is rejected.
- `joinGroup` — no `claimMemberId`, fresh user → `addMember` path.
- `joinGroup` — no `claimMemberId`, `leftAt` set → rejoin path (clears `leftAt`, no new row).
- `joinGroup` — code expired / deactivated / max uses exceeded → rejected.
- `getGroupByInviteCode` — returns only unclaimed, active, in-group offline members in `offlineMembers`.
- `getGroupByInviteCode` — `userMembershipStatus` reflects active / left / none correctly.
- `addOfflineMember` — succeeds for non-admin members; rejects empty / oversized / duplicate names.
- `removeMember` — non-admin can delete offline member without history; cannot delete one with history; cannot delete a registered member.

### Component tests (rakoi-web)

- `/join/:code` page renders each of the 5 cases against mocked server responses.
- Picker confirmation step blocks submission until the user confirms.
- Members drawer in the simplified state: only members list + add form + per-member "..." menu (no claim/share/regenerate/merge/invite-section/share-section/privacy-toggle/join-requests).
- "Compartir resumen" tile opens the modal; admin sees Regenerate, non-admin does not.
- Action tiles render in the responsive grid.
- Add-offline form is accessible to non-admin members.

### E2E (Playwright)

- End-to-end claim: User A creates group, adds offline "Newton" and "JP", copies invite link. User B opens the link, signs up, sees the picker, picks "Newton", confirms, lands in the group as Newton. Verify expense history attached to Newton is now under User B.
- Race condition: two browser contexts attempt to claim the same offline member. Exactly one succeeds; the other receives the expected error.
- Permission: User C (non-admin) attempts to delete an offline member with attached expenses → blocked. User C adds a fresh offline member and deletes it (no history yet) → succeeds.

### TDD anti-patterns to avoid (from `superpowers:test-driven-development`)

- Do not assert on mock-only artifacts (`*-mock` test ids etc.). Test real component behavior.
- Do not add test-only methods to production classes. Helpers belong in test utilities.
- When mocking `joinGroup` or `getGroupByInviteCode` in component tests, mirror the full response shape — partial mocks hide breakage.
- Bug found post-implementation? Reproduce with a failing test first; do not patch and ship.

## Open questions

None blocking. The following are explicitly accepted trade-offs:

- Pre-distributed `/claim/:token` URLs break (no redirect).
- Pending join requests in private groups are discarded on migration.
- "Delete offline member" does not reassign their history — admin must edit individual expenses if they want to preserve them. The full merge UX is deferred to a future redesign.
