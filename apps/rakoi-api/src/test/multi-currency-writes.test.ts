import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { expenseTable, paymentTable, settlementTable } from "@rakoi/infra-db/schemas";
import { signUpAndGetCookie, uniqueEmail, uniqueName, type AuthCookie } from "./helpers";
import {
  addOfflineMember,
  api,
  createGroup,
  getDetail,
  type Expense,
  type Payment,
  type Settlement,
} from "./support";

const db = createDatabaseClient(process.env.DATABASE_URL!);

type LedgerEntry = {
  id: string;
  amount: number;
  currency: string;
  sourceId: string | null;
  syncStatus: string;
};

async function twoMemberGroup(
  cookie: AuthCookie,
  label: string,
  opts: { currencyCode?: string } = {},
) {
  const group = await createGroup(cookie, uniqueName(label), undefined, opts.currencyCode);
  const detail = await getDetail(cookie, group.id);
  const offlineMemberId = await addOfflineMember(cookie, group.id, "Offline Member");
  return { groupId: group.id, creatorMemberId: detail.currentMemberId, offlineMemberId };
}

async function postExpense(
  cookie: AuthCookie,
  groupId: string,
  memberId: string,
  opts: { amount?: number; currencyCode?: string; description?: string } = {},
) {
  const amount = opts.amount ?? 1000;
  const payload: Record<string, unknown> = {
    groupId,
    description: opts.description ?? "Expense",
    amount,
    splitType: "even",
    payers: [{ memberId, amount }],
  };
  if (opts.currencyCode !== undefined) payload.currencyCode = opts.currencyCode;
  return api<Expense>(cookie, `/groups/${groupId}/expenses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function putExpense(
  cookie: AuthCookie,
  groupId: string,
  expenseId: string,
  memberId: string,
  opts: { amount?: number; currencyCode?: string; description?: string } = {},
) {
  const amount = opts.amount ?? 1000;
  const payload: Record<string, unknown> = {
    groupId,
    expenseId,
    description: opts.description ?? "Updated",
    amount,
    splitType: "even",
    payers: [{ memberId, amount }],
  };
  if (opts.currencyCode !== undefined) payload.currencyCode = opts.currencyCode;
  return api<Expense>(cookie, `/groups/${groupId}/expenses/${expenseId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/**
 * A group-currency expense (PEN unless `groupCurrency` says otherwise) paid by
 * the creator and an offline debtor, plus a confirmed payment recorded by the
 * creditor. The caller mutates the payment or settlement to cover each lock edge.
 */
async function expenseWithPayment(
  label: string,
  opts: { fromCurrency?: string; groupCurrency?: string; expenseCurrency?: string } = {},
) {
  const cookie = await signUpAndGetCookie(uniqueEmail(label));
  const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(cookie, label, {
    currencyCode: opts.groupCurrency,
  });
  const expense = await postExpense(cookie, groupId, creatorMemberId, {
    amount: 2000,
    ...(opts.expenseCurrency !== undefined ? { currencyCode: opts.expenseCurrency } : {}),
  });
  if (expense.status !== 201 || !expense.body.data) {
    throw new Error(`createExpense failed: ${expense.status} ${JSON.stringify(expense.body)}`);
  }
  const debtCurrency = opts.fromCurrency === undefined ? "PEN" : opts.fromCurrency;
  const settlementBody: Record<string, unknown> = {
    groupId,
    debtorId: offlineMemberId,
    creditorId: creatorMemberId,
    amount: 1000,
  };
  if (opts.fromCurrency !== undefined) {
    settlementBody.fromCurrency = debtCurrency;
    settlementBody.toCurrency = debtCurrency;
  }
  const settlement = await api<Settlement>(cookie, `/groups/${groupId}/settlements`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settlementBody),
  });
  if (settlement.status !== 201 || !settlement.body.data) {
    throw new Error(
      `createSettlement failed: ${settlement.status} ${JSON.stringify(settlement.body)}`,
    );
  }
  const payment = await api<Payment>(
    cookie,
    `/groups/${groupId}/settlements/${settlement.body.data.id}/payments`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        settlementId: settlement.body.data.id,
        amount: 1000,
        method: "cash",
      }),
    },
  );
  if (payment.status !== 201 || !payment.body.data) {
    throw new Error(`createPayment failed: ${payment.status} ${JSON.stringify(payment.body)}`);
  }
  return {
    cookie,
    groupId,
    creatorMemberId,
    offlineMemberId,
    expenseId: expense.body.data.id,
    settlementId: settlement.body.data.id,
    paymentId: payment.body.data.id,
  };
}

