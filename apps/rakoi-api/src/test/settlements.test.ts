import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail, uniqueName, type AuthCookie } from "./helpers";
import {
  addOfflineMember,
  api,
  createGroup,
  getBalances,
  getDetail,
  type Expense,
  type Payment,
  type Settlement,
} from "./support";

async function groupWithDebt(cookie: AuthCookie, amount = 2000) {
  const group = await createGroup(cookie, uniqueName("Settle"));
  const detail = await getDetail(cookie, group.id);
  const creatorMemberId = detail.currentMemberId;
  const offlineMemberId = await addOfflineMember(cookie, group.id, "Offline Debtor");

  // Creator pays the full amount; both split evenly so offline owes half.
  await api<Expense>(cookie, `/groups/${group.id}/expenses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      groupId: group.id,
      description: "Cena",
      amount,
      splitType: "even",
      payers: [{ memberId: creatorMemberId, amount }],
    }),
  });

  return { groupId: group.id, creatorMemberId, offlineMemberId };
}

describe("POST /api/v1/groups/{groupId}/settlements (createSettlement)", () => {
  it("creates a settlement for a debt", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("settle-create"));
    const { groupId, creatorMemberId, offlineMemberId } = await groupWithDebt(cookie, 2000);

    const { status, body } = await api<Settlement>(cookie, `/groups/${groupId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        debtorId: offlineMemberId,
        creditorId: creatorMemberId,
        amount: 1000,
      }),
    });

    expect(status).toBe(201);
    expect(body.data?.debtorId).toBe(offlineMemberId);
    expect(body.data?.creditorId).toBe(creatorMemberId);
    expect(body.data?.originalAmount).toBe(1000);
    expect(body.data?.remainingAmount).toBe(1000);
  });
});

describe("POST /api/v1/groups/{groupId}/mark-as-paid", () => {
  it("creates a settlement and a confirmed payment in one shot, zeroing the debt", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("mark-paid"));
    const { groupId, creatorMemberId, offlineMemberId } = await groupWithDebt(cookie, 2000);

    const { status, body } = await api<{ settlementId: string }>(
      cookie,
      `/groups/${groupId}/mark-as-paid`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          debtorId: offlineMemberId,
          creditorId: creatorMemberId,
          amount: 1000,
          method: "cash",
        }),
      },
    );

    expect(status).toBe(201);
    expect(typeof body.data?.settlementId).toBe("string");

    const balances = await getBalances(cookie, groupId);
    const creator = balances.memberBreakdown.find((m) => m.memberId === creatorMemberId);
    expect(creator?.balance).toBe(0);
  });
});

describe("POST /api/v1/groups/{groupId}/settlements/{id}/payments (createPayment)", () => {
  it("records a payment against an existing settlement", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("create-payment"));
    const { groupId, creatorMemberId, offlineMemberId } = await groupWithDebt(cookie, 2000);

    const settle = await api<Settlement>(cookie, `/groups/${groupId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        debtorId: offlineMemberId,
        creditorId: creatorMemberId,
        amount: 1000,
      }),
    });
    const settlementId = settle.body.data?.id;
    expect(settlementId).toBeTruthy();

    const pay = await api<Payment>(
      cookie,
      `/groups/${groupId}/settlements/${settlementId}/payments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          settlementId,
          amount: 500,
          method: "cash",
        }),
      },
    );

    expect(pay.status).toBe(201);
    expect(pay.body.data?.amount).toBe(500);
    expect(pay.body.data?.method).toBe("cash");
  });
});

describe("payment lifecycle", () => {
  it("auto-confirms a payment recorded by the creditor (one-user shortcut)", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("payment-auto-confirm"));
    const { groupId, creatorMemberId, offlineMemberId } = await groupWithDebt(cookie, 2000);

    const settle = await api<Settlement>(cookie, `/groups/${groupId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        debtorId: offlineMemberId,
        creditorId: creatorMemberId,
        amount: 1000,
      }),
    });
    const settlementId = settle.body.data?.id;

    const pay = await api<Payment>(
      cookie,
      `/groups/${groupId}/settlements/${settlementId}/payments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          settlementId,
          amount: 1000,
          method: "cash",
        }),
      },
    );
    expect(pay.status).toBe(201);
    expect(pay.body.data?.status).toBe("confirmed");

    // Re-confirming a payment that is already confirmed should fail with
    // BAD_REQUEST — the use case only accepts "submitted" payments.
    const confirm = await api<{ confirmed: boolean }>(
      cookie,
      `/payments/${pay.body.data?.id}/confirm`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: pay.body.data?.id }),
      },
    );
    expect(confirm.status).toBe(400);
  });
});
