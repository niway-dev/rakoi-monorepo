---
title: Web app on the Marea design
description: How rakoi-web draws the "Web v2" design with StyleX
lastVerified: 2027-01-01
paths:
  - apps/rakoi-web/src/components/v2
  - apps/rakoi-web/src/components/public
  - apps/rakoi-web/src/routes/_authenticated/wallet
  - apps/rakoi-web/src/routes/_authenticated/inbox
  - apps/rakoi-web/src/routes/_authenticated/groups/$groupId/index.tsx
  - apps/rakoi-web/src/components/app-toasters.tsx
  - apps/rakoi-web/src/routes/__root.tsx
  - apps/rakoi-web/src/routes/_authenticated.tsx
  - apps/rakoi-web/src/routes/_authenticated/groups/$groupId/recurring.tsx
  - packages/web-ui/src/index.ts
  - packages/web-ui/src/styles.css
  - apps/rakoi-web/src/index.css
---

## What it does

Signed-in people land on the Inbox: what waits on them now (a payment to confirm, a bill that is due,
a friend request), what can wait (bills due in the next seven days, debts in both directions), where
they stand in each currency, and what others did. Most rows are answered in place. They move around
the app from a sidebar: add an expense, open the inbox, the wallet or a group, and manage friends and
their account. A group shows what you owe or are owed, its expenses
(your share, or a table by person), who pays whom and what repeats every period. A debt of yours can
be recorded as paid, in full or in part, and the person who receives a payment confirms or disputes
it. From a group, "People & settings" shows who is in it, adds and removes people, shares the
invitation and the summary, and lets an admin rename or delete the group. "Add" opens a sheet over
the current screen to record money. A group expense takes the group, the amount, who paid and how it
is split, and an admin can make it repeat every week or month. "My wallet" takes an expense or an
income with a category, date, currency and note, and a repeating expense there is a monthly bill.
The same sheet edits and deletes a group expense, edits a wallet entry, and changes, pauses, skips
or deletes a bill. "My wallet" shows one month: what is left in each currency, every movement, and
the bills, which are paid or skipped from there. Its "Recurring" tab shows what repeats: your bills,
your share of what repeats in your groups, what that adds up to per month and what comes next. The
landing, sign-in, join and shared summary screens have their own header.

## How it works

1. `routes/_authenticated.tsx` wraps every signed-in screen in `AppShell`, except `/join/$inviteCode`.
   `usesShell` holds that rule, and `__root.tsx` reads it to show `PublicHeader` everywhere else.
2. The sidebar lists groups from `use-groups`, pinned first, with what you owe or are owed in each
   currency (`userBalancesByCurrency`): soles first, each amount on its own line, under "You owe" or
   "You're owed". A group is settled only when no currency has a balance (`lib/groups/is-settled.ts`).
   Beside a screen only that list scrolls. Settled groups fold into "Settled groups" under it, which
   starts open when the group on screen is one of them. A search looks through both at once.
3. Below 888 px, `/groups` shows the sidebar as the whole screen. Other screens get a top bar whose
   menu button opens the sidebar in a sheet.
4. Friends live in a sheet opened by `?friends=list|requests` on any signed-in address. `/friends`
   redirects to it over the Inbox. Opening it adds a history entry and closing it goes back, so Back needs no extra
   press. A sheet reached by its address has no entry to return to, so closing replaces it.
5. Every screen uses the components of `@rakoi/web-ui` (@niway, StyleX; shipped as source) and
   `components/v2/primitives`. `src/index.css` is the only stylesheet: `@layer reset` first, web-ui's
   theme and global rules, then `@stylex;`, where the component styles are written.
6. `AppToasters`, mounted once in `__root.tsx`, holds the one toast container.
7. The group screen (`components/v2/group`) reads the group detail, its balances and its recurring
   items. `expense-matrix.ts` turns the expenses into the by-person table and the sentence that says
   why the balance is what it is. `?view=person` keeps that table in the address.
8. "People & settings" is one sheet (`people-settings-sheet.tsx` and `people-settings/`), opened by
   `?panel=people` on the group, with the same history rule as the friends sheet. It offers only what
   the server accepts: any member adds a person without an account; an admin removes anyone but
   themselves, renames, changes the category and the invitation limits, and deletes the group; other
   members can remove only a person without an account and without expenses or payments. A typed
   name is saved however the sheet closes, and name and category are saved one at a time.
