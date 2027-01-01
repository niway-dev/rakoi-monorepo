import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { shareSnapshotSchema } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { expenseTable } from "@rakoi/infra-db/schemas";
import { signUpAndGetCookie, uniqueEmail, uniqueName, type AuthCookie } from "./helpers";
import { addOfflineMember, api, createGroup, getBalances, getDetail } from "./support";

type CurrencyAmount = { currency: string; amountMinor: number };

type GroupSummaryRow = {
  id: string;
  currencyCode: string;
  totalExpenses: number;
  userBalance: number;
  userBalancesByCurrency?: CurrencyAmount[];
  totalExpensesByCurrency?: CurrencyAmount[];
};

type GroupDetailRow = {
  group: {
    id: string;
    currencyCode: string;
    totalExpenses: number;
    userBalance: number;
    balancesByCurrency?: CurrencyAmount[];
    totalExpensesByCurrency?: CurrencyAmount[];
  };
};

type BalancesRow = {
  totalExpenses: number;
  memberBreakdown: Array<{
    memberId: string;
    totalPaid: number;
    totalOwed: number;
    balance: number;
  }>;
  simplifiedDebts: Array<{ fromMemberId: string; toMemberId: string; amount: number }>;
  balancesByCurrency?: Array<{ memberId: string; currency: string; amountMinor: number }>;
  simplifiedDebtsByCurrency?: Array<{
    fromMemberId: string;
    toMemberId: string;
    currency: string;
    amountMinor: number;
  }>;
};

const db = createDatabaseClient(process.env.DATABASE_URL!);

async function twoMemberGroup(cookie: AuthCookie, label: string) {
  const group = await createGroup(cookie, uniqueName(label));
  const detail = await getDetail(cookie, group.id);
  const offlineMemberId = await addOfflineMember(cookie, group.id, "Offline Member");
  return { groupId: group.id, creatorMemberId: detail.currentMemberId, offlineMemberId };
}

