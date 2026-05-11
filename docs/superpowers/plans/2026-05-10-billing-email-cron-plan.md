# Billing Email Cron Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a scheduled Cloudflare Cron that generates monthly bill entries on day 1 and sends 3 email notifications per month (beginning / mid / end) to users with active recurring bills via Resend, plus guard `getDashboard` against retroactive entry generation for past months.

**Architecture:** A new `@rakoi/infra-email` package exposes `IEmailProvider` + `ResendEmailProvider` (fetch-based, no SDK) and 3 template functions. A new `src/cron/billing-cron.ts` in `rakoi-api` exports a pure `runBillingCron(deps)` function (all dependencies injected for testability) and a `handleScheduled` adapter that wires real deps. The Hono `index.ts` default export changes from `app` to `{ fetch: app.fetch, scheduled: handleScheduled }`.

**Tech Stack:** TypeScript · tsdown · Vitest · Cloudflare Workers Cron Triggers · Resend REST API · Drizzle ORM · Effect

---

## File Structure

### New files

| File                                                                   | Responsibility                           |
| ---------------------------------------------------------------------- | ---------------------------------------- |
| `packages/infra-email/package.json`                                    | Package manifest, tsdown build           |
| `packages/infra-email/tsconfig.json`                                   | Extends @rakoi/config/tsconfig.base.json |
| `packages/infra-email/vitest.config.ts`                                | Test runner config                       |
| `packages/infra-email/src/providers/email-provider.interface.ts`       | `IEmailProvider` + `EmailMessage` types  |
| `packages/infra-email/src/providers/resend.provider.ts`                | `ResendEmailProvider` via native fetch   |
| `packages/infra-email/src/templates/billing-beginning.ts`              | Day-1 email template                     |
| `packages/infra-email/src/templates/billing-mid-month.ts`              | Day-15 email template                    |
| `packages/infra-email/src/templates/billing-end-month.ts`              | End-of-month email template              |
| `packages/infra-email/src/index.ts`                                    | Public exports                           |
| `packages/infra-email/src/__tests__/providers/resend.provider.test.ts` | Provider tests                           |
| `packages/infra-email/src/__tests__/templates/templates.test.ts`       | Template unit tests                      |
| `apps/rakoi-api/src/cron/billing-cron.ts`                              | `runBillingCron` + `handleScheduled`     |
| `apps/rakoi-api/src/cron/__tests__/billing-cron.test.ts`               | Cron handler unit tests                  |

### Modified files

| File                                                                | Change                                                    |
| ------------------------------------------------------------------- | --------------------------------------------------------- |
| `vitest.workspace.ts`                                               | Add `"packages/infra-email"`                              |
| `packages/domain/src/repositories/recurring-bill.repository.ts`     | Add `findAllActiveUserIds()` to interface                 |
| `packages/application/src/__tests__/mocks/repos.ts`                 | Add `findAllActiveUserIds: vi.fn()` to mock               |
| `packages/infra-db/src/repositories/recurring-bill.repository.ts`   | Implement `findAllActiveUserIds()`                        |
| `packages/infra-env/src/rakoi-api-server.ts`                        | Add `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_URL`      |
| `apps/rakoi-api/wrangler.jsonc`                                     | Add `triggers.crons` + `vars`                             |
| `apps/rakoi-api/package.json`                                       | Add `@rakoi/infra-email: workspace:*` dependency          |
| `apps/rakoi-api/src/modules/wallet/wallet.router.ts`                | Guard `getDashboard` with `if (month === currentMonth())` |
| `apps/rakoi-api/src/modules/wallet/__tests__/wallet.router.test.ts` | Add `getDashboard` guard tests                            |
| `apps/rakoi-api/src/index.ts`                                       | Change default export to `{ fetch, scheduled }`           |

---

## Task 1: Scaffold `@rakoi/infra-email`

**Files:**

- Create: `packages/infra-email/package.json`
- Create: `packages/infra-email/tsconfig.json`
- Create: `packages/infra-email/vitest.config.ts`
- Create: `packages/infra-email/src/providers/email-provider.interface.ts`
- Create: `packages/infra-email/src/__tests__/providers/resend.provider.test.ts`
- Create: `packages/infra-email/src/providers/resend.provider.ts`
- Create: `packages/infra-email/src/index.ts`
- Modify: `vitest.workspace.ts`

- [ ] **Step 1: Create package scaffold files**

Create `packages/infra-email/package.json`:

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
    "typescript": "catalog:",
    "vitest": "^2.1.0"
  }
}
```

Create `packages/infra-email/tsconfig.json`:

```json
{
  "extends": "@rakoi/config/tsconfig.base.json",
  "compilerOptions": {
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "dist",
    "composite": true
  },
  "include": ["src/**/*"]
}
```

Create `packages/infra-email/vitest.config.ts`:

```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "infra-email",
    environment: "node",
    globals: true,
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
```

Create `packages/infra-email/src/providers/email-provider.interface.ts`:

```typescript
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

- [ ] **Step 2: Write failing test for ResendEmailProvider**