9. "Who pays whom" (`settle-up/`) lists the simplified debts, one row per pair and currency.
   `settle-model.ts` decides what can be recorded on each. Recording creates a settlement in the
   debt's currency and then a payment on it. A payment made by the creditor counts at once; one made
   by the debtor waits until the creditor confirms it. "History" lists every payment.
10. The add sheet (`components/v2/add`, mounted by `_authenticated.tsx`) opens with `?add=1` on any
    signed-in address, or `?edit=<id>` with an expense on its group, an entry on `/wallet` and a bill
    on `/wallet?tab=recurring`, with the same history rule as the friends sheet. `expenses/new` and `expenses/$expenseId/edit` redirect to those addresses.
    `?add=repeat` is the same sheet with "Every month" already chosen; the recurring tab and the
    group's recurring "+" use it. The sheet opens on "My wallet" from the wallet screens. `add-form.tsx` owns
    the form state and is split by destination; `expense-model.ts` and `add-model.ts` turn it into one
    payload: a group expense, a wallet entry, a bill or a recurring item. `new-entry.tsx`,
    `edit-expense.tsx` and `edit-entry.tsx` run the mutations. An edited entry moved to another
    month takes the wallet to that month. A wallet entry added from the recurring tab, which does not
    list it, goes to the month; Back then returns to the tab without the sheet. A bill added from
    either tab stays there, since both list it. `?add` and `?edit` drop `?friends` and `?panel` from the
    address, so closing the sheet opens no other one.
11. Creating and editing happen only in the sheet. `/groups/$groupId/recurring` redirects to the
    group, whose "Recurring" section lists, pauses and generates, and shows the next date of each
    active item. The server adds each one on its due date
    ([how and why](../../apps/documentation/src/content/docs/features/groups/billing-periods.mdx)).
12. `/wallet` (`components/v2/wallet`) reads the dashboard of the month in `?month=`.
    `month-model.ts` orders the server's totals per currency, the movements and the bills;
    `use-wallet-actions.ts` holds the changes. The sidebar shows the current month's amount, one line
    per currency.
13. `/wallet?tab=recurring` (`recurring-screen.tsx`) reads `listBills`, `getGroupRecurring` and the
    current month's dashboard. `recurring-model.ts` adds up a month per currency and finds the next
    dates; weekly, biweekly and yearly group shares are converted to a month (52/12, 26/12, 1/12).
    `recurring-table.tsx` lists bills, each with its switch, and read-only group shares that link to
    their group. A share with a frequency the web does not know is listed, and left out of the count
    and the totals. `edit-bill.tsx` changes one bill in the sheet. `/wallet/bills` redirects here.
14. `/inbox` (`components/v2/inbox`) has no endpoint of its own. `use-inbox.ts` reads the group list,
    the balances of every group that is not archived, the wallet dashboard of this month and the one
    before, the recurring bills and the pending friend requests. `inbox-model.ts` (`buildInbox`) turns
    them into the two lists and the totals per currency. With N groups that is N + 5 requests, and the
    balances and friend requests are asked again every two minutes; the screen adds one for the
    notifications.
15. The sidebar's Inbox badge is one request, `GET /api/v1/inbox/pending-count?today=YYYY-MM-DD`
    (`usePendingCount`, application use case `getPendingCount`). It returns as many as the rows under
    "Your turn now": payments waiting for your confirmation in groups that are not archived, unpaid
    expense bills of this month and the last due by `today`, and friend requests received. Like the
    wallet dashboard, it first creates the month's missing bill entries. The browser sends its own
    day, so nothing is asked before hydration. It is asked again every two minutes and after every
    mutation (`createQueryClient`). While it loads or fails, the badge shows no number.
16. "News" (`inbox-news.tsx`) lists notifications. `news.ts` rebuilds each sentence from its `data`
    in the reader's language and falls back to the server's English title. Opening the Inbox marks
    them all read, once the Friends sheet is not covering it. `/notifications` redirects to the
    Inbox.

## Decisions

- **The Inbox is the home screen.** Sign-in, sign-up, the brand name and the old `/friends` and
  `/notifications` addresses lead there; a `redirect` parameter still wins. _Rejected:_ landing on
  `/groups`, which says nothing about what waits. _Reopen when:_ people go straight to one group.
