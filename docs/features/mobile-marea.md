---
title: Mobile app on the Marea design
description: How the Expo app draws the Marea design, which rules every screen follows, and where the app departs from the canvas
lastVerified: 2026-12-31
paths:
  - apps/mobile/app
  - apps/mobile/components/marea
  - apps/mobile/constants/marea.ts
  - apps/mobile/features
  - apps/mobile/lib
---

## What it does

The mobile app lets a person split expenses, settle debts, invite people, keep a personal wallet and
answer what happened in their groups. Every screen follows the "Mobile: Marea" canvas, in light and
dark. The copy is Spanish and English; the code is English.

## How it works

1. `constants/marea.ts` holds the colours of both themes and the Geist weights. Screens read them
   with `useMarea()`; no screen writes a colour of its own.
2. `components/marea/` holds the building blocks: `Screen` with a fixed footer or a floating `Fab`,
   the cyan `NumberCard`, `Row`, `BarRow`, `Field`, `Sheet` and the tab bar.
3. The tabs are Inicio, Billetera, Grupos and Ajustes. The bell in Inicio opens Actividad as a
   pushed screen; the Inicio tab shows a dot while there are unread notifications or something in
   "Te toca ahora". Grupos filters its list by name, ignoring accents and case.
4. The theme and the language follow the phone unless the person picks one in Ajustes; both
   choices are stored on the device.
5. Screens hold layout and calls. Amounts, splits, names, dates and copy are computed in `lib/` and
   `features/*/*.ts`, and that is what the tests cover.
6. Actividad merges three sources: stored notifications, payments that wait for the person's answer,
   and expenses taken from the balances of each group.
7. A payment the debtor registers stays pending until the creditor answers "Sí, me llegó" or
   "No me llegó". The payment sheet starts from the debt minus what is pending.
8. Only admins see "Generar otro código" and can remove people who have an account; the rest of the
   group can remove people without one who have no expenses yet. The app does not know who has
   expenses, so it explains the rule when the API refuses (`features/groups/permissions.ts`).
9. Amount fields take a comma or a dot as the decimal separator and show a dot (`typedAmount` in
   `lib/format.ts`), because Spanish keyboards only have the comma.
10. The wallet API serves the app's month view: paid bills with their ledger entry (so a payment can
    be undone), totals per currency, a bill that is created already paid in one request
    (`createBill.paidOn`) and the person's share of group recurrences (`/wallet/group-recurring`).
11. Every visible string, accessibility label and form error lives in `i18n/{es,en}.ts`; a test
    fails when a `.tsx` under `app/`, `components/` or `features/` holds a string with Spanish
    accents or `¿¡` (`i18n/source-copy.test.ts`). Pure helpers take the catalog (`t`) as an argument.
12. Agregar is a full screen opened from the floating button of Inicio and Billetera; its route
    accepts `type`, `groupId` and `repeat=month` so the Fijos screen, which comes in a later step,
    can open it repeating. For a wallet entry
    or income it asks for currency (PEN, USD, EUR and, under "Otra moneda", MXN, COP, BRL, ARS and
    GBP), a date (today, yesterday or a day of this or last month in a JS-only sheet) and a category
    from the ledger constants (`EXPENSE_CATEGORIES` without `group_expense`, or `INCOME_CATEGORIES`).
    "Cada mes" is offered only for wallet expenses and creates the recurring bill already paid in
    one request (`createBill` with `dueDayOfMonth` and `paidOn`). A group expense hides date,
    category and repeat; its even split is computed by the server, and "Pagaste tú" and "Reparto"
    open `new-expense` with the amount and description prefilled. Saving returns to where the
    person opened Agregar. All supported currencies format through `CURRENCY_EXPONENT`; USD shows
    as `US$`.
