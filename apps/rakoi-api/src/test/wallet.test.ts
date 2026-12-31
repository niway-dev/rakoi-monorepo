import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail, uniqueName } from "./helpers";
import { addOfflineMember, api, createGroup, getDetail } from "./support";

type RecurringBill = { id: string; name: string; amount: number; active: boolean };
type LedgerEntry = { id: string; type: string; amount: number; description: string };
type PaidBillCard = {
  entryId: string | null;
  billEntryId: string;
  billId: string;
  name: string;
  amount: number;
  currency: string;
  note: string | null;
  status: string;
  paidAt: string;
};

type WalletDashboard = {
  month: string;
  totalIn: number;
  totalOut: number;
  pendingBills: unknown[];
  paidBills: PaidBillCard[];
  totalsByCurrency: { currency: string; totalIn: number; totalOut: number }[];
  recentEntries: unknown[];
};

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
    expect(paid?.billEntryId).toBeTypeOf("string");

    const unconfirm = await api<{ ok: boolean }>(
      cookie,
      `/wallet/bill-entries/${paid!.billEntryId}/unconfirm`,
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