Create `packages/infra-email/src/__tests__/providers/resend.provider.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ResendEmailProvider } from "../../providers/resend.provider";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const provider = new ResendEmailProvider("test-api-key");

const message = {
  to: "user@example.com",
  from: "notification@rakoi.app",
  subject: "Test Subject",
  html: "<p>Hello</p>",
  text: "Hello",
};

describe("ResendEmailProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls Resend API with correct endpoint and headers", async () => {
    mockFetch.mockResolvedValue(new Response("{}", { status: 200 }));

    await provider.send(message);

    expect(mockFetch).toHaveBeenCalledWith("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-api-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: message.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
  });

  it("throws on non-2xx response with error message from body", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ message: "Invalid API key" }), { status: 401 }),
    );

    await expect(provider.send(message)).rejects.toThrow("Resend error 401: Invalid API key");
  });

  it("throws on non-2xx response when body has no message field", async () => {
    mockFetch.mockResolvedValue(new Response("{}", { status: 500 }));

    await expect(provider.send(message)).rejects.toThrow("Resend error 500: Unknown error");
  });
});
```

- [ ] **Step 3: Run the test to confirm it fails**

Run: `bun run test --filter infra-email`

Expected: FAIL — `ResendEmailProvider` not found.

- [ ] **Step 4: Implement ResendEmailProvider**

Create `packages/infra-email/src/providers/resend.provider.ts`:

```typescript
import type { IEmailProvider, EmailMessage } from "./email-provider.interface";

export class ResendEmailProvider implements IEmailProvider {
  constructor(private apiKey: string) {}

  async send(message: EmailMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: message.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const msg = (body as { message?: string }).message ?? "Unknown error";
      throw new Error(`Resend error ${res.status}: ${msg}`);
    }
  }
}
```

- [ ] **Step 5: Create stub index.ts (templates added in Task 2)**

Create `packages/infra-email/src/index.ts`:

```typescript
export type { IEmailProvider, EmailMessage } from "./providers/email-provider.interface";
export { ResendEmailProvider } from "./providers/resend.provider";
```

- [ ] **Step 6: Add infra-email to vitest workspace**

Modify `vitest.workspace.ts`:

```typescript
import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  "packages/domain",
  "packages/application",
  "packages/api-contract",
  "packages/infra-email",
  "apps/rakoi-web",
  "apps/rakoi-api",
]);
```

- [ ] **Step 7: Run tests to confirm all pass**

Run: `bun run test --filter infra-email`

Expected: PASS — 3 tests passing.

- [ ] **Step 8: Install dependencies and commit**

Run: `bun install`

```bash
git add packages/infra-email/ vitest.workspace.ts
git commit -m "feat: scaffold @rakoi/infra-email with ResendEmailProvider"
```

---

## Task 2: Email templates

**Files:**

- Create: `packages/infra-email/src/__tests__/templates/templates.test.ts`
- Create: `packages/infra-email/src/templates/billing-beginning.ts`
- Create: `packages/infra-email/src/templates/billing-mid-month.ts`
- Create: `packages/infra-email/src/templates/billing-end-month.ts`
- Modify: `packages/infra-email/src/index.ts`

- [ ] **Step 1: Write failing template tests**

Create `packages/infra-email/src/__tests__/templates/templates.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { billingBeginningEmail } from "../../templates/billing-beginning";
import { billingMidMonthEmail } from "../../templates/billing-mid-month";
import { billingEndMonthEmail } from "../../templates/billing-end-month";

describe("billingBeginningEmail", () => {
  const data = {
    userName: "Ana",
    month: "May 2026",
    bills: [
      { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
      { name: "Spotify", amount: 1500, currency: "PEN", dueDay: 10 },
    ],
    totalAmount: 5000,
    currency: "PEN",
    appUrl: "https://rakoi.app",
  };

  it("produces correct subject with formatted total", () => {
    const { subject } = billingBeginningEmail(data);
    expect(subject).toBe("Your bills for May 2026 — PEN 50.00");
  });

  it("includes all bills in HTML", () => {
    const { html } = billingBeginningEmail(data);
    expect(html).toContain("Netflix");
    expect(html).toContain("Spotify");
    expect(html).toContain("35.00");
    expect(html).toContain("15.00");
  });

  it("includes CTA link to wallet in HTML", () => {
    const { html } = billingBeginningEmail(data);
    expect(html).toContain("https://rakoi.app/wallet");
  });

  it("includes all bills in plain text", () => {
    const { text } = billingBeginningEmail(data);
    expect(text).toContain("Netflix");
    expect(text).toContain("Spotify");
    expect(text).toContain("https://rakoi.app/wallet");
  });
});

describe("billingMidMonthEmail", () => {
  const data = {
    userName: "Ana",
    month: "May 2026",
    pendingBills: [{ name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 }],
    paidCount: 2,
    appUrl: "https://rakoi.app",
  };

  it("produces correct subject with pending count", () => {
    const { subject } = billingMidMonthEmail(data);
    expect(subject).toBe("1 bill(s) still pending in May 2026");
  });

  it("shows paid count in HTML when paidCount > 0", () => {
    const { html } = billingMidMonthEmail(data);
    expect(html).toContain("2 bill(s)");
  });

  it("omits paid note when paidCount is 0", () => {
    const { html } = billingMidMonthEmail({ ...data, paidCount: 0 });
    expect(html).not.toContain("already paid");
  });

  it("includes pending bills in HTML", () => {
    const { html } = billingMidMonthEmail(data);
    expect(html).toContain("Netflix");
    expect(html).toContain("35.00");
  });
});

describe("billingEndMonthEmail", () => {
  const data = {
    userName: "Ana",
    month: "May 2026",
    pendingBills: [
      { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
      { name: "Claro", amount: 8000, currency: "PEN", dueDay: 28 },
    ],
    daysLeft: 3,
    appUrl: "https://rakoi.app",
  };

  it("produces correct subject with pending count and days left", () => {
    const { subject } = billingEndMonthEmail(data);
    expect(subject).toBe("Don't forget — 2 bill(s) due in 3 days");
  });

  it("lists all unpaid bills in HTML", () => {
    const { html } = billingEndMonthEmail(data);
    expect(html).toContain("Netflix");
    expect(html).toContain("Claro");
    expect(html).toContain("35.00");
    expect(html).toContain("80.00");
  });

  it("includes urgency note in HTML", () => {
    const { html } = billingEndMonthEmail(data);
    expect(html).toContain("3 days");
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `bun run test --filter infra-email`

Expected: FAIL — template modules not found.

- [ ] **Step 3: Implement billing-beginning.ts**

Create `packages/infra-email/src/templates/billing-beginning.ts`:

```typescript
export interface BillingBeginningData {
  userName: string;
  month: string;
  bills: { name: string; amount: number; currency: string; dueDay: number }[];
  totalAmount: number;
  currency: string;
  appUrl: string;
}

