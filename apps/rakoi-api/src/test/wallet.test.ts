import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail } from "./helpers";
import { api } from "./support";

type RecurringBill = { id: string; name: string; amount: number; active: boolean };
type LedgerEntry = { id: string; type: string; amount: number; description: string };
type WalletDashboard = {
  month: string;
  totalIn: number;
  totalOut: number;
  pendingBills: unknown[];
  recentEntries: unknown[];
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