13. Inicio has two lists built from data the app already loads (`features/home/todo.ts`): "Te toca
    ahora" with payments waiting for your answer (their row opens Actividad), bills overdue or due
    within three days from the current and previous month dashboards (skipped bills and cards with
    no ledger entry are left out) and pending friend requests; "Sin apuro" with debts you owe
    (payment sheet, or "a payment is waiting" when nothing is left to pay) and debts owed to you
    ("Recordar", which subtracts payments already submitted; a debt covered by them leaves only the
    confirm row, and people without an account get no button and the row opens the group accounts).
    The payment sheet reads the live debt from the loaded data and closes if it is gone. If one
    source fails the rest still show and a notice says something is missing. A handled row stays in
    place as "Listo" until the screen reloads, refreshes or loses focus; only bills offer "Deshacer".
14. Billetera is scoped to one month. The header steps back and forward, stops at the current
    month going forward and keeps the month on screen until the next one loads. The card reads
    `totalsByCurrency`: the main currency carries the net, in and out figures, and each other
    currency gets one line of its own. "Cuentas del mes" shows paid over countable bills (skipped
    bills stay out of the total) with a progress bar; rows put unpaid bills first, then bills
    paid today, then skipped bills, and only paid and skipped rows are undone from there. It hides
    itself when the month has no bills and nothing skipped. Movimientos filters by Todo, Entró and
    Salió, with its own empty copy for each filter.
15. The "Este mes | Fijos" switcher opens Fijos, which has no month navigator. Its card "Tus fijos
    al mes" adds active bills and the person's share of group recurrences, normalising each
    non-monthly share to a month with integer rounding, and puts one currency on the card with a
    line for each other currency. Bills come from `/wallet/bills` with their switch; a switch
    moves before the server answers and returns on error, and a caption says that turning a bill
    off does not remove this month's bill. Group shares come from `/wallet/group-recurring` and
    link to the group; a non-monthly share shows its frequency. The floating button opens Agregar
    with `repeat=month`, and closing it returns to Fijos.
16. Ajustes stores the currency the person uses on the device, soles by default: PEN, USD and EUR
    in the list, and MXN, COP, BRL, ARS and GBP under "Otra moneda". It shows a sample amount and
    says the choice applies to the wallet and totals while each group keeps its own. Agregar starts
    with that currency unless the person picks another in its sheet; a wallet entry waits for the
    stored value before saving when nobody picked one. Inicio, Billetera and Fijos convert their
    totals with `/rates/latest` through the USD pivot (`features/rates/convert-totals.ts`). When a
    needed rate is missing they convert nothing and show the preferred currency on the card when
    it has an amount; otherwise the card takes the first currency with an amount in that screen's
    order (Inicio: most groups first; Billetera: most movement first; Fijos: highest monthly total
    first), with one line per other currency. With no amount anywhere the card shows zero in the
    preferred currency. When converted they note the rate date. Rows always keep their original
    currency.

## Decisions

- **Cyan is the number card and the floating main action.** The card's text is always `ink`, in both
  themes, because the card does not change colour; form screens keep the quiet bottom button.
  _Rejected:_ only the card in cyan, which left the main action harder to find. _Reopen when:_ the
  canvas gives the floating button another colour.
- **Styles are plain `StyleSheet` with tokens.** _Rejected:_ sharing the web components, which are
  DOM only, and adding a styling library for one app. _Reopen when:_ a second native app appears.
- **"En qué se fue" shows one bar per expense.** The canvas groups by category and the API has no
  expense category. _Rejected:_ guessing a category from the description. _Reopen when:_ expenses
  get a category.
- **A group expense has no date row, in Agregar or Nuevo gasto.** The API only stores when the
  expense was created; the wallet entry date is a ledger field. _Rejected:_ a control that saves
  nothing. _Reopen when:_ the API accepts an expense date.