function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function billingBeginningEmail(data: BillingBeginningData): {
  subject: string;
  html: string;
  text: string;
} {
  const totalFormatted = fmt(data.totalAmount);
  const subject = `Your bills for ${data.month} — ${data.currency} ${totalFormatted}`;

  const billRows = data.bills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");

  const html = `<p>Hi ${data.userName},</p>
<p>Here are your bills for <strong>${data.month}</strong>:</p>
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${billRows}
  </tbody>
</table>
<p><strong>Total: ${data.currency} ${totalFormatted}</strong></p>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const textLines = data.bills
    .map((b) => `- ${b.name}: ${b.currency} ${fmt(b.amount)} (due day ${b.dueDay})`)
    .join("\n");

  const text = `Hi ${data.userName},

Here are your bills for ${data.month}:

${textLines}

Total: ${data.currency} ${totalFormatted}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
```

- [ ] **Step 4: Implement billing-mid-month.ts**

Create `packages/infra-email/src/templates/billing-mid-month.ts`:

```typescript
export interface BillingMidMonthData {
  userName: string;
  month: string;
  pendingBills: { name: string; amount: number; currency: string; dueDay: number }[];
  paidCount: number;
  appUrl: string;
}

function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function billingMidMonthEmail(data: BillingMidMonthData): {
  subject: string;
  html: string;
  text: string;
} {
  const pendingCount = data.pendingBills.length;
  const subject = `${pendingCount} bill(s) still pending in ${data.month}`;

  const billRows = data.pendingBills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");

  const paidNote =
    data.paidCount > 0
      ? `<p>You've already paid ${data.paidCount} bill(s) — great job!</p>`
      : "";

  const html = `<p>Hi ${data.userName},</p>
<p>You have <strong>${pendingCount} bill(s)</strong> still pending in ${data.month}.</p>
${paidNote}
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${billRows}
  </tbody>
</table>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const textLines = data.pendingBills
    .map((b) => `- ${b.name}: ${b.currency} ${fmt(b.amount)} (due day ${b.dueDay})`)
    .join("\n");

  const paidText =
    data.paidCount > 0 ? `\n\nYou've already paid ${data.paidCount} bill(s) — great job!` : "";

  const text = `Hi ${data.userName},

You have ${pendingCount} bill(s) still pending in ${data.month}.${paidText}

${textLines}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
```

- [ ] **Step 5: Implement billing-end-month.ts**

Create `packages/infra-email/src/templates/billing-end-month.ts`:

```typescript
export interface BillingEndMonthData {
  userName: string;
  month: string;
  pendingBills: { name: string; amount: number; currency: string; dueDay: number }[];
  daysLeft: number;
  appUrl: string;
}

function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function billingEndMonthEmail(data: BillingEndMonthData): {
  subject: string;
  html: string;
  text: string;
} {
  const pendingCount = data.pendingBills.length;
  const subject = `Don't forget — ${pendingCount} bill(s) due in ${data.daysLeft} days`;

  const billRows = data.pendingBills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");

  const html = `<p>Hi ${data.userName},</p>
<p>The month is almost over — only <strong>${data.daysLeft} days left</strong>.</p>
<p>You still have ${pendingCount} unpaid bill(s):</p>
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${billRows}
  </tbody>
</table>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const textLines = data.pendingBills
    .map((b) => `- ${b.name}: ${b.currency} ${fmt(b.amount)} (due day ${b.dueDay})`)
    .join("\n");

  const text = `Hi ${data.userName},

The month is almost over — only ${data.daysLeft} days left.

You still have ${pendingCount} unpaid bill(s):

${textLines}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
```

- [ ] **Step 6: Update index.ts with template exports**

Replace `packages/infra-email/src/index.ts` with:

```typescript
export type { IEmailProvider, EmailMessage } from "./providers/email-provider.interface";
export { ResendEmailProvider } from "./providers/resend.provider";
export { billingBeginningEmail } from "./templates/billing-beginning";
export type { BillingBeginningData } from "./templates/billing-beginning";
export { billingMidMonthEmail } from "./templates/billing-mid-month";
export type { BillingMidMonthData } from "./templates/billing-mid-month";
export { billingEndMonthEmail } from "./templates/billing-end-month";
export type { BillingEndMonthData } from "./templates/billing-end-month";
```

- [ ] **Step 7: Run all infra-email tests**

Run: `bun run test --filter infra-email`

Expected: PASS — all 10 tests passing.

- [ ] **Step 8: Commit**

```bash
git add packages/infra-email/src/templates/ packages/infra-email/src/__tests__/templates/ packages/infra-email/src/index.ts
git commit -m "feat: add billing email templates (beginning, mid-month, end-of-month)"
```

---

## Task 3: `findAllActiveUserIds` — domain interface + infra-db + mock

**Files:**

- Modify: `packages/domain/src/repositories/recurring-bill.repository.ts`
- Modify: `packages/application/src/__tests__/mocks/repos.ts`
- Modify: `packages/infra-db/src/repositories/recurring-bill.repository.ts`

No separate unit tests — this repo method is a Drizzle query; per project convention, repo queries trust Drizzle + Neon. The method is exercised through the cron handler tests in Task 5.

- [ ] **Step 1: Add method to domain interface**

In `packages/domain/src/repositories/recurring-bill.repository.ts`, add after the last method:

```typescript
  findAllActiveUserIds(): Promise<string[]>;
```

Full file after change (the new method goes at the end, before the closing `}`):

```typescript
  softDeleteBill(billId: string, userId: string): Promise<void>;

  softDeleteBillEntries(billId: string): Promise<{ ids: string[] }>;

  findAllActiveUserIds(): Promise<string[]>;
}
```

- [ ] **Step 2: Add method to the mock**

In `packages/application/src/__tests__/mocks/repos.ts`, inside `mockRecurringBillRepo()`, add `findAllActiveUserIds: vi.fn(),` after `softDeleteBillEntries`:

```typescript
export function mockRecurringBillRepo(): IRecurringBillRepository {
  return {
    createBill: vi.fn(),
    findBillById: vi.fn(),
    findActiveBillsByUserId: vi.fn(),
    findAllBillsByUserId: vi.fn(),
    findPendingBillCardsForMonth: vi.fn(),
    deleteBill: vi.fn(),
    updateBill: vi.fn(),
    createEntry: vi.fn(),
    findEntryByBillAndMonth: vi.fn(),
    findPendingEntriesByUserId: vi.fn(),
    markEntryPaid: vi.fn(),
    updateBillEntryOverride: vi.fn(),
    unconfirmBillEntry: vi.fn(),
    softDeleteBill: vi.fn(),
    softDeleteBillEntries: vi.fn(),
    findAllActiveUserIds: vi.fn(),
  } as unknown as IRecurringBillRepository;
}
```

- [ ] **Step 3: Implement in RecurringBillRepository**

In `packages/infra-db/src/repositories/recurring-bill.repository.ts`, add after `unconfirmBillEntry`:

```typescript
  async findAllActiveUserIds(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ userId: recurringBillTable.userId })
      .from(recurringBillTable)
      .where(and(eq(recurringBillTable.active, true), isNull(recurringBillTable.deletedAt)));
    return rows.map((r) => r.userId);
  }
