import { describe, expect, it } from "vitest";
import { signUpAndGetCookie, uniqueEmail, uniqueName, type AuthCookie } from "./helpers";
import {
  addOfflineMember,
  api,
  createGroup,
  getBalances,
  getDetail,
  type Expense,
} from "./support";

// Build a two-member group: the auth'd user (creator) + an offline member.
// Returns the IDs needed to construct expenses.
async function twoMemberGroup(cookie: AuthCookie, label = "Expense") {
  const group = await createGroup(cookie, uniqueName(label));
  const detail = await getDetail(cookie, group.id);
  const creatorMemberId = detail.currentMemberId;
  const offlineMemberId = await addOfflineMember(cookie, group.id, "Offline Member");
  return { groupId: group.id, creatorMemberId, offlineMemberId };
}

describe("POST /api/v1/groups/{groupId}/expenses (createExpense)", () => {
  it("creates an even-split expense and updates balances", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("expense-even"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(cookie);

    const { status, body } = await api<Expense>(cookie, `/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        description: "Cena",
        amount: 2000, // S/20.00
        splitType: "even",
        payers: [{ memberId: creatorMemberId, amount: 2000 }],
      }),
    });

    expect(status).toBe(201);
    expect(body.error).toBeNull();
    expect(body.data?.amount).toBe(2000);
    expect(body.data?.description).toBe("Cena");
    expect(body.data?.splitType).toBe("even");

    const balances = await getBalances(cookie, groupId);
    expect(balances.totalExpenses).toBe(2000);
    expect(balances.expenses).toHaveLength(1);

    const creator = balances.memberBreakdown.find((m) => m.memberId === creatorMemberId);
    const offline = balances.memberBreakdown.find((m) => m.memberId === offlineMemberId);
    expect(creator?.totalPaid).toBe(2000);
    expect(creator?.balance).toBe(1000);
    expect(offline?.balance).toBe(-1000);
  });

  it("creates an amounts-split expense with explicit splits", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("expense-amounts"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(cookie);

    const { status, body } = await api<Expense>(cookie, `/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        description: "Mixed split",
        amount: 3000,
        splitType: "amounts",
        payers: [{ memberId: creatorMemberId, amount: 3000 }],
        splits: [
          { memberId: creatorMemberId, amount: 1000 },
          { memberId: offlineMemberId, amount: 2000 },
        ],
      }),
    });

    expect(status).toBe(201);
    expect(body.data?.splitType).toBe("amounts");

    const balances = await getBalances(cookie, groupId);
    const creator = balances.memberBreakdown.find((m) => m.memberId === creatorMemberId);
    expect(creator?.balance).toBe(2000);
  });

  it("rejects splits that don't sum to the total", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("expense-mismatch"));
    const { groupId, creatorMemberId, offlineMemberId } = await twoMemberGroup(cookie);

    const { status } = await api<Expense>(cookie, `/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        description: "Bad split",
        amount: 2000,
        splitType: "amounts",
        payers: [{ memberId: creatorMemberId, amount: 2000 }],
        splits: [
          { memberId: creatorMemberId, amount: 500 },
          { memberId: offlineMemberId, amount: 500 },
        ],
      }),
    });

    expect(status).toBeGreaterThanOrEqual(400);
    expect(status).toBeLessThan(500);
  });

  it("returns 401 without auth", async () => {
    const { status } = await api<Expense>(null, "/groups/any/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId: "any",
        description: "x",
        amount: 100,
        payers: [{ memberId: "x", amount: 100 }],
      }),
    });
    expect(status).toBe(401);
  });

  it("forbids non-members from posting expenses", async () => {
    const ownerCookie = await signUpAndGetCookie(uniqueEmail("expense-owner"));
    const outsiderCookie = await signUpAndGetCookie(uniqueEmail("expense-outsider"));
    const { groupId, creatorMemberId } = await twoMemberGroup(ownerCookie);

    const { status } = await api<Expense>(outsiderCookie, `/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        description: "Outsider expense",
        amount: 1000,
        payers: [{ memberId: creatorMemberId, amount: 1000 }],
      }),
    });

    expect([403, 404]).toContain(status);
  });
});

describe("PUT /api/v1/groups/{groupId}/expenses/{expenseId} (updateExpense)", () => {
  it("updates description and amount", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("expense-update"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie);

    const create = await api<Expense>(cookie, `/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        description: "Original",
        amount: 1000,
        payers: [{ memberId: creatorMemberId, amount: 1000 }],
      }),
    });
    const expenseId = create.body.data?.id;
    expect(expenseId).toBeTruthy();

    const update = await api<Expense>(cookie, `/groups/${groupId}/expenses/${expenseId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        expenseId,
        description: "Updated",
        amount: 1500,
        payers: [{ memberId: creatorMemberId, amount: 1500 }],
      }),
    });
    expect(update.status).toBe(200);
    expect(update.body.data?.description).toBe("Updated");
    expect(update.body.data?.amount).toBe(1500);

    const balances = await getBalances(cookie, groupId);
    expect(balances.totalExpenses).toBe(1500);
  });
});

describe("DELETE /api/v1/groups/{groupId}/expenses/{expenseId} (deleteExpense)", () => {
  it("removes the expense and zeroes its impact on balances", async () => {
    const cookie = await signUpAndGetCookie(uniqueEmail("expense-delete"));
    const { groupId, creatorMemberId } = await twoMemberGroup(cookie);

    const create = await api<Expense>(cookie, `/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupId,
        description: "To delete",
        amount: 4000,
        payers: [{ memberId: creatorMemberId, amount: 4000 }],
      }),
    });
    const expenseId = create.body.data?.id;
    expect(expenseId).toBeTruthy();

    const del = await api<{ deleted: boolean }>(
      cookie,
      `/groups/${groupId}/expenses/${expenseId}`,
      { method: "DELETE" },
    );
    expect(del.status).toBe(200);
    expect(del.body.data?.deleted).toBe(true);

    const balances = await getBalances(cookie, groupId);
    expect(balances.totalExpenses).toBe(0);
    expect(balances.expenses).toHaveLength(0);
  });
});
