import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail, uniqueName } from "./helpers";
import { addOfflineMember, api, createGroup, getDetail } from "./support";

type RecurringBill = {
  id: string;
  name: string;
  amount: number;
  active: boolean;
  type: string;
};
type LedgerEntry = {
  id: string;
  type: string;
  amount: number;
  description: string;
  source: string;
  status: string;
};
type BillCard = {
  entryId: string | null;
  billEntryId: string;
  billId: string;
  name: string;
  amount: number;
  currency: string;
  note: string | null;
  status: string;
};
type PaidBillCard = BillCard & { paidAt: string };
type IncomeCard = BillCard & { paidAt: string | null };

type WalletDashboard = {
  month: string;
  totalIn: number;
  totalOut: number;
  pendingBills: BillCard[];
  paidBills: PaidBillCard[];
  expectedIncome: IncomeCard[];
  totalsByCurrency: { currency: string; totalIn: number; totalOut: number }[];
  recentEntries: unknown[];
};

function currentMonth(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

type GroupRecurringItem = {
  configId: string;
  groupId: string;
  groupName: string;
  name: string;
  amount: number;
  currency: string;
  frequency: string;
  userShare: number;
};

describe("GET /api/v1/wallet/dashboard", () => {
  it("returns an empty dashboard for a fresh user", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-fresh"));
    const { status, body } = await api<WalletDashboard>(cookie, "/wallet/dashboard");
    expect(status).toBe(200);
    expect(body.data?.totalIn).toBe(0);
    expect(body.data?.totalOut).toBe(0);
    expect(body.data?.recentEntries).toEqual([]);
  });

  it("returns 401 without auth", async () => {
    const { status } = await api<WalletDashboard>(null, "/wallet/dashboard");
    expect(status).toBe(401);
  });
});

describe("POST /api/v1/wallet/bills (createBill) + listBills", () => {
  it("creates a recurring bill and lists it", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-bill"));

    const create = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Netflix",
        amount: 2500,
        currency: "PEN",
        category: "subscription",
        dueDayOfMonth: 15,
        active: true,
      }),
    });

    expect(create.status).toBe(201);
    expect(create.body.data?.name).toBe("Netflix");
    expect(create.body.data?.amount).toBe(2500);
    expect(create.body.data?.active).toBe(true);

    const list = await api<RecurringBill[]>(cookie, "/wallet/bills");
    expect(list.status).toBe(200);
    const ids = list.body.data?.map((b) => b.id) ?? [];
    expect(ids).toContain(create.body.data?.id);
  });
});

describe("POST /api/v1/wallet/entries (createEntry) + listEntries", () => {
  it("records a ledger entry and lists it", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-entry"));

    const create = await api<LedgerEntry>(cookie, "/wallet/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "expense",
        amount: 1000,
        currency: "PEN",
        category: "food",
        description: "Lunch",
        date: new Date().toISOString(),
      }),
    });

    expect(create.status).toBe(201);
    expect(create.body.data?.description).toBe("Lunch");
    expect(create.body.data?.amount).toBe(1000);

    const list = await api<LedgerEntry[]>(cookie, "/wallet/entries");
    expect(list.status).toBe(200);
    const ids = list.body.data?.map((e) => e.id) ?? [];
    expect(ids).toContain(create.body.data?.id);
  });
});