- **`/groups` asks you to pick a group.** Deleting a group lands there, and on a phone it is the
  group list. _Rejected:_ redirecting to the first group, which breaks Back. _Reopen when:_ phone
  navigation is designed.
- **On a phone the sidebar opens from a menu.** _Rejected:_ stacking it above the content as the
  design does, which puts about 690 px of navigation before the screen. _Reopen when:_ the web app
  gets a phone navigation design.
- **Group filters are gone.** Search and pinning replace them. _Rejected:_ keeping the filter badges
  in the sidebar. _Reopen when:_ people with many groups cannot find one.
- **Settled groups fold away, pinned ones do not.** A pin says the group should stay at hand.
  _Rejected:_ one list with a "Settled" label on the row, which buries the open debts. _Reopen when:_
  people cannot find a group after settling it.
- **`/join` stays outside the shell.** Its design is a single page that also greets new people.
  _Rejected:_ showing the sidebar around it. _Reopen when:_ joining moves into a dialog.

- **The group list stays fresh for 30 seconds.** The layout loader, the sidebar and `/groups` ask
  moments apart. Changes made in this app invalidate it, so only what others change can lag.
  _Rejected:_ refetching on every mount. _Reopen when:_ groups update live.
- **One expense table with two views replaces the old expense matrix.** "My share" shows the last
  five expenses with a link to the rest; "By person" shows all of them so its totals add up.
  _Rejected:_ keeping the matrix and its derivation panel, which the design drops. _Reopen when:_
  people cannot tell how their balance was computed.
- **Phones get an "Add expense" button in the group header.** The sidebar's Add button is behind the
  menu there. _Rejected:_ the old floating button. _Reopen when:_ phone navigation is designed.
- **Pinning a group lives only in the sidebar row menu.** _Rejected:_ a second pin button on the
  group screen. _Reopen when:_ people cannot find it.
- **One simplified list of debts replaces the other debt views.** The pair-by-pair cards, their
  expense chains, the consolidation summary and the view switch are gone. _Rejected:_ keeping them
  behind a toggle, which the design drops. _Reopen when:_ people cannot tell why they owe someone.
- **In-app reminders are offered for debts in any of the ten supported currencies.** The endpoint
  takes only those currencies and reaches only members still in the group with an account; other
  debts and people without an account get the WhatsApp reminder. _Rejected:_ keeping in-app
  reminders to soles and dollars now that the endpoint accepts every supported currency. _Reopen
  when:_ the API accepts a currency outside the ten or reminders reach people without an account.
- **The people sheet shows no balance per person.** "Who pays whom" already says who owes what, and
  removing someone warns about what is open, per currency. _Rejected:_ the old balance column, which
  counts only the group's currency. _Reopen when:_ people look for one person's total.
- **The group's category is folded under its name.** The design has no category, and this sheet is
  the only place to change it. _Rejected:_ dropping it, or six buttons always open. _Reopen when:_
  the app shows categories, or stops storing them.
- **Invitation limits and a new code are folded under "Invite settings", for admins.** _Rejected:_
  leaving the endpoints without a screen. _Reopen when:_ nobody uses limits.
- **An expired invitation is not saved over without new days.** Saving limits on it asks for a
  number of days, or a new code. _Rejected:_ sending the empty field, which the server reads as "no
  expiry" and turns the dead link on for good. _Reopen when:_ the endpoint can change one limit and
  keep the other.
- **Adding is one sheet over the current screen.** It opens on the group on screen, or on the only
  group; otherwise it asks which one. _Rejected:_ a page per action, which loses the screen behind
  it. _Reopen when:_ adding needs more room than a sheet has.
- **One payer by default, "Several people paid" for more.** Editing an expense with several payers
  opens expanded. _Rejected:_ always showing an amount per person. _Reopen when:_ most expenses have
  several payers.
- **A press outside the sheet does not close a form with unsaved input.** Close, Escape and Back
  still do. _Rejected:_ a confirmation dialog. _Reopen when:_ people lose input by those three.
- **A group expense has no date or category in the form.** _Rejected:_ showing fields that are not
  saved. _Reopen when:_ group expenses store them. Wallet entries store both, so they have both.