```

The existing imports at the top of the file (`eq`, `and`, `isNull`) already cover what this query needs.

- [ ] **Step 4: Type-check**

Run: `bunx tsc --noEmit -p packages/infra-db/tsconfig.json`

Expected: no errors.

Run: `bunx tsc --noEmit -p packages/application/tsconfig.json`

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add packages/domain/src/repositories/recurring-bill.repository.ts \
        packages/application/src/__tests__/mocks/repos.ts \
        packages/infra-db/src/repositories/recurring-bill.repository.ts
git commit -m "feat: add findAllActiveUserIds to IRecurringBillRepository"
```

---

## Task 4: Env schema, wrangler config, `getDashboard` guard

**Files:**

- Modify: `packages/infra-env/src/rakoi-api-server.ts`
- Modify: `apps/rakoi-api/wrangler.jsonc`
- Modify: `apps/rakoi-api/package.json`
- Modify: `apps/rakoi-api/src/modules/wallet/wallet.router.ts`
- Modify: `apps/rakoi-api/src/modules/wallet/__tests__/wallet.router.test.ts`

- [ ] **Step 1: Write failing getDashboard guard tests**

In `apps/rakoi-api/src/modules/wallet/__tests__/wallet.router.test.ts`, add two new mock variables at the top of the hoisted mocks section (after the existing `updateBillEntryOverrideMock` declaration):

```typescript
const ensureMonthlyBillEntriesMock = vi.fn();
const getWalletDashboardMock = vi.fn();
```

Then update the `vi.mock("@rakoi/application/wallet", ...)` factory to also intercept these functions — add two new lines inside the returned object:

```typescript
vi.mock("@rakoi/application/wallet", async () => {
  const actual = await vi.importActual<typeof import("@rakoi/application/wallet")>(
    "@rakoi/application/wallet",
  );
  return {
    ...actual,
    skipBillEntry: (...args: unknown[]) => skipBillEntryMock(...args),
    unconfirmBillEntry: (...args: unknown[]) => unconfirmBillEntryMock(...args),
    updateBillEntryOverride: (...args: unknown[]) => updateBillEntryOverrideMock(...args),
    ensureMonthlyBillEntries: (...args: unknown[]) => ensureMonthlyBillEntriesMock(...args),
    getWalletDashboard: (...args: unknown[]) => getWalletDashboardMock(...args),
  };
});
```

Then add a `getDashboard` describe block at the end of the outer `describe("walletRouter handlers", ...)`:

```typescript
  describe("getDashboard", () => {
    beforeEach(() => {
      getWalletDashboardMock.mockReturnValue(Effect.succeed({}));
      ensureMonthlyBillEntriesMock.mockReturnValue(Effect.succeed(undefined));
    });

    it("calls ensureMonthlyBillEntries when input month equals current month", async () => {
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

      await callHandler(walletRouter.getDashboard as never, {
        input: { month },
        context: ctx,
      });

      expect(ensureMonthlyBillEntriesMock).toHaveBeenCalledWith("u_1", month);
    });

    it("does not call ensureMonthlyBillEntries for a past month", async () => {
      await callHandler(walletRouter.getDashboard as never, {
        input: { month: "2024-01" },
        context: ctx,
      });

      expect(ensureMonthlyBillEntriesMock).not.toHaveBeenCalled();
    });
  });
```

- [ ] **Step 2: Run the new tests to confirm they fail**

Run: `bun run test --filter rakoi-api`

Expected: FAIL — `getDashboard` tests fail because `ensureMonthlyBillEntries` is still called unconditionally.

- [ ] **Step 3: Update rakoiApiServerEnvSchema**

In `packages/infra-env/src/rakoi-api-server.ts`, add three new fields to the schema:

```typescript
import { z } from "zod";
import { commaSeparatedList } from "./utils/transforms";

export const rakoiApiServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url(),
  CORS_ORIGIN: commaSeparatedList,
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM_EMAIL: z.string().min(1),
  APP_URL: z.url(),
});
```

- [ ] **Step 4: Update wrangler.jsonc**

In `apps/rakoi-api/wrangler.jsonc`, add `triggers` and `vars` fields. The file is JSONC (JSON with comments), so use this full updated content:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "rakoi-api",
  "main": "src/index.ts",
  "compatibility_date": "2025-10-31",
  "compatibility_flags": ["nodejs_compat", "nodejs_compat_populate_process_env"],
  "preview_urls": true,
  "observability": {
    "enabled": true,
  },
  "triggers": {
    "crons": ["0 9 * * *"],
  },
  "vars": {
    "RESEND_FROM_EMAIL": "notification@rakoi.app",
    "APP_URL": "https://rakoi.app",
  },
}
```

Note: `RESEND_API_KEY` is a Wrangler secret — it must be set via `wrangler secret put RESEND_API_KEY` (not in wrangler.jsonc).

- [ ] **Step 5: Add @rakoi/infra-email to rakoi-api dependencies**

In `apps/rakoi-api/package.json`, add `"@rakoi/infra-email": "workspace:*"` inside `dependencies`:

```json
{
  "dependencies": {
    "@better-auth/expo": "catalog:",
    "@orpc/contract": "catalog:",
    "@orpc/openapi": "catalog:",
    "@orpc/server": "catalog:",
    "@rakoi/api-contract": "workspace:*",
    "@rakoi/application": "workspace:*",
    "@rakoi/domain": "workspace:*",
    "@rakoi/infra-auth": "workspace:*",
    "@rakoi/infra-db": "workspace:*",
    "@rakoi/infra-email": "workspace:*",
    "@rakoi/infra-env": "workspace:*",
    "better-auth": "catalog:",
    "drizzle-orm": "^0.45.1",
    "effect": "catalog:",
    "hono": "catalog:",
    "zod": "catalog:"
  }
}
```

Run `bun install` to link the workspace package.

- [ ] **Step 6: Guard getDashboard in wallet.router.ts**

In `apps/rakoi-api/src/modules/wallet/wallet.router.ts`, inside the `getDashboard` handler, wrap the `ensureMonthlyBillEntries` call with the `if (month === currentMonth())` guard:

```typescript
  getDashboard: impl.getDashboard.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    const month = input.month ?? currentMonth();
    try {
      if (month === currentMonth()) {
        await run(ensureMonthlyBillEntries(userId, month).pipe(Effect.provide(appLayer))).catch(
          (e) => {
            logError("api:getDashboard:ensureBillEntries", String(e), { userId, month });
          },
        );
      }

      const dashboard = await run(getWalletDashboard(userId, month).pipe(Effect.provide(appLayer)));
      return { data: dashboard, error: null };
    } catch (e) {
      logError("api:getDashboard", String(e), { userId, month });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load wallet dashboard" });
    }
  }),
```

- [ ] **Step 7: Run tests to confirm they pass**

Run: `bun run test --filter rakoi-api`

Expected: PASS — all tests pass including the two new getDashboard guard tests.

- [ ] **Step 8: Commit**

```bash
git add packages/infra-env/src/rakoi-api-server.ts \
        apps/rakoi-api/wrangler.jsonc \
        apps/rakoi-api/package.json \
        apps/rakoi-api/src/modules/wallet/wallet.router.ts \
        apps/rakoi-api/src/modules/wallet/__tests__/wallet.router.test.ts \
        bun.lockb
git commit -m "feat: add email env vars, cron trigger, and getDashboard retroactive-generation guard"
```

---

## Task 5: Billing cron handler + wire index.ts

**Files:**

- Create: `apps/rakoi-api/src/cron/__tests__/billing-cron.test.ts`
- Create: `apps/rakoi-api/src/cron/billing-cron.ts`
- Modify: `apps/rakoi-api/src/index.ts`

- [ ] **Step 1: Write failing cron handler tests**

Create `apps/rakoi-api/src/cron/__tests__/billing-cron.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
import { runBillingCron } from "../../cron/billing-cron";
import type { CronDeps } from "../../cron/billing-cron";
import type { IRecurringBillRepository } from "@rakoi/domain/repositories";
import type { IEmailProvider } from "@rakoi/infra-email";
import type { PendingBillCard } from "@rakoi/domain/types";
import type { RecurringBill } from "@rakoi/domain/types";