describe("wallet paid bills and per-currency totals", () => {
  it("creates a bill already paid and returns it in paidBills with totalsByCurrency", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-paid-bill"));

    const create = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Internet",
        amount: 8990,
        currency: "PEN",
        category: "services",
        dueDayOfMonth: 15,
        paidOn: "2026-03-04",
      }),
    });
    expect(create.status).toBe(201);

    const { status, body } = await api<WalletDashboard>(cookie, "/wallet/dashboard?month=2026-03");
    expect(status).toBe(200);
    expect(body.data?.paidBills).toHaveLength(1);
    expect(body.data?.paidBills[0]).toMatchObject({
      billId: create.body.data?.id,
      name: "Internet",
      amount: 8990,
      currency: "PEN",
      status: "confirmed",
    });
    expect(body.data?.paidBills[0]?.entryId).toBeTypeOf("string");
    expect(new Date(body.data!.paidBills[0]!.paidAt).toISOString()).toBe(
      "2026-03-04T00:00:00.000Z",
    );
    expect(body.data?.pendingBills).toEqual([]);
    expect(body.data?.totalOut).toBe(8990);
    expect(body.data?.totalsByCurrency).toEqual([{ currency: "PEN", totalIn: 0, totalOut: 8990 }]);
  });

  it("shows the ledger amount and note on a paid bill after confirming with custom values", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-paid-bill-override"));
    const create = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Internet",
        amount: 8990,
        currency: "PEN",
        category: "services",
        dueDayOfMonth: 15,
        paidOn: "2026-03-04",
      }),
    });
    expect(create.status).toBe(201);

    const before = await api<WalletDashboard>(cookie, "/wallet/dashboard?month=2026-03");
    const paid = before.body.data?.paidBills[0];
    expect(paid?.entryId).toBeTypeOf("string");

    const unconfirm = await api<{ ok: boolean }>(
      cookie,
      `/wallet/bill-entries/${paid!.entryId}/unconfirm`,
      { method: "POST" },
    );
    expect(unconfirm.status).toBe(200);

    const confirm = await api<LedgerEntry>(cookie, `/wallet/entries/${paid!.entryId}/confirm`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 10500, note: "Late fee" }),
    });
    expect(confirm.status).toBe(200);

    const after = await api<WalletDashboard>(cookie, "/wallet/dashboard?month=2026-03");
    expect(after.status).toBe(200);
    expect(after.body.data?.paidBills[0]).toMatchObject({
      billId: create.body.data?.id,
      amount: 10500,
      note: "Late fee",
      status: "confirmed",
    });
  });

  it("leaves a bill created without paidOn unpaid", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-unpaid-bill"));
    const create = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Luz",
        amount: 11240,
        currency: "PEN",
        category: "services",
        dueDayOfMonth: 20,
      }),
    });
    expect(create.status).toBe(201);

    const { status, body } = await api<WalletDashboard>(cookie, "/wallet/dashboard?month=2026-03");
    expect(status).toBe(200);
    expect(body.data?.paidBills).toEqual([]);
    expect(body.data?.totalsByCurrency).toEqual([]);
  });
});