- **A group expense repeats weekly or monthly; a wallet expense only monthly.** Every two weeks and
  every year are no longer offered; items that already have them still display. _Rejected:_ four
  choices, which the design drops. _Reopen when:_ people ask for them.
- **A weekly item's billing day is its start date's day, capped at 28, and is not asked.** The API
  requires the field, and the server ignores it for weekly items: they count seven days from the
  start date. _Rejected:_ a day-of-month question for something weekly. _Reopen when:_ people want a
  weekly item on another weekday than the one it starts on.
- **A new bill is always active.** The old dialog could create it paused. _Rejected:_ an "Active"
  switch on a form that adds; pause it from the recurring tab. _Reopen when:_ people create paused bills.
- **Income goes only to "My wallet" and cannot repeat.** The API has neither group income nor
  recurring income. _Reopen when:_ it does.
- **An edit that leaves the amount and the split alone sends the stored split.** _Rejected:_
  recomputing it, which moves cents or changes shares when people joined since. _Reopen when:_ the
  server computes splits.
- **Choosing "Equal parts" checks everyone again, and there is no "select all" switch.** _Rejected:_
  the old form's switch, which the design drops. _Reopen when:_ large groups need to start from
  nobody.
- **The summary link is made when someone copies it.** _Rejected:_ making it on opening the sheet,
  which publishes a summary nobody asked for. _Reopen when:_ sharing moves to its own screen.
- **The wallet shows each currency on its own.** _Rejected:_ one total, which adds soles to
  dollars. _Reopen when:_ the app converts currencies.
- **The wallet lists the whole month, with no pages.** _Rejected:_ "Load more", which could hide a
  new entry among others of the same day. _Reopen when:_ a month has too many entries to scroll.
- **"Paid" takes one tap and the card's amount.** "Change amount" sets another one first, and "Undo"
  takes it back. _Rejected:_ the old dialog with amount and note. _Reopen when:_ people pay the
  wrong amount.
- **On a phone the wallet has its own "Add" button in the header.** _Rejected:_ the old floating
  button. _Reopen when:_ phone navigation is designed.
- **The recurring tab has no "Coming in" section.** The server does not show recurring income that
  has not been received. _Rejected:_ placeholder figures. _Reopen when:_ it does.
- **Paused bills stay in the list, marked "Paused".** The name search and the "Show inactive" toggle
  are gone. _Rejected:_ hiding them, which the design drops. _Reopen when:_ people have too many
  bills to scan.
- **The edit sheet has no "from when" choice and no frequency.** `updateBill` only rewrites the bill,
  and wallet bills are monthly; the sheet says what the change reaches instead. _Rejected:_ controls
  the server cannot honour. _Reopen when:_ the endpoint takes an effective month.
- **The wallet's header is the same width on both tabs.** On a phone the tabs sit above the month
  stepper. _Rejected:_ the design's stepper above the tabs, which moves them between tabs.
  _Reopen when:_ the recurring tab has a month too.

- **The Inbox is composed in the browser; only its badge is counted on the server.** The badge is on
  every signed-in screen, so it must not cost a request per group. _Rejected:_ building the badge
  from the Inbox's own requests, and an endpoint for the whole Inbox. _Reopen when:_ the screen's
  N + 5 requests are slow or costly.
- **Every finished mutation refreshes the badge.** One `MutationCache` handler, at the price of one
  small request after a change that did not affect the number. _Rejected:_ each mutation naming the
  count, which the next one added would forget.
- **The group list keeps its two single figures and adds the per-currency ones.** The mobile app
  and web read `userBalancesByCurrency`; `userBalance` and `totalExpenses`, which count only the
  group's currency, stay for installed mobile versions. _Reopen when:_ no installed version reads
  them.
- **Notifications have no read marker of their own.** The unread dot, marking one read and "Mark all
  read" are gone; opening the Inbox reads them all. The bell and its count are gone too, and the
  sidebar badge counts what needs an answer instead. _Reopen when:_ people lose track of what is new.
- **A bill of next month is listed but not paid from the Inbox.** The server creates a month's entries
  only for the current month, so the row links to the recurring tab. _Reopen when:_ the dashboard
  gives entries by due date.
- **A friend request shows the requester's email.** The design says which groups you share, which
  the API does not return. _Reopen when:_ it does.
- **Join requests are not listed.** The API neither notifies nor exposes them.