/**
 * Inserts a cross-currency settlement and a confirmed payment directly, since
 * the API validates the open balance before creating a cross-currency settlement.
 */
async function insertCrossCurrencyPayment(opts: {
  groupId: string;
  debtorId: string;
  creditorId: string;
  fromCurrency: string;
  toCurrency: string;
}) {
  const settlementId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const createdAt = new Date(Date.now() + 60_000);
  await db.insert(settlementTable).values({
    id: settlementId,
    groupId: opts.groupId,
    debtorId: opts.debtorId,
    creditorId: opts.creditorId,
    originalAmount: 1000,
    remainingAmount: 0,
    status: "settled",
    fromCurrency: opts.fromCurrency,
    toCurrency: opts.toCurrency,
    rate: "3.7",
    rateSource: "manual",
    createdAt,
  });
  await db.insert(paymentTable).values({
    id: paymentId,
    settlementId,
    amount: 1000,
    method: "cash",
    status: "confirmed",
    submittedBy: opts.creditorId,
    confirmedAt: createdAt,
    createdAt,
  });
  return { settlementId, paymentId };
}

describe("expense currency on create and update", () => {
  it("creates an expense in USD inside a PEN group", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-create-usd"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "CreateUsd");

    const created = await postExpense(cookie, groupId, creatorMemberId, {
      amount: 2500,
      currencyCode: "USD",
    });

    expect(created.status).toBe(201);
    expect(created.body.data?.currencyCode).toBe("USD");
    expect(created.body.data?.amount).toBe(2500);

    const balances = await api<{
      balancesByCurrency?: Array<{ memberId: string; currency: string; amountMinor: number }>;
    }>(cookie, `/groups/${groupId}/balances`);
    expect(balances.body.data?.balancesByCurrency).toEqual(
      expect.arrayContaining([expect.objectContaining({ currency: "USD", amountMinor: 1250 })]),
    );
  });

  it("uses the group's currency when create sends none", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-create-default"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "CreateDefault");

    const created = await postExpense(cookie, groupId, creatorMemberId, { amount: 1200 });

    expect(created.status).toBe(201);
    expect(created.body.data?.currencyCode).toBe("PEN");
  });

  it("uses a non-PEN group's currency when create sends none", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-create-default-usd"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "CreateDefaultUsd", {
      currencyCode: "USD",
    });

    const created = await postExpense(cookie, groupId, creatorMemberId, { amount: 1200 });

    expect(created.status).toBe(201);
    expect(created.body.data?.currencyCode).toBe("USD");
  });

  it("changes the currency without converting the typed amount", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-update-retype"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "Retype");
    const created = await postExpense(cookie, groupId, creatorMemberId, { amount: 1250 });

    const updated = await putExpense(cookie, groupId, created.body.data!.id, creatorMemberId, {
      amount: 500,
      currencyCode: "JPY",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("JPY");
    expect(updated.body.data?.amount).toBe(500);
  });

  it("keeps the expense's currency when update sends none", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-update-keep"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "Keep");
    const created = await postExpense(cookie, groupId, creatorMemberId, {
      amount: 1000,
      currencyCode: "USD",
    });

    const updated = await putExpense(cookie, groupId, created.body.data!.id, creatorMemberId, {
      amount: 1500,
      description: "Changed",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("USD");
    expect(updated.body.data?.amount).toBe(1500);
  });
});