- **Currency preference lives on the device and drives the default currency of Agregar and the
  currency of the totals in Inicio, Billetera and Fijos.** Totals convert with `/rates/latest`
  through the USD pivot only when every needed rate exists; when one is missing, nothing converts
  and the preferred currency stays on the card when it has an amount; otherwise the first currency
  with an amount in the screen's own order takes the card (most groups on Inicio, most movement on
  Billetera, highest monthly total on Fijos), with one line per other currency. With no amount
  anywhere the card shows zero in the preferred currency. Amounts of different currencies are never
  added, each converted figure is rounded once from its original amount, and rows keep their
  original currency. A stored value that is no longer offered falls back to soles.
  _Rejected:_ keeping the most-used or most-active currency on the card, which ignored the
  person's choice, and converting only the currencies that have a rate, which would mix converted
  and unconverted figures. _Reopen when:_ the API converts currencies or stores the preference for
  a person across devices.
- **Billetera counts skipped bills out of the month's progress and hides "Cuentas del mes" when
  there is nothing to show.** Skipped bills still appear as rows so they can be brought back;
  with no countable bills the section shows no "0 de 0" bar. _Rejected:_ counting skipped bills
  as unpaid, which would make the month look unfinished. _Reopen when:_ skipping removes the bill
  entry from the dashboard instead of marking it skipped.
- **Actividad says who paid, not who added an expense.** The API returns the payer only.
  _Reopen when:_ expenses expose their author.
- **A payment stops at the open settlement of the pair.** When new expenses raise a debt, the API
  keeps booking payments against the settlement opened for the old amount and rejects more. The
  sheet offers that amount and says the rest comes after (`payableForDebt`). _Rejected:_ offering
  the whole debt, which always fails. _Reopen when:_ the API raises the open settlement.
- **Exact amounts must match the total to the céntimo.** _Rejected:_ the ±1 tolerance of the shared
  engine, which would save an expense the screen says is incomplete. _Reopen when:_ people report
  splits like 33.33 × 3 that they cannot close.
- **Anything that cannot be undone asks first in a sheet:** deleting an expense, removing a member,
  replacing the invite code and disputing a payment. _Rejected:_ the native alert, which ignores the
  theme. _Reopen when:_ the app gets an undo.
- **Agregar and Ajustes offer only two-decimal currencies and leave JPY and CLP out.** The web
  divides every wallet amount by 100, so those currencies would show and save the wrong figure.
  _Rejected:_ offering every supported currency before the web reads `CURRENCY_EXPONENT`. _Reopen
  when:_ the web formats wallet amounts by exponent.
- **A group expense saved from Agregar is always an even split computed by the server.** Changing
  who paid or the split opens the existing new-expense screen with amount and description prefilled;
  Agregar has no second split editor. _Rejected:_ duplicating the split controls in Agregar.
  _Reopen when:_ Agregar needs custom splits inside itself.
- **The date sheet of Agregar is built in JS: today, yesterday, and the days of this and last
  month.** No native date picker module is added, so installed builds do not need a rebuild.
  _Rejected:_ a native picker dependency and an unbounded calendar. _Reopen when:_ entries need
  older dates or the app already ships a native picker.
- **Agregar hides "Cada mes" for income and for groups.** Recurring income needs its own
  confirmation and ships later; nothing posts group recurrences automatically, so the API has no
  weekly or group repeat. _Rejected:_ controls that save nothing. _Reopen when:_ those API
  features exist.
- **Fijos rounds each non-monthly share to a month on its own and shows the share as charged,
  with its frequency.** Weekly shares use ×52/12, biweekly ×26/12 and yearly ÷12. _Rejected:_
  adding unrounded shares and rounding the total once, which would not match the rows. _Reopen
  when:_ the API returns monthly equivalents or stores a different recurrence set.
- **Fijos waits for recurring income before showing "Te queda libre al mes".** Without recurring
  income the remainder would only be a negative figure. _Rejected:_ showing fixed costs minus
  zero income. _Reopen when:_ recurring income lands in step 10.

- **A bill created as paid is written in one transaction.** A half-created bill would leave a
  payment without its movement. _Rejected:_ separate create and confirm requests from the app.
  _Reopen when:_ the database driver changes.