- **Web components come from the @niway registry, in StyleX, with no Tailwind.**
  [ADR 0003](../../apps/documentation/src/content/docs/architecture/decisions/0003-niway-registry-for-web-ui.mdx)
  has the reasons and the alternatives.
- **Tailwind's preflight stays, as our own `reset.css`.** Every screen was drawn against those browser
  defaults. _Rejected:_ a smaller reset, which moves spacing on screens nobody redesigned.
  _Reopen when:_ the screens are redrawn.

## Gotchas

- A group share carries no group name, and its date is the moment the expense was written; a picked
  day is midnight UTC. Read the first in local time and the second in UTC.
- Bill entries are created when the month asked for is the current one in any time zone. The month
  filter still cuts at UTC midnight.
- A bill gets no entry for a month before it was created. `createdAt` is UTC and the server does not
  know the person's time zone, so around a month change it could be either month. For the month the
  person is in, the earlier one is believed, so a bill added on the evening of the 31st is not lost.
  For a month before it, which needs the caller to say which month they are in (`currentMonth` on
  the dashboard, `today` on the pending count), the later one is believed, so a bill added in the
  first hours of the 1st is not overdue in the month before. A caller that does not say, as the
  mobile app does not, gets the first rule for every month: a bill added in the first 12 hours (UTC)
  of a month can still get an entry in the month before there. The web's server render does not know
  either, so it leaves an earlier month in the address to the browser.
- One bill has at most one entry per month (a unique index). The wallet and the pending count ask at
  the same time, so `ensureMonthlyBillEntries` carries on when the other request wrote it first.
- The wallet's recurring entries are bills when money goes out and recurring income when it comes
  in. The web does not show recurring income that has not been received (`expectedIncome`).
- `updateBill` gives an unpaid bill of the current month the new amount, unless that month has its
  own amount. A new day applies from next month. This month's entry keeps its currency, so after a
  currency change it shows the new number in the old currency; the sheet warns. A skipped month
  behaves the same way if it is included again, and the sheet says so.
- A month's own amount that equals the bill's amount cannot be told apart from no own amount: the
  dashboard card carries only the two figures. The sheet then says a new amount applies to this
  month too, which is wrong in that case.
- The edit sheet takes one change at a time: save, skip or include, pause or resume, and delete hold
  each other while one is on its way (`useIsMutating` on the bill's and the month entry's ids). Held
  buttons use `aria-disabled`, since `disabled` drops the keyboard.
- A new mutation that changes bills or group recurring items must invalidate `orpc.wallet.key()`,
  which the recurring tab reads both from.
- Pausing a bill keeps this month's entry. `deleteBill` also removes the bill's month entries and
  pending movements, so a paid card leaves "Bills this month"; paid movements stay.
- `getGroupRecurring` returns no billing day, so a group share shows how often it repeats.
- A control that removes its own row needs somewhere to send the keyboard: `keep-focus.ts`, or the
  sheet's `finalFocus` when the row was behind the sheet.
- A CSS rule outside a layer beats every StyleX style. Global rules go in `@layer reset`.
- A file outside the `include` globs of `postcss.config.cjs` renders unstyled while build and
  type-check stay green.
- The reset (`web-ui/src/lib/reset.css`) removes margins, list markers and button and input looks.
  A screen that wants them sets them.
- Mounting a second `Toaster` shows every toast twice.
- A new mutation that changes groups or balances must invalidate `groupKeys.all`, or the sidebar
  shows old numbers for up to 30 seconds. The Inbox badge needs nothing: any `useMutation` on the
  app's query client refreshes it. A write made outside `useMutation` would not.
- What counts as "Your turn now" is written twice: `buildInbox` for the screen and
  `getPendingCount` for the badge. Change both.
- The `_authenticated` loader runs on entering the layout, not between signed-in screens.
- End-to-end specs find the people sheet by its `people-panel` test id, and a person by their row:
  the "added" toast repeats the name.
- The server removes a member who still has a balance, so the group's numbers can stop adding up. The
  sheet warns; it does not block.
- Saving invitation limits replaces both, and the server counts the expiry in whole days from the
  save. Saving only max uses can push the expiry up to a day later; the form shows the resulting
  date.