describe("expense currency lock", () => {
  it("blocks changing currency when a confirmed payment exists in the old currency and leaves the expense, payers and splits untouched", async () => {
    const { cookie, groupId, creatorMemberId, expenseId } = await expenseWithPayment(
      "mc-lock-confirmed",
      { fromCurrency: "PEN" },
    );

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 5000,
      currencyCode: "USD",
      description: "Should not apply",
    });

    expect(updated.status).toBe(409);
    expect(updated.body as unknown as { code: string }).toMatchObject({
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });
    const balances = await api<{
      expenses: Array<{
        id: string;
        description: string;
        amount: number;
        currencyCode?: string;
        paidBy: Array<{ memberId: string; amount: number }>;
        splits: Array<{ memberId: string; amount: number }>;
      }>;
    }>(cookie, `/groups/${groupId}/balances`);
    const expense = balances.body.data?.expenses.find((e) => e.id === expenseId);
    expect(expense?.currencyCode).toBe("PEN");
    expect(expense?.amount).toBe(2000);
    expect(expense?.description).toBe("Expense");
    expect(expense?.paidBy).toEqual([
      expect.objectContaining({ memberId: creatorMemberId, amount: 2000 }),
    ]);
    expect(expense?.splits.map((s) => s.amount).sort((a, b) => a - b)).toEqual([1000, 1000]);
  });

  it("blocks changing currency when a submitted payment exists in the old currency", async () => {
    const { cookie, groupId, creatorMemberId, expenseId, paymentId } = await expenseWithPayment(
      "mc-lock-submitted",
      { fromCurrency: "PEN" },
    );
    await db
      .update(paymentTable)
      .set({ status: "payment_submitted" })
      .where(eq(paymentTable.id, paymentId));

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(409);
    expect(updated.body as unknown as { code: string }).toMatchObject({
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });
  });

  it("blocks when the settlement has no from_currency, reading it as the group's", async () => {
    const { cookie, groupId, creatorMemberId, expenseId } = await expenseWithPayment(
      "mc-lock-null-currency",
      { fromCurrency: undefined },
    );

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(409);
    expect(updated.body as unknown as { code: string }).toMatchObject({
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });
  });

  it("coalesces a NULL from_currency to a non-PEN group's currency", async () => {
    const { cookie, groupId, creatorMemberId, expenseId } = await expenseWithPayment(
      "mc-lock-null-currency-usd",
      { groupCurrency: "USD" },
    );

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "EUR",
    });

    expect(updated.status).toBe(409);
    expect(updated.body as unknown as { code: string }).toMatchObject({
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });
  });

  it("does not block when the only payment is disputed", async () => {
    const { cookie, groupId, creatorMemberId, expenseId, paymentId } = await expenseWithPayment(
      "mc-lock-disputed",
      { fromCurrency: "PEN" },
    );
    await db.update(paymentTable).set({ status: "disputed" }).where(eq(paymentTable.id, paymentId));

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("USD");
  });

  it("does not block when the payment is deleted", async () => {
    const { cookie, groupId, creatorMemberId, expenseId, paymentId } = await expenseWithPayment(
      "mc-lock-deleted-payment",
      { fromCurrency: "PEN" },
    );
    await db
      .update(paymentTable)
      .set({ deletedAt: new Date() })
      .where(eq(paymentTable.id, paymentId));

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("USD");
  });

  it("does not block when the settlement is deleted", async () => {
    const { cookie, groupId, creatorMemberId, expenseId, settlementId } = await expenseWithPayment(
      "mc-lock-deleted-settlement",
      { fromCurrency: "PEN" },
    );
    await db
      .update(settlementTable)
      .set({ deletedAt: new Date() })
      .where(eq(settlementTable.id, settlementId));

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("USD");
  });

  it("does not block when the payment is older than the expense", async () => {
    const { cookie, groupId, creatorMemberId, expenseId, paymentId } = await expenseWithPayment(
      "mc-lock-older",
      { fromCurrency: "PEN" },
    );
    await db
      .update(paymentTable)
      .set({ createdAt: new Date(0) })
      .where(eq(paymentTable.id, paymentId));

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("USD");
  });

  it("blocks when the payment's created_at equals the expense's created_at", async () => {
    const { cookie, groupId, creatorMemberId, expenseId, paymentId } = await expenseWithPayment(
      "mc-lock-equal-timestamp",
      { fromCurrency: "PEN" },
    );
    const [expenseRow] = await db
      .select({ createdAt: expenseTable.createdAt })
      .from(expenseTable)
      .where(eq(expenseTable.id, expenseId));
    await db
      .update(paymentTable)
      .set({ createdAt: expenseRow!.createdAt })
      .where(eq(paymentTable.id, paymentId));

    const updated = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });

    expect(updated.status).toBe(409);
    expect(updated.body as unknown as { code: string }).toMatchObject({
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });
  });

  it("does not block when the only payment is in another currency", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-lock-other-currency"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(
      cookie,
      "OtherCurrency",
    );
    const penExpense = await postExpense(cookie, groupId, creatorMemberId, { amount: 2000 });
    await postExpense(cookie, groupId, creatorMemberId, { amount: 2000, currencyCode: "USD" });
    const settlement = await api<Settlement>(cookie, `/groups/${groupId}/settlements`, {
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
    const payment = await api<Payment>(
      cookie,
      `/groups/${groupId}/settlements/${settlement.body.data!.id}/payments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          settlementId: settlement.body.data!.id,
          amount: 1000,
          method: "cash",
        }),
      },
    );
    expect(payment.body.data?.status).toBe("confirmed");

    const updated = await putExpense(cookie, groupId, penExpense.body.data!.id, creatorMemberId, {
      amount: 2000,
      currencyCode: "EUR",
    });

    expect(updated.status).toBe(200);
    expect(updated.body.data?.currencyCode).toBe("EUR");
  });

  it("matches a cross-currency settlement's from_currency, not its to_currency", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-lock-cross-currency"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(
      cookie,
      "CrossCurrency",
    );
    const usdExpense = await postExpense(cookie, groupId, creatorMemberId, {
      amount: 2000,
      currencyCode: "USD",
    });
    const penExpense = await postExpense(cookie, groupId, creatorMemberId, { amount: 2000 });
    await insertCrossCurrencyPayment({
      groupId,
      debtorId: offlineMemberId,
      creditorId: creatorMemberId,
      fromCurrency: "USD",
      toCurrency: "PEN",
    });

    const blocked = await putExpense(cookie, groupId, usdExpense.body.data!.id, creatorMemberId, {
      amount: 2000,
      currencyCode: "EUR",
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body as unknown as { code: string }).toMatchObject({
      code: "CURRENCY_LOCKED_BY_SETTLEMENTS",
    });

    const allowed = await putExpense(cookie, groupId, penExpense.body.data!.id, creatorMemberId, {
      amount: 2000,
      currencyCode: "EUR",
    });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data?.currencyCode).toBe("EUR");
  });

  it("never blocks editing another field or sending the same currency", async () => {
    const { cookie, groupId, creatorMemberId, expenseId } = await expenseWithPayment(
      "mc-lock-same-currency",
      { fromCurrency: "PEN" },
    );

    const sameCurrency = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2000,
      currencyCode: "PEN",
      description: "Same currency",
    });
    expect(sameCurrency.status).toBe(200);

    const noCurrency = await putExpense(cookie, groupId, expenseId, creatorMemberId, {
      amount: 2200,
      description: "Only the amount",
    });
    expect(noCurrency.status).toBe(200);
    expect(noCurrency.body.data?.amount).toBe(2200);
    expect(noCurrency.body.data?.currencyCode).toBe("PEN");
  });
});

describe("wallet sync copies the expense currency", () => {
  async function waitForEntry(
    cookie: AuthCookie,
    expenseId: string,
    predicate: (entry: LedgerEntry) => boolean = () => true,
  ) {
    for (let i = 0; i < 40; i++) {
      const entries = await api<LedgerEntry[]>(cookie, "/wallet/entries");
      const entry = entries.body.data?.find((e) => e.sourceId === expenseId);
      if (entry && predicate(entry)) return entry;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No matching ledger entry found for expense ${expenseId}`);
  }

  it("updates the entry amount and currency from the expense", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mc-sync-currency"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie, "SyncCurrency");
    const created = await postExpense(cookie, groupId, creatorMemberId, { amount: 1000 });
    const entry = await waitForEntry(cookie, created.body.data!.id);
    expect(entry.currency).toBe("PEN");
    expect(entry.amount).toBe(500);

    const updated = await putExpense(cookie, groupId, created.body.data!.id, creatorMemberId, {
      amount: 1200,
      currencyCode: "USD",
    });
    expect(updated.status).toBe(200);
    await waitForEntry(cookie, created.body.data!.id, (row) => row.syncStatus === "out_of_sync");

    const synced = await api<LedgerEntry>(cookie, `/wallet/entries/${entry.id}/sync`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(synced.status).toBe(200);
    expect(synced.body.data?.currency).toBe("USD");
    expect(synced.body.data?.amount).toBe(600);
    expect(synced.body.data?.syncStatus).toBe("synced");
  });
});
