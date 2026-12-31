---
title: Web app on the Marea design
description: How rakoi-web draws the "Web v2" design with StyleX, and how new and old screens live side by side
lastVerified: 2026-12-31
paths:
  - apps/rakoi-web/src/components/v2
  - apps/rakoi-web/src/components/public
  - apps/rakoi-web/src/components/app-toasters.tsx
  - apps/rakoi-web/src/routes/__root.tsx
  - apps/rakoi-web/src/routes/_authenticated.tsx
  - packages/web-ui/src/v2.ts
---

## What it does

Signed-in people move around the app from a sidebar: add an expense, open the inbox, the wallet or a
group, and manage friends and their account. The landing, sign-in, join and shared summary screens
have their own header. Screens not yet rebuilt keep their old look inside the sidebar layout.

## How it works

1. `routes/_authenticated.tsx` wraps every signed-in screen in `AppShell`, except `/join/$inviteCode`.
   `usesShell` holds that rule, and `__root.tsx` reads it to show `PublicHeader` everywhere else.
2. The sidebar lists groups from `use-groups`, pinned first, with what you owe or are owed.
3. Below 888 px, `/groups` shows the sidebar as the whole screen. Other screens get a top bar whose
   menu button opens the sidebar in a sheet.
4. Friends live in a sheet opened by `?friends=list|requests` on any signed-in address. `/friends`
   redirects there. Opening it adds a history entry and closing it goes back, so Back needs no extra
   press. A sheet reached by its address has no entry to return to, so closing replaces it.
5. New screens use components from `@rakoi/web-ui/v2` and `components/v2/primitives`; old ones use
   `@rakoi/web-ui` with Tailwind classes.
6. `AppToasters`, mounted once in `__root.tsx`, holds one toast container per component library.

## Decisions

- **`/groups` asks you to pick a group.** Sign-in and deleting a group land there, and people with no
  groups need that screen. _Rejected:_ redirecting to the first group, which breaks Back.
  _Reopen when:_ the app gets a home screen.
- **On a phone the sidebar opens from a menu.** _Rejected:_ stacking it above the content as the
  design does, which puts about 690 px of navigation before the screen. _Reopen when:_ the web app
  gets a phone navigation design.
- **Group filters are gone.** Search and pinning replace them. _Rejected:_ keeping the filter badges
  in the sidebar. _Reopen when:_ people with many groups cannot find one.
- **`/join` stays outside the shell.** Its design is a single page that also greets new people.
  _Rejected:_ showing the sidebar around it. _Reopen when:_ joining moves into a dialog.

- **The group list stays fresh for 30 seconds.** The layout loader, the sidebar and `/groups` ask
  moments apart. Changes made in this app invalidate it, so only what others change can lag.
  _Rejected:_ refetching on every mount. _Reopen when:_ groups update live.

## Gotchas

- `data-ui="v2"` on any element restyles the whole document. Set it on a screen only when that screen
  and its popups all use v2 components.
- Tailwind classes cannot override StyleX, and CSS outside a layer wins over StyleX.
- Mounting a second v2 `Toaster` shows every toast twice.
- A new mutation that changes groups or balances must invalidate `groupKeys.all`, or the sidebar
  shows old numbers for up to 30 seconds.
- The `_authenticated` loader runs on entering the layout, not between signed-in screens.
- `vite build` does not report a missing import. Run `tsc` before trusting a green build.
- Never import the legacy stylesheet from JavaScript. Production would load it after the app's CSS and
  break responsive classes such as `md:static`; `vite dev` does not show it.