- The invitation row still offers to copy a link that has expired or run out of uses.
- `t()` accepts any string: the generated types augment `IntlMessages`, which use-intl 4 ignores.
  Check keys built in code against `MessageKey` from `@rakoi/i18n`.
- Updating the summary keeps the same link: `generateShareSummary` reuses the slug.
- The server stores the splits the client sends and allows their sum to be one smallest unit off.
  Equal parts give the leftover to the first people in the list: you first, then by name. The API
  returns members in the order they joined; the form sorts them its own way.
- A new expense takes the group's currency and an edited one keeps its own unless the API client
  sends `currencyCode`; the web form still sends none. Some currencies have no minor unit: convert
  with the currency's exponent, never by 100.
- A new expense cannot be saved while the group is being refetched, so a person added a moment ago
  is not left out of the split.
- End-to-end specs find the add sheet by its `add-sheet` test id. Its people are listed by short
  name.
- jsdom throws when it validates a `type="number"` field, so the invitation form validates itself
  (`noValidate`).
- Expenses carry their own currency. Never add amounts of two currencies; the card, the totals and
  the sentences are computed per currency.
- The server leaves zero balances out of `balancesByCurrency`: a missing entry means zero. Legacy
  fields (`memberBreakdown`, `simplifiedDebts`, `totalExpenses` and `userBalance`) count only the
  group's currency, and a payment reduces a debt only in its settlement's currency (NULL means the
  group's). The group list carries `userBalancesByCurrency` and `totalExpensesByCurrency`; the
  group detail carries `balancesByCurrency` and `totalExpensesByCurrency`; the sidebar shows one
  line per currency and counts a group as settled only when every currency is zero. The share page
  renders totals, member balances and debts per currency from the snapshot's optional fields and
  falls back to the legacy fields for old snapshots.
- The server renders in UTC. Format a date shown on a server-rendered screen with `LocalDay`, or
  hydration fails for people in other time zones.
- The server books a payment on the newest open settlement of the pair in that currency and refuses
  more than what is left on it, even when the pair now owes more. The record sheet caps the amount
  and says so.
- The record sheet reads its debt from the latest data, so a refused payment can be retried with the
  new limit. It never replaces an amount the person typed.
- The server refuses with English messages and no stable codes. `settle-up/error-key.ts` matches
  their text to show a translated one; rewording a server message falls back to the generic toast.
- A payment to someone without an account waits until that person joins and claims their place:
  only the creditor can confirm it.
- A payment has no currency of its own: it takes its settlement's `fromCurrency`, and an empty one
  means the group's currency.
- The server writes "Payment confirmed" and "payment disputed" titles in the debt's currency
  (`formatMoneyForNotification`), using the settlement's `fromCurrency` or the group's currency
  when it is empty; the reminder uses the debt's. Rows written before that fix say "S/" whatever
  the currency, so the Inbox still rebuilds them from the payment.
- `GroupSummary.userBalance` counts only the group's currency and can be zero while debts in another
  currency are open, so the Inbox fetches the balances of every group, not only those with a balance.
- A payment waiting for confirmation has no notification. It is only in
  `getBalances().settlements[].payments[]`, and it cannot be undone once confirmed.
- TanStack Query puts a failed query with no data back to "pending" when it is asked again. Use
  `isFetched` to tell the first load from a retry.
- The API does not tell the web which recurring item created an expense, so rows cannot be marked as
  repeating. A billing period records it, for periods created since the daily job exists.
- A day past 28 chosen for a wallet bill stays in the form while it points at a group, which gets 28. The bill itself falls on the last day of shorter months.
- A group recurring item is added by the daily 09:00 UTC job on its due date, so one created today
  and due today appears at the next run. "Generate now" creates the next one early.
- A recurring item has one payer, and the server accepts it from group admins only. The sheet
  disables repeating and says why in both cases.
- An equal split omits `memberIds` when everyone takes part, so people who join later are included.
- Send a chosen day as `new Date("YYYY-MM-DD")` of the user's local day. `toISOString()` of now is
  already tomorrow on an evening in Lima.
- Around the end of a month, `/wallet` without `month` in the address is server-rendered with the
  UTC month and switches to the local one after hydration. A spec must wait for the local month
  before reading it, and a stub must file a bill's ledger row under its due date, as the server does.
- `vite build` does not report a missing import. Run `tsc` before trusting a green build.
