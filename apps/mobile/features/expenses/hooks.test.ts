import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { walletKeys } from "@/features/wallet/query-keys";

const api = vi.hoisted(() => ({
  addOfflineMember: vi.fn(),
  createExpense: vi.fn(),
  createGroup: vi.fn(),
  createPayment: vi.fn(),
  createSettlement: vi.fn(),
  deleteExpense: vi.fn(),
  deleteGroup: vi.fn(),
  getGroupDetail: vi.fn(),
  getGroupExpenses: vi.fn(),
  listGroups: vi.fn(),
  removeGroupMember: vi.fn(),
  updateExpense: vi.fn(),
  updateGroup: vi.fn(),
}));

vi.mock("./api", () => api);

import { forgetDeletedGroup, groupKeys, settleDebt } from "./hooks";

const step = {
  groupId: "g1",
  debtorId: "me",
  creditorId: "m2",
  debtAmount: 2215,
  payAmount: 2215,
  method: "yape",
  fromCurrency: "USD",
};

describe("settleDebt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.createSettlement.mockResolvedValue({ id: "s1" });
    api.createPayment.mockResolvedValue({ id: "p1" });
  });

  it("sends the debt's currency when opening the settlement", async () => {
    await settleDebt("g1", step);
    expect(api.createSettlement).toHaveBeenCalledWith({
      groupId: "g1",
      debtorId: "me",
      creditorId: "m2",
      amount: 2215,
      fromCurrency: "USD",
    });
    expect(api.createPayment).toHaveBeenCalledWith({
      groupId: "g1",
      settlementId: "s1",
      amount: 2215,
      method: "yape",
      note: undefined,
    });
  });
});

describe("forgetDeletedGroup", () => {
  function cache() {
    const qc = new QueryClient();
    qc.setQueryData(groupKeys.all, [{ id: "g1" }, { id: "g2" }]);
    for (const id of ["g1", "g2"]) {
      qc.setQueryData(groupKeys.detail(id), { id });
      qc.setQueryData(groupKeys.expenses(id), { id });
    }
    qc.setQueryData(walletKeys.bills, []);
    return qc;
  }
  const invalidated = (qc: QueryClient, key: readonly unknown[]) =>
    qc.getQueryState(key)?.isInvalidated;

  it("drops the group from the list and its queries from the cache", () => {
    const qc = cache();
    forgetDeletedGroup(qc, "g1", () => {});
    expect(qc.getQueryData(groupKeys.all)).toEqual([{ id: "g2" }]);
    expect(qc.getQueryState(groupKeys.detail("g1"))).toBeUndefined();
    expect(qc.getQueryState(groupKeys.expenses("g1"))).toBeUndefined();
  });

  it("leaves the group screens once the list is updated and before dropping its queries", () => {
    const qc = cache();
    const leave = vi.fn(() => {
      expect(qc.getQueryData(groupKeys.all)).toEqual([{ id: "g2" }]);
      expect(qc.getQueryState(groupKeys.detail("g1"))).toBeDefined();
    });
    forgetDeletedGroup(qc, "g1", leave);
    expect(leave).toHaveBeenCalledOnce();
  });

  it("refreshes the list and the wallet, and leaves other groups alone", () => {
    const qc = cache();
    forgetDeletedGroup(qc, "g1", () => {});
    expect(invalidated(qc, groupKeys.all)).toBe(true);
    expect(invalidated(qc, walletKeys.bills)).toBe(true);
    expect(invalidated(qc, groupKeys.detail("g2"))).toBe(false);
    expect(invalidated(qc, groupKeys.expenses("g2"))).toBe(false);
  });

  it("does not invent a list when none was loaded", () => {
    const qc = new QueryClient();
    forgetDeletedGroup(qc, "g1", () => {});
    expect(qc.getQueryData(groupKeys.all)).toBeUndefined();
  });
});
