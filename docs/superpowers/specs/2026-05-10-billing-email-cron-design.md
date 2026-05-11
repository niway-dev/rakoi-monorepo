# Billing Email Notifications + Cron Design

## Overview

Replace on-demand bill entry generation with a scheduled cron job that generates entries on the 1st of each month and sends three email notifications per month to users with active recurring bills. A new `@rakoi/infra-email` package provides a swappable email provider abstraction starting with Resend.

---

## Requirements

- Cron runs daily at 9am UTC in `rakoi-api`
- Day 1: generate entries for all users with active bills + send beginning-of-month email
- Day 15: send mid-month reminder — only if user has pending bills
- Day `lastDayOfMonth - 3`: send end-of-month reminder — only if user has pending bills
- `getDashboard` on-demand entry generation is guarded to current month only (fixes retroactive generation bug)
- Email sent from `notification@rakoi.app` via Resend
- No opt-in/opt-out for now — all users with active bills receive emails
- Only send to users with verified email addresses (`emailVerified = true`)

---

## Package: `@rakoi/infra-email`

### Location

`packages/infra-email/`

### Structure

```
packages/infra-email/
  src/
    providers/
      email-provider.interface.ts
      resend.provider.ts
    templates/
      billing-beginning.ts
      billing-mid-month.ts
      billing-end-month.ts
    index.ts
  package.json
  tsconfig.json
```

### `package.json`

Follows the `@rakoi/infra-cloudflare` pattern exactly:

```json
{
  "name": "@rakoi/infra-email",
  "type": "module",
  "main": "./dist/index.mjs",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.mts",
  "exports": {
    ".": "./src/index.ts",
    "./package.json": "./package.json"
  },
  "publishConfig": {
    "exports": {
      ".": "./dist/index.mjs",
      "./package.json": "./package.json"
    }
  },
  "scripts": {
    "build": "tsdown",
    "check-types": "tsc -b",
    "clean": "rm -rf dist"
  },
  "devDependencies": {
    "@rakoi/config": "workspace:*",
    "tsdown": "catalog:",
    "typescript": "catalog:"
  }
}
```

### Provider interface

```typescript
// src/providers/email-provider.interface.ts
export interface EmailMessage {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
}

export interface IEmailProvider {
  send(message: EmailMessage): Promise<void>;
}
```

### Resend provider

Uses Resend REST API directly via `fetch` — no SDK, Cloudflare Workers compatible:

```
POST https://api.resend.com/emails
Authorization: Bearer {RESEND_API_KEY}
Content-Type: application/json
Body: { from, to, subject, html, text }
```

Throws on non-2xx response with the error body message.

### Templates

Three TypeScript functions, each returning `{ subject: string; html: string; text: string }`.

**`billing-beginning.ts`**

Input:

```typescript
{
  userName: string;
  month: string;         // "May 2026"
  bills: {
    name: string;
    amount: number;      // centimos
    currency: string;
    dueDay: number;      // day of month
  }[];
  totalAmount: number;   // centimos
  currency: string;
}
```

Subject: `"Your bills for {month} — {currency} {totalFormatted}"`

Body: greeting + table of bills (name, due day, amount) + CTA "View in Rakoi" linking to `{APP_URL}/wallet`.

**`billing-mid-month.ts`**

Input:

```typescript
{
  userName: string;
  month: string;
  pendingBills: {
    name: string;
    amount: number;
    currency: string;
    dueDay: number;
  }[];
  paidCount: number;
}
```

Subject: `"{pendingCount} bill(s) still pending in {month}"`

Body: shows remaining pending bills + how many are already paid.

**`billing-end-month.ts`**

Input:

```typescript
{
  userName: string;
  month: string;
  pendingBills: {
    name: string;
    amount: number;
    currency: string;
    dueDay: number;
  }[];
  daysLeft: number;
}
```

Subject: `"Don't forget — {pendingCount} bill(s) due in {daysLeft} days"`

Body: list of unpaid bills + urgency note.

### `index.ts` exports

```typescript
export type { IEmailProvider, EmailMessage } from "./providers/email-provider.interface";
export { ResendEmailProvider } from "./providers/resend.provider";
export { billingBeginningEmail } from "./templates/billing-beginning";
export { billingMidMonthEmail } from "./templates/billing-mid-month";
export { billingEndMonthEmail } from "./templates/billing-end-month";
```

---

## Changes to `rakoi-api`

### `wrangler.toml`