// ── Fixture builders ──────────────────────────────────────────────────────────

function makeActiveBill(overrides: Partial<RecurringBill> = {}): RecurringBill {
  return {
    id: "b_1",
    userId: "u_1",
    name: "Netflix",
    amount: 3500,
    currency: "PEN",
    category: "services",
    dueDayOfMonth: 5,
    active: true,
    createdAt: new Date("2026-01-01"),
    deletedAt: null,
    ...overrides,
  };
}

function makePendingCard(overrides: Partial<PendingBillCard> = {}): PendingBillCard {
  return {
    entryId: "le_1",
    billEntryId: "rbe_1",
    billId: "b_1",
    name: "Netflix",
    category: "services",
    amount: 3500,
    baseAmount: 3500,
    currency: "PEN",
    dueDate: new Date("2026-05-05"),
    note: null,
    status: "pending",
    ...overrides,
  };
}

const user1 = { id: "u_1", name: "Ana", email: "ana@example.com" };
const user2 = { id: "u_2", name: "Bob", email: "bob@example.com" };

// ── Deps factory ──────────────────────────────────────────────────────────────

function makeDeps(overrides: Partial<CronDeps> = {}): CronDeps {
  const billRepo: Partial<IRecurringBillRepository> = {
    findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1", "u_2"]),
    findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
    findPendingBillCardsForMonth: vi.fn().mockResolvedValue([makePendingCard()]),
  };

  const emailProvider: IEmailProvider = {
    send: vi.fn().mockResolvedValue(undefined),
  };

  return {
    now: new Date("2026-05-01"),
    billRepo: billRepo as IRecurringBillRepository,
    fetchUsers: vi.fn().mockResolvedValue([user1, user2]),
    emailProvider,
    ensureEntries: vi.fn().mockResolvedValue(undefined),
    fromEmail: "notification@rakoi.app",
    appUrl: "https://rakoi.app",
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("runBillingCron", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── Day 1 ─────────────────────────────────────────────────────────────────

  describe("day 1", () => {
    it("calls ensureEntries and sends beginning email for each verified user", async () => {
      const deps = makeDeps({ now: new Date("2026-05-01") });
      await runBillingCron(deps);

      expect(deps.ensureEntries).toHaveBeenCalledTimes(2);
      expect(deps.ensureEntries).toHaveBeenCalledWith("u_1", "2026-05");
      expect(deps.ensureEntries).toHaveBeenCalledWith("u_2", "2026-05");
      expect(deps.emailProvider.send).toHaveBeenCalledTimes(2);

      const firstCall = (deps.emailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(firstCall.subject).toContain("May 2026");
      expect(firstCall.from).toBe("notification@rakoi.app");
      expect(firstCall.to).toBe("ana@example.com");
    });

    it("skips sending email for a user with no active bills", async () => {
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([]),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).not.toHaveBeenCalled();
    });

    it("continues processing other users when one throws", async () => {
      const deps = makeDeps({ now: new Date("2026-05-01") });
      (deps.ensureEntries as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(new Error("DB error"))
        .mockResolvedValue(undefined);

      await runBillingCron(deps);

      // u_1 fails (ensureEntries throws), u_2 succeeds
      expect(deps.emailProvider.send).toHaveBeenCalledTimes(1);
      const sentCall = (deps.emailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(sentCall.to).toBe("bob@example.com");
    });

    it("skips users not returned by fetchUsers (emailVerified filter)", async () => {
      // fetchUsers only returns u_1 (u_2 has unverified email)
      const deps = makeDeps({
        now: new Date("2026-05-01"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).toHaveBeenCalledTimes(1);
      const call = (deps.emailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.to).toBe("ana@example.com");
    });
  });

  // ── Day 15 ────────────────────────────────────────────────────────────────

  describe("day 15", () => {
    it("sends mid-month email to users with pending bills", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).toHaveBeenCalledTimes(1);
      const call = (deps.emailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.subject).toContain("pending in May 2026");
    });

    it("skips users with no pending bills on day 15", async () => {
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).not.toHaveBeenCalled();
    });

    it("does not call ensureEntries on day 15", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-15"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.ensureEntries).not.toHaveBeenCalled();
    });
  });

  // ── Day lastDay - 3 ───────────────────────────────────────────────────────

  describe("day lastDay - 3", () => {
    it("sends end-of-month email to users with pending bills (May: day 28)", async () => {
      const deps = makeDeps({
        now: new Date("2026-05-28"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).toHaveBeenCalledTimes(1);
      const call = (deps.emailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.subject).toContain("due in 3 days");
    });

    it("skips users with no pending bills at end of month", async () => {
      const billRepo: Partial<IRecurringBillRepository> = {
        findAllActiveUserIds: vi.fn().mockResolvedValue(["u_1"]),
        findActiveBillsByUserId: vi.fn().mockResolvedValue([makeActiveBill()]),
        findPendingBillCardsForMonth: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({
        now: new Date("2026-05-28"),
        billRepo: billRepo as IRecurringBillRepository,
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).not.toHaveBeenCalled();
    });

    it("uses correct lastDay-3 for February (day 25)", async () => {
      const deps = makeDeps({
        now: new Date("2026-02-25"),
        fetchUsers: vi.fn().mockResolvedValue([user1]),
      });

      await runBillingCron(deps);

      expect(deps.emailProvider.send).toHaveBeenCalledTimes(1);
      const call = (deps.emailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.subject).toContain("due in 3 days");
    });
  });

  // ── Non-cron day ──────────────────────────────────────────────────────────

  it("does nothing on a day that is not 1, 15, or lastDay-3", async () => {
    const deps = makeDeps({ now: new Date("2026-05-10") });
    await runBillingCron(deps);

    expect(deps.billRepo.findAllActiveUserIds).not.toHaveBeenCalled();
    expect(deps.emailProvider.send).not.toHaveBeenCalled();
  });

  // ── Error handling ────────────────────────────────────────────────────────

  it("logs error and exits early when findAllActiveUserIds fails", async () => {
    const billRepo: Partial<IRecurringBillRepository> = {
      findAllActiveUserIds: vi.fn().mockRejectedValue(new Error("DB down")),
    };
    const deps = makeDeps({
      now: new Date("2026-05-01"),
      billRepo: billRepo as IRecurringBillRepository,
    });

    await expect(runBillingCron(deps)).resolves.not.toThrow();
    expect(deps.emailProvider.send).not.toHaveBeenCalled();
  });

  it("returns early when no active users exist", async () => {
    const billRepo: Partial<IRecurringBillRepository> = {
      findAllActiveUserIds: vi.fn().mockResolvedValue([]),
    };
    const deps = makeDeps({
      now: new Date("2026-05-01"),
      billRepo: billRepo as IRecurringBillRepository,
      fetchUsers: vi.fn().mockResolvedValue([]),
    });

    await runBillingCron(deps);

    expect(deps.fetchUsers).not.toHaveBeenCalled();
    expect(deps.emailProvider.send).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

Run: `bun run test --filter rakoi-api`

Expected: FAIL — `runBillingCron` not found.

- [ ] **Step 3: Implement billing-cron.ts**

Create `apps/rakoi-api/src/cron/billing-cron.ts`:

```typescript
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { RecurringBillRepository } from "@rakoi/infra-db/repositories";
import { LedgerEntryRepoLive, RecurringBillRepoLive } from "@rakoi/infra-db/layers";
import { userTable } from "@rakoi/infra-db/schemas";
import type { IRecurringBillRepository } from "@rakoi/domain/repositories";
import type { PendingBillCard } from "@rakoi/domain/types";
import { ensureMonthlyBillEntries } from "@rakoi/application/wallet";
import {
  ResendEmailProvider,
  billingBeginningEmail,
  billingMidMonthEmail,
  billingEndMonthEmail,
} from "@rakoi/infra-email";
import type { IEmailProvider } from "@rakoi/infra-email";
import { env } from "../env";
import { logError } from "../utils/log";

// ── Dependency interface (injected for testability) ────────────────────────────

export interface CronDeps {
  now: Date;
  billRepo: IRecurringBillRepository;
  fetchUsers: (userIds: string[]) => Promise<{ id: string; name: string; email: string }[]>;
  emailProvider: IEmailProvider;
  ensureEntries: (userId: string, month: string) => Promise<void>;
  fromEmail: string;
  appUrl: string;
}

// ── Per-user helpers ───────────────────────────────────────────────────────────

type UserRow = { id: string; name: string; email: string };

async function processDay1(
  user: UserRow,
  deps: CronDeps,
  monthStr: string,
  monthLabel: string,
): Promise<void> {
  await deps.ensureEntries(user.id, monthStr);
  const activeBills = await deps.billRepo.findActiveBillsByUserId(user.id);
  if (activeBills.length === 0) return;

  const currency = activeBills[0]?.currency ?? "PEN";
  const totalAmount = activeBills.reduce((sum, b) => sum + b.amount, 0);

  const template = billingBeginningEmail({
    userName: user.name,
    month: monthLabel,
    bills: activeBills.map((b) => ({
      name: b.name,
      amount: b.amount,
      currency: b.currency,
      dueDay: b.dueDayOfMonth,
    })),
    totalAmount,
    currency,
    appUrl: deps.appUrl,
  });

  await deps.emailProvider.send({ from: deps.fromEmail, to: user.email, ...template });
}

async function processDay15(
  user: UserRow,
  deps: CronDeps,
  monthStr: string,
  monthLabel: string,
): Promise<void> {
  const pendingCards = await deps.billRepo.findPendingBillCardsForMonth(user.id, monthStr);
  if (pendingCards.length === 0) return;

  const activeBills = await deps.billRepo.findActiveBillsByUserId(user.id);
  const paidCount = Math.max(0, activeBills.length - pendingCards.length);

  const template = billingMidMonthEmail({
    userName: user.name,
    month: monthLabel,
    pendingBills: pendingCards.map(cardToTpl),
    paidCount,
    appUrl: deps.appUrl,
  });

  await deps.emailProvider.send({ from: deps.fromEmail, to: user.email, ...template });
}

async function processEndOfMonth(
  user: UserRow,
  deps: CronDeps,
  monthStr: string,
  monthLabel: string,
  daysLeft: number,
): Promise<void> {
  const pendingCards = await deps.billRepo.findPendingBillCardsForMonth(user.id, monthStr);
  if (pendingCards.length === 0) return;

  const template = billingEndMonthEmail({
    userName: user.name,
    month: monthLabel,
    pendingBills: pendingCards.map(cardToTpl),
    daysLeft,
    appUrl: deps.appUrl,
  });

  await deps.emailProvider.send({ from: deps.fromEmail, to: user.email, ...template });
}

function cardToTpl(c: PendingBillCard) {
  return {
    name: c.name,
    amount: c.amount,
    currency: c.currency,
    dueDay: c.dueDate.getDate(),
  };
}

// ── Main cron logic (pure, injectable deps) ────────────────────────────────────

export async function runBillingCron(deps: CronDeps): Promise<void> {
  const { now } = deps;
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed
  const today = now.getDate();
  const monthStr = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthLabel = now.toLocaleString("en-US", { month: "long", year: "numeric" });
  const lastDay = new Date(year, month + 1, 0).getDate();

  if (today !== 1 && today !== 15 && today !== lastDay - 3) return;

  let userIds: string[];
  try {
    userIds = await deps.billRepo.findAllActiveUserIds();
  } catch (e) {
    logError("cron:billing:findAllActiveUserIds", e);
    return;
  }

  if (userIds.length === 0) return;

  const users = await deps.fetchUsers(userIds);

  for (const user of users) {
    try {
      if (today === 1) {
        await processDay1(user, deps, monthStr, monthLabel);
      } else if (today === 15) {
        await processDay15(user, deps, monthStr, monthLabel);
      } else {
        await processEndOfMonth(user, deps, monthStr, monthLabel, 3);
      }
    } catch (e) {
      logError("cron:billing:user", e, { userId: user.id, day: today });
    }
  }
}

// ── Cloudflare scheduled handler — wires real deps ─────────────────────────────

export async function handleScheduled(
  _event: unknown,
  _env: unknown,
  _ctx: unknown,
): Promise<void> {
  const db = createDatabaseClient(env.DATABASE_URL);
  const billRepo = new RecurringBillRepository(db);
  const emailProvider = new ResendEmailProvider(env.RESEND_API_KEY);
  const appLayer = Layer.mergeAll(LedgerEntryRepoLive(db), RecurringBillRepoLive(db));

  await runBillingCron({
    now: new Date(),
    billRepo,
    fetchUsers: async (userIds: string[]) => {
      if (userIds.length === 0) return [];
      return db
        .select({ id: userTable.id, name: userTable.name, email: userTable.email })
        .from(userTable)
        .where(and(inArray(userTable.id, userIds), eq(userTable.emailVerified, true)));
    },
    emailProvider,
    ensureEntries: async (userId: string, month: string) => {
      await Effect.runPromise(
        ensureMonthlyBillEntries(userId, month).pipe(Effect.provide(appLayer)),
      );
    },
    fromEmail: env.RESEND_FROM_EMAIL,
    appUrl: env.APP_URL,
  });
}
```

- [ ] **Step 4: Run tests to confirm they pass**

Run: `bun run test --filter rakoi-api`

Expected: PASS — all tests pass including the new billing-cron tests.

- [ ] **Step 5: Update index.ts to export scheduled handler**

Replace the default export in `apps/rakoi-api/src/index.ts`. Change the last line from:

```typescript
export default app;
```

To:

```typescript
import { handleScheduled } from "./cron/billing-cron";

export default {
  fetch: app.fetch,
  scheduled: handleScheduled,
};
```

(Add the import at the top of the file alongside the other imports, and replace the final `export default app;` line.)

- [ ] **Step 6: Type-check**

Run: `bunx tsc --noEmit -p apps/rakoi-api/tsconfig.json`

Expected: no errors.

- [ ] **Step 7: Run the full test suite**

Run: `bun run test`

Expected: all tests across the workspace pass.

- [ ] **Step 8: Commit**

```bash
git add apps/rakoi-api/src/cron/ apps/rakoi-api/src/index.ts
git commit -m "feat: add billing cron handler with day-1/15/end-of-month email dispatch"
```

---

## Self-Review Checklist

**Spec coverage:**

| Requirement                                               | Task                       |
| --------------------------------------------------------- | -------------------------- |
| `@rakoi/infra-email` package with tsdown build            | Task 1                     |
| `IEmailProvider` interface                                | Task 1                     |
| `ResendEmailProvider` via fetch (no SDK)                  | Task 1                     |
| `billingBeginningEmail` template                          | Task 2                     |
| `billingMidMonthEmail` template                           | Task 2                     |
| `billingEndMonthEmail` template                           | Task 2                     |
| `findAllActiveUserIds()` domain interface + infra-db impl | Task 3                     |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_URL` env vars | Task 4                     |
| `wrangler.jsonc` cron trigger `0 9 * * *`                 | Task 4                     |
| `getDashboard` guard for current month only               | Task 4                     |
| `runBillingCron` with injectable deps                     | Task 5                     |
| Day 1: `ensureEntries` + beginning email                  | Task 5                     |
| Day 15: mid-month email (pending only)                    | Task 5                     |
| Day lastDay-3: end-of-month email (pending only)          | Task 5                     |
| Skip users with `emailVerified = false`                   | Task 5 (fetchUsers filter) |
| Per-user error isolation                                  | Task 5                     |
| `handleScheduled` Cloudflare export                       | Task 5                     |
| `index.ts` exports `{ fetch, scheduled }`                 | Task 5                     |

**Type consistency:** All types referenced across tasks are consistent — `CronDeps`, `BillingBeginningData`, `BillingMidMonthData`, `BillingEndMonthData`, `IEmailProvider`, `EmailMessage`, `PendingBillCard`, `RecurringBill` are defined in their respective files before being used.

**No placeholders:** Every step has complete code. No TBDs.