describe("GET /api/v1/wallet/group-recurring", () => {
  it("returns active group recurring configs with the user's share", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-group-recurring"));
    const group = await createGroup(cookie, uniqueName("Depa"));
    const detail = await getDetail(cookie, group.id);
    await addOfflineMember(cookie, group.id, "Offline Member");

    const created = await api<{ id: string }>(cookie, `/groups/${group.id}/recurring-configs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId: group.id,
        name: "Internet",
        amount: 9000,
        frequency: "monthly",
        billingDay: 5,
        splitMode: "equal",
        payerId: detail.currentMemberId,
        startDate: "2026-01-01",
      }),
    });
    expect(created.status).toBe(201);

    const { status, body } = await api<GroupRecurringItem[]>(cookie, "/wallet/group-recurring");
    expect(status).toBe(200);
    expect(body.data).toEqual([
      {
        configId: created.body.data?.id,
        groupId: group.id,
        groupName: group.name,
        name: "Internet",
        amount: 9000,
        currency: "PEN",
        frequency: "monthly",
        userShare: 4500,
      },
    ]);
  });

  it("returns 401 without auth", async () => {
    const { status } = await api<GroupRecurringItem[]>(null, "/wallet/group-recurring");
    expect(status).toBe(401);
  });
});

describe("recurring income", () => {
  const incomeBody = {
    name: "Sueldo",
    amount: 300000,
    currency: "PEN",
    category: "salary",
    dueDayOfMonth: 1,
  };

  it("stores the bill type, defaults missing type to expense and filters listBills by type", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-bill-type"));

    const expense = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Luz",
        amount: 11240,
        currency: "PEN",
        category: "services",
        dueDayOfMonth: 20,
      }),
    });
    expect(expense.status).toBe(201);
    expect(expense.body.data?.type).toBe("expense");

    const income = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(income.status).toBe(201);
    expect(income.body.data?.type).toBe("income");

    const defaultList = await api<RecurringBill[]>(cookie, "/wallet/bills");
    expect(defaultList.status).toBe(200);
    const defaultIds = defaultList.body.data?.map((b) => b.id) ?? [];
    expect(defaultIds).toContain(expense.body.data?.id);
    expect(defaultIds).not.toContain(income.body.data?.id);

    const expenseList = await api<RecurringBill[]>(cookie, "/wallet/bills?type=expense");
    expect(expenseList.body.data?.map((b) => b.id)).toEqual([expense.body.data?.id]);

    const incomeList = await api<RecurringBill[]>(cookie, "/wallet/bills?type=income");
    expect(incomeList.body.data?.map((b) => b.id)).toEqual([income.body.data?.id]);
  });

  it("keeps the bill type when updating even if the request tries to change it", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-bill-update-type"));
    const created = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(created.status).toBe(201);

    const updated = await api<RecurringBill>(cookie, `/wallet/bills/${created.body.data!.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Sueldo neto", type: "expense" }),
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data?.name).toBe("Sueldo neto");
    expect(updated.body.data?.type).toBe("income");

    const incomeList = await api<RecurringBill[]>(cookie, "/wallet/bills?type=income");
    expect(incomeList.body.data?.map((b) => b.id)).toEqual([created.body.data?.id]);
    const defaultList = await api<RecurringBill[]>(cookie, "/wallet/bills");
    expect(defaultList.body.data).toEqual([]);
  });

  it("creates an income bill already paid and returns it in expectedIncome, not paidBills", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-income-paid"));
    const created = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income", paidOn: "2026-04-03" }),
    });
    expect(created.status).toBe(201);

    const { status, body } = await api<WalletDashboard>(cookie, "/wallet/dashboard?month=2026-04");
    expect(status).toBe(200);
    expect(body.data?.pendingBills).toEqual([]);
    expect(body.data?.paidBills).toEqual([]);
    expect(body.data?.expectedIncome).toHaveLength(1);
    expect(body.data?.expectedIncome[0]).toMatchObject({
      billId: created.body.data?.id,
      name: "Sueldo",
      amount: 300000,
      currency: "PEN",
      status: "confirmed",
      entryId: expect.any(String),
    });
    expect(new Date(body.data!.expectedIncome[0]!.paidAt!).toISOString()).toBe(
      "2026-04-03T00:00:00.000Z",
    );
    expect(body.data?.totalIn).toBe(300000);
    expect(body.data?.totalOut).toBe(0);
    expect(body.data?.totalsByCurrency).toEqual([
      { currency: "PEN", totalIn: 300000, totalOut: 0 },
    ]);
  });

  it("keeps unpaid income pending until confirmed and lets it be unconfirmed", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-income-pending"));
    const month = currentMonth();
    const created = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(created.status).toBe(201);

    const pending = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(pending.status).toBe(200);
    expect(pending.body.data?.pendingBills).toEqual([]);
    expect(pending.body.data?.expectedIncome).toHaveLength(1);
    const pendingCard = pending.body.data!.expectedIncome[0]!;
    expect(pendingCard).toMatchObject({
      billId: created.body.data?.id,
      name: "Sueldo",
      status: "pending",
      paidAt: null,
    });
    expect(pendingCard.entryId).toBeTypeOf("string");
    expect(pending.body.data?.totalIn).toBe(0);

    const confirm = await api<LedgerEntry>(
      cookie,
      `/wallet/entries/${pendingCard.entryId}/confirm`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      },
    );
    expect(confirm.status).toBe(200);

    const confirmed = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(confirmed.body.data?.expectedIncome[0]).toMatchObject({ status: "confirmed" });
    expect(confirmed.body.data?.expectedIncome[0]?.paidAt).toBeTypeOf("string");
    expect(confirmed.body.data?.totalIn).toBe(300000);
    expect(confirmed.body.data?.totalOut).toBe(0);

    const unconfirm = await api<{ ok: boolean }>(
      cookie,
      `/wallet/bill-entries/${pendingCard.entryId}/unconfirm`,
      { method: "POST" },
    );
    expect(unconfirm.status).toBe(200);

    const afterUndo = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(afterUndo.body.data?.expectedIncome[0]).toMatchObject({
      status: "pending",
      paidAt: null,
    });
    expect(afterUndo.body.data?.totalIn).toBe(0);
  });

  it("shows the month override on a pending income card in the dashboard", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-income-override-dashboard"));
    const month = currentMonth();
    const created = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(created.status).toBe(201);

    const before = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(before.status).toBe(200);
    const card = before.body.data!.expectedIncome[0]!;
    expect(card.amount).toBe(300000);

    const override = await api<unknown>(
      cookie,
      `/wallet/bill-entries/${card.billEntryId}/override`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountOverride: 350000, note: "Sueldo neto" }),
      },
    );
    expect(override.status).toBe(200);

    const after = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(after.status).toBe(200);
    expect(after.body.data?.expectedIncome[0]).toMatchObject({
      billId: created.body.data?.id,
      amount: 350000,
      baseAmount: 300000,
      note: "Sueldo neto",
      status: "pending",
      paidAt: null,
    });
  });

  it("confirms a pending income card without an explicit amount using the month override", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-income-override-confirm"));
    const month = currentMonth();
    const created = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(created.status).toBe(201);

    const before = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(before.status).toBe(200);
    const card = before.body.data!.expectedIncome[0]!;

    const override = await api<unknown>(
      cookie,
      `/wallet/bill-entries/${card.billEntryId}/override`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountOverride: 350000, note: "Sueldo neto" }),
      },
    );
    expect(override.status).toBe(200);

    const confirm = await api<LedgerEntry>(cookie, `/wallet/entries/${card.entryId}/confirm`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(confirm.status).toBe(200);
    expect(confirm.body.data?.amount).toBe(350000);

    const after = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(after.status).toBe(200);
    expect(after.body.data?.expectedIncome[0]).toMatchObject({
      amount: 350000,
      status: "confirmed",
    });
    expect(after.body.data?.expectedIncome[0]?.paidAt).toBeTypeOf("string");
    expect(after.body.data?.totalIn).toBe(350000);
    expect(after.body.data?.totalOut).toBe(0);
    expect(after.body.data?.totalsByCurrency).toEqual([
      { currency: "PEN", totalIn: 350000, totalOut: 0 },
    ]);
  });

  it("shows the override instead of the stale ledger values after unconfirming an income card", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-income-unconfirm-override"));
    const month = currentMonth();
    const created = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(created.status).toBe(201);

    const before = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(before.status).toBe(200);
    const card = before.body.data!.expectedIncome[0]!;

    const confirm = await api<LedgerEntry>(cookie, `/wallet/entries/${card.entryId}/confirm`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 320000, note: "Adelanto" }),
    });
    expect(confirm.status).toBe(200);

    const unconfirm = await api<{ ok: boolean }>(
      cookie,
      `/wallet/bill-entries/${card.entryId}/unconfirm`,
      { method: "POST" },
    );
    expect(unconfirm.status).toBe(200);

    const override = await api<unknown>(
      cookie,
      `/wallet/bill-entries/${card.billEntryId}/override`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountOverride: 350000, note: "Sueldo neto" }),
      },
    );
    expect(override.status).toBe(200);

    const after = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
    expect(after.status).toBe(200);
    expect(after.body.data?.expectedIncome[0]).toMatchObject({
      amount: 350000,
      baseAmount: 300000,
      note: "Sueldo neto",
      status: "pending",
      paidAt: null,
    });
    expect(after.body.data?.totalIn).toBe(0);
  });

  it("creates monthly entries for both types once when the dashboard loads twice", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("wallet-income-idempotent"));
    const month = currentMonth();
    const income = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...incomeBody, type: "income" }),
    });
    expect(income.status).toBe(201);
    const expense = await api<RecurringBill>(cookie, "/wallet/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Luz",
        amount: 11240,
        currency: "PEN",
        category: "services",
        dueDayOfMonth: 1,
      }),
    });
    expect(expense.status).toBe(201);

    for (let i = 0; i < 2; i++) {
      const dashboard = await api<WalletDashboard>(cookie, `/wallet/dashboard?month=${month}`);
      expect(dashboard.status).toBe(200);
      expect(dashboard.body.data?.pendingBills.map((b) => b.name)).toEqual(["Luz"]);
      expect(dashboard.body.data?.expectedIncome.map((b) => b.name)).toEqual(["Sueldo"]);
    }

    const entries = await api<LedgerEntry[]>(cookie, `/wallet/entries?month=${month}`);
    expect(entries.status).toBe(200);
    const recurringEntries = (entries.body.data ?? []).filter((e) => e.source === "recurring_bill");
    expect(recurringEntries).toHaveLength(2);
    expect(recurringEntries.map((e) => e.type).sort()).toEqual(["expense", "income"]);
  });
});