```toml
[triggers]
crons = ["0 9 * * *"]

[vars]
RESEND_FROM_EMAIL = "notification@rakoi.app"
APP_URL = "https://rakoi.app"
```

`RESEND_API_KEY` is added as a Wrangler secret (not in the file).

### `packages/infra-env/src/rakoi-api-server.ts`

Add to `rakoiApiServerEnvSchema`:

```typescript
RESEND_API_KEY: z.string().min(1),
RESEND_FROM_EMAIL: z.string().min(1),
APP_URL: z.url(),
```

### `src/index.ts`

Change the default export from the Hono `app` to a Worker object:

```typescript
import { handleScheduled } from "./cron/billing-cron";

export default {
  fetch: app.fetch,
  scheduled: handleScheduled,
};
```

### `src/cron/billing-cron.ts`

New file. The scheduled handler uses `process.env` via the existing `env` import — same as the rest of `rakoi-api` (no custom `CloudflareEnv` type needed):

```typescript
export async function handleScheduled(
  event: ScheduledEvent,
  _env: unknown,
  _ctx: ExecutionContext,
): Promise<void>
```

Logic:

1. Compute `today` (day of month), `currentMonth` (`"YYYY-MM"`), `lastDay` (last day of month)
2. Instantiate `db`, `billRepo`, `emailProvider` using existing `env` import
3. Dispatch:

```
if today === 1  → generateAndNotifyBeginning(month)
if today === 15 → notifyMidMonth(month)
if today === lastDay - 3 → notifyEndOfMonth(month, daysLeft=3)
```

Each function:

- Queries `findAllActiveUserIds()` from `RecurringBillRepository`
- Batch-fetches all user records (`name`, `email`, `emailVerified`) via `SELECT ... FROM user WHERE id IN (userIds)` — not N+1
- Skips users where `emailVerified === false`
- Fetches relevant bill data per user
- Renders template → sends email via `ResendEmailProvider`

Errors per user are caught and logged individually — one failure never blocks the rest.

### New repo method: `RecurringBillRepository.findAllActiveUserIds()`

```typescript
async findAllActiveUserIds(): Promise<string[]>
```

Query: `SELECT DISTINCT user_id FROM recurring_bill WHERE active = true AND deleted_at IS NULL`

Added to `IRecurringBillRepository` domain interface and the mock.

### `getDashboard` handler guard

```typescript
if (month === currentMonth()) {
  await run(ensureMonthlyBillEntries(userId, month).pipe(...)).catch(...)
}
```

Past months no longer generate retroactive entries.

---

## Data Flow

```
Cloudflare Cron (9am UTC daily)
  → handleScheduled
      → day 1:        ensureMonthlyBillEntries (all users) + billingBeginningEmail
      → day 15:       billingMidMonthEmail (users with pending bills only)
      → day lastDay-3: billingEndMonthEmail (users with pending bills only)

User opens wallet dashboard
  → getDashboard
      → if month == currentMonth: ensureMonthlyBillEntries (fallback for mid-month adds)
      → if month != currentMonth: skip (no retroactive generation)
```

---

## Error Handling

- Per-user errors in the cron are caught and logged via `logError` — never block the loop
- Resend API non-2xx → throws with error message → caught per-user
- If `findAllActiveUserIds` fails → log + exit cron (don't partially process)
- `getDashboard` guard change is non-breaking — on-demand still works for current month

---

## Testing

**`ResendEmailProvider`:**

- Throws on non-2xx response
- Calls correct Resend endpoint with correct Authorization header

**Templates (unit):**

- `billingBeginningEmail` — correct subject with formatted total, all bills in HTML
- `billingMidMonthEmail` — correct subject with pending count, shows paid count
- `billingEndMonthEmail` — correct subject with days left, lists unpaid bills

**`findAllActiveUserIds`:**

- Returns only users with active, non-deleted bills
- Deduplicates (DISTINCT)

**`handleScheduled` (unit, mocked):**

- Day 1: calls `ensureMonthlyBillEntries` + sends beginning email for each user
- Day 15: sends mid-month only to users with pending bills, skips users with all paid
- Day 28 (last-3): sends end-of-month only to users with pending bills
- Skips users with `emailVerified = false`
- One user failure does not stop others

**`getDashboard` guard:**

- Current month: `ensureMonthlyBillEntries` called
- Past month: `ensureMonthlyBillEntries` NOT called

---

## Out of Scope

- User opt-in/opt-out preferences
- Unsubscribe links
- Email open/click tracking
- Push notifications
- Weekly or daily bill frequency (separate feature)
- Retry logic for failed emails