async function createExpense(
  cookie: AuthCookie,
  groupId: string,
  memberId: string,
  amount: number,
  currency: "PEN" | "USD" = "PEN",
): Promise<string> {
  const res = await api<{ id: string }>(cookie, `/groups/${groupId}/expenses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      groupId,
      description: `${currency} expense`,
      amount,
      splitType: "even",
      payers: [{ memberId, amount }],
    }),
  });
  if (res.status !== 201 || !res.body.data?.id) {
    throw new Error(`createExpense failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  if (currency !== "PEN") {
    await db
      .update(expenseTable)
      .set({ currencyCode: currency })
      .where(eq(expenseTable.id, res.body.data.id));
  }
  return res.body.data.id;
}

/** The group list does not promise an order between currencies. */
const byCurrency = (rows: CurrencyAmount[] = []) =>
  [...rows].sort((a, b) => a.currency.localeCompare(b.currency));

describe("multi-currency reads", () => {
  it("keeps old fields in the group currency and adds every currency in the new fields", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-reads"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(cookie, "Reads");

    // PEN 1000 paid by creator → creator +500 PEN, offline -500 PEN.
    // USD 2000 paid by creator → creator +1000 USD, offline -1000 USD (set directly: choosing
    // the currency of an expense ships in the write-side step).
    await createExpense(cookie, groupId, creatorMemberId, 1000, "PEN");
    await createExpense(cookie, groupId, creatorMemberId, 2000, "USD");

    const groups = await api<GroupSummaryRow[]>(cookie, "/groups");
    const summary = groups.body.data?.find((g) => g.id === groupId);
    expect(summary).toBeDefined();
    expect(summary?.userBalance).toBe(500);
    expect(summary?.totalExpenses).toBe(1000);
    expect(byCurrency(summary?.userBalancesByCurrency)).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
    expect(summary?.totalExpensesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 2000 },
    ]);

    const detail = await api<GroupDetailRow>(cookie, `/groups/${groupId}`);
    expect(detail.body.data?.group.userBalance).toBe(500);
    expect(detail.body.data?.group.totalExpenses).toBe(1000);
    expect(detail.body.data?.group.balancesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 1000 },
    ]);
    expect(detail.body.data?.group.totalExpensesByCurrency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 2000 },
    ]);

    const balances = (await getBalances(cookie, groupId)) as BalancesRow;
    expect(balances.totalExpenses).toBe(1000);
    // Members come back in no guaranteed order.
    expect(balances.memberBreakdown).toHaveLength(2);
    expect(balances.memberBreakdown).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ memberId: creatorMemberId, totalPaid: 1000, balance: 500 }),
        expect.objectContaining({ memberId: offlineMemberId, totalPaid: 0, balance: -500 }),
      ]),
    );
    expect(balances.simplifiedDebts).toEqual([
      expect.objectContaining({
        fromMemberId: offlineMemberId,
        toMemberId: creatorMemberId,
        amount: 500,
      }),
    ]);
    expect(balances.balancesByCurrency).toEqual(
      expect.arrayContaining([
        { memberId: creatorMemberId, currency: "PEN", amountMinor: 500 },
        { memberId: offlineMemberId, currency: "PEN", amountMinor: -500 },
        { memberId: creatorMemberId, currency: "USD", amountMinor: 1000 },
        { memberId: offlineMemberId, currency: "USD", amountMinor: -1000 },
      ]),
    );
    expect(balances.simplifiedDebtsByCurrency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: "PEN", amountMinor: 500 }),
        expect.objectContaining({ currency: "USD", amountMinor: 1000 }),
      ]),
    );

    const share = await api<{ slug: string }>(cookie, `/sharing/${groupId}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId }),
    });
    expect(share.status).toBe(201);
    const snapshotRes = await api<{ snapshot: string }>(
      cookie,
      `/sharing/${share.body.data!.slug}`,
    );
    const snapshot = shareSnapshotSchema.parse(JSON.parse(snapshotRes.body.data!.snapshot));
    expect(snapshot.total_expenses).toBe(1000);
    expect(snapshot.members).toHaveLength(2);
    expect(snapshot.members.map((m) => ({ id: m.member_id, balance: m.balance }))).toEqual(
      expect.arrayContaining([
        { id: creatorMemberId, balance: 500 },
        { id: offlineMemberId, balance: -500 },
      ]),
    );
    expect(snapshot.settlements).toEqual([
      expect.objectContaining({ from_member_id: offlineMemberId, amount: 500 }),
    ]);
    expect(snapshot.total_expenses_by_currency).toEqual([
      { currency: "PEN", amountMinor: 1000 },
      { currency: "USD", amountMinor: 2000 },
    ]);
    expect(snapshot.balances_by_currency).toEqual(
      expect.arrayContaining([
        { member_id: creatorMemberId, currency: "PEN", amountMinor: 500 },
        { member_id: creatorMemberId, currency: "USD", amountMinor: 1000 },
      ]),
    );
    expect(snapshot.simplified_debts_by_currency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: "PEN", amountMinor: 500 }),
        expect.objectContaining({ currency: "USD", amountMinor: 1000 }),
      ]),
    );
  });

  it("leaves the PEN debt intact after a confirmed USD payment", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-usd-payment"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(
      cookie,
      "UsdPayment",
    );

    await createExpense(cookie, groupId, creatorMemberId, 1000, "PEN");
    await createExpense(cookie, groupId, creatorMemberId, 2000, "USD");

    const settlement = await api<{ id: string }>(cookie, `/groups/${groupId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        debtorId: offlineMemberId,
        creditorId: creatorMemberId,
        amount: 1000,
        fromCurrency: "USD",
        toCurrency: "USD",
      }),
    });
    expect(settlement.status).toBe(201);
    const payment = await api<{ status: string }>(
      cookie,
      `/groups/${groupId}/settlements/${settlement.body.data!.id}/payments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          settlementId: settlement.body.data!.id,
          amount: 400,
          method: "cash",
        }),
      },
    );
    expect(payment.body.data?.status).toBe("confirmed");

    const balances = (await getBalances(cookie, groupId)) as BalancesRow;
    expect(balances.totalExpenses).toBe(1000);
    expect(balances.memberBreakdown.find((m) => m.memberId === creatorMemberId)?.balance).toBe(500);
    expect(balances.simplifiedDebts).toEqual([
      expect.objectContaining({
        fromMemberId: offlineMemberId,
        toMemberId: creatorMemberId,
        amount: 500,
      }),
    ]);
    expect(balances.balancesByCurrency).toEqual(
      expect.arrayContaining([
        { memberId: creatorMemberId, currency: "PEN", amountMinor: 500 },
        { memberId: offlineMemberId, currency: "PEN", amountMinor: -500 },
        { memberId: creatorMemberId, currency: "USD", amountMinor: 600 },
        { memberId: offlineMemberId, currency: "USD", amountMinor: -600 },
      ]),
    );
    expect(balances.simplifiedDebtsByCurrency).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: "PEN", amountMinor: 500 }),
        expect.objectContaining({ currency: "USD", amountMinor: 600 }),
      ]),
    );

    const groups = await api<GroupSummaryRow[]>(cookie, "/groups");
    const summary = groups.body.data?.find((g) => g.id === groupId);
    expect(summary?.userBalance).toBe(500);
    expect(byCurrency(summary?.userBalancesByCurrency)).toEqual([
      { currency: "PEN", amountMinor: 500 },
      { currency: "USD", amountMinor: 600 },
    ]);
  });

  it("returns money sums above the 32-bit limit as numbers", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-overflow"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "Overflow");

    await createExpense(cookie, groupId, creatorMemberId, 1_500_000_000, "PEN");
    await createExpense(cookie, groupId, creatorMemberId, 1_500_000_000, "PEN");

    const balances = (await getBalances(cookie, groupId)) as BalancesRow;
    expect(typeof balances.totalExpenses).toBe("number");
    expect(balances.totalExpenses).toBe(3_000_000_000);
    const creator = balances.memberBreakdown.find((m) => m.memberId === creatorMemberId);
    expect(typeof creator?.totalPaid).toBe("number");
    expect(creator?.totalPaid).toBe(3_000_000_000);
    expect(typeof creator?.balance).toBe("number");

    const groups = await api<GroupSummaryRow[]>(cookie, "/groups");
    const summary = groups.body.data?.find((g) => g.id === groupId);
    expect(typeof summary?.totalExpenses).toBe("number");
    expect(summary?.totalExpenses).toBe(3_000_000_000);

    // A separate user keeps the wallet total free of the ledger entries that
    // createExpense writes in the background for the group creator.
    const walletCookie = await signUpAndGetCookie(uniqueEmail("mc-overflow-wallet"));
    const today = new Date().toISOString();
    for (const description of ["Big one", "Big two"]) {
      const entry = await api<{ id: string }>(walletCookie, "/wallet/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "expense",
          amount: 1_500_000_000,
          currency: "PEN",
          category: "other",
          description,
          date: today,
        }),
      });
      expect(entry.status).toBe(201);
    }
    const dashboard = await api<{
      totalOut: number;
      totalsByCurrency: Array<{ currency: string; totalOut: number }>;
    }>(walletCookie, "/wallet/dashboard");
    expect(typeof dashboard.body.data?.totalOut).toBe("number");
    expect(dashboard.body.data?.totalOut).toBe(3_000_000_000);
    const pen = dashboard.body.data?.totalsByCurrency.find((t) => t.currency === "PEN");
    expect(typeof pen?.totalOut).toBe("number");
    expect(pen?.totalOut).toBe(3_000_000_000);
  });
});