- **Language follows the phone unless the person picks one in Ajustes, and the choice stays on the
  device.** The catalogs live in `apps/mobile/i18n`, typed against Spanish, so adding a key to one
  language without the other fails the type check and the parity test. _Rejected:_ a translation
  library for two languages, and sharing `packages/i18n` while the web stack reworks it. _Reopen
  when:_ a third language needs plural rules or the web and mobile catalogs are unified.
- **The current month is accepted for any timezone.** In Peru the last evening of a month is already
  the next month in UTC, and the month's bills would not be created. _Rejected:_ sending the
  device's timezone. _Reopen when:_ the API stores a timezone per person.
- **Inicio builds its lists from the sources the rest of the app already loads** (group balances,
  pending friend requests, the current and previous month wallet dashboards) instead of a server
  inbox endpoint. _Rejected:_ a new server inbox endpoint for two lists the app can derive.
  _Reopen when:_ the API has a server inbox with state the app cannot derive.
- **Only bills can be undone from Inicio, and a handled row stays until reload or blur.** A paid
  bill can be unconfirmed (`POST /wallet/bill-entries/{ledgerEntryId}/unconfirm`); confirming a
  payment or accepting a friend has no undo in the API. _Rejected:_ an "Deshacer" that pretends
  to revert irreversible actions. _Reopen when:_ payments or friend requests become reversible.
- **"Recordar" sends the remainder and currency of the debt and treats HTTP 429 as "Ya le recordaste hoy".**
  Submitted-but-unconfirmed payments reduce what is owed to you, as they do for what you owe, and a
  debt fully covered hides its "Recordar" row because the confirm row already shows it. `apiFetch`
  errors carry the HTTP status so the screen can say why it refused. _Rejected:_ a second wording
  without the status, which looked like a network failure. _Reopen when:_ the API allows more than
  one reminder a day.

## Gotchas

- `lib/format.ts` reads decimals from `CURRENCY_EXPONENT` and keeps its own symbol table; the
  shared `CURRENCY_INFO` only has PEN and USD. USD displays as `US$`.
- `/rates/latest` returns USD→X rows with no USD→USD row, so every pair goes through the USD pivot
  with `deriveCrossRate`. Nothing writes exchange rates today, so the unconverted layout (preferred
  currency on the card and one line per other currency) is the one people see.
- Wallet create entry and create bill accept any currency string, but updating an entry and
  payment or reminder inputs use `z.enum(CURRENCY_VALUES)` (PEN, USD only). The mobile app never
  sends the preferred currency to those inputs; reminders and payments keep the group's currency.
- Agregar's monthly repeat relies on the API creating the bill, its bill entry, ledger entry and
  confirmation in one transaction, so retrying a failed request cannot leave half a bill.
- The wallet dashboard is scoped to one month, so Inicio reads the current and previous month to
  keep an unpaid bill visible after the 1st. Next-month bills have no ledger entry yet because the
  API creates entries only for the current month; they show up once that month begins.
- Turning a recurring bill off only stops future bills; this month's dashboard still carries its
  bill, so Fijos explains that with a short caption between the card and the first bill row.
- "Agregar gasto" stays off while the group is being refetched, and a member who arrives meanwhile
  joins the even split. Without both, an expense saved right after adding someone left them out.
- A payment to someone without an account stays pending until that person joins the group and claims
  their place; the payment sheet says so.
- Lucide draws `Users` differently from the canvas since its 1.x versions; use `People` from
  `components/marea/icon.tsx`.
- Colours of the web export can stay light in dark mode until something changes the theme: the HTML
  is rendered ahead of time. The phone apps have no such step.
- The API stores notification titles in English. `features/notifications/copy.ts` rewrites the ones
  it knows; a new type shows its English title until it is added there.
- `expo-clipboard` and `react-native-svg` are native modules: an installed build from before them
  has to be rebuilt.
