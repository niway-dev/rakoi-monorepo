import { QueryClient, QueryObserver } from "@tanstack/react-query";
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
  getGroupRecurring: vi.fn(),
  listGroups: vi.fn(),
  removeGroupMember: vi.fn(),
  toggleRecurringConfig: vi.fn(),
  updateExpense: vi.fn(),
  updateGroup: vi.fn(),
}));

vi.mock("./api", () => api);

import {
  forgetDeletedGroup,
  groupDetailQuery,
  groupExpensesQuery,
  groupKeys,
  groupRecurringQuery,
  settleDebt,
} from "./hooks";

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
      qc.setQueryData(groupKeys.recurring(id), []);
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
    expect(qc.getQueryState(groupKeys.recurring("g1"))).toBeUndefined();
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
    expect(invalidated(qc, groupKeys.recurring("g2"))).toBe(false);
  });

  it("does not invent a list when none was loaded", () => {
    const qc = new QueryClient();
    forgetDeletedGroup(qc, "g1", () => {});
    expect(qc.getQueryData(groupKeys.all)).toBeUndefined();
  });
});

// The group screens stay mounted while the transition away from them runs.
describe("a deleted group that a screen still shows", () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

  beforeEach(() => {
    vi.clearAllMocks();
    api.getGroupDetail.mockResolvedValue({ id: "g1" });
    api.getGroupExpenses.mockResolvedValue({ id: "g1" });
    api.getGroupRecurring.mockResolvedValue({ id: "g1" });
  });

  type Build = (
    qc: QueryClient,
    groupId: string,
  ) => { queryKey: readonly unknown[]; queryFn: () => Promise<unknown>; enabled: () => boolean };

  async function mounted(build: Build) {
    const qc = new QueryClient();
    const options = () => qc.defaultQueryOptions(build(qc, "g1"));
    const observer = new QueryObserver(qc, options());
    const unmount = observer.subscribe(() => {});
    await tick();
    api.getGroupDetail.mockClear();
    api.getGroupExpenses.mockClear();
    api.getGroupRecurring.mockClear();
    return { qc, observer, unmount, rerender: () => observer.setOptions(options()) };
  }

  it.each<[string, Build, typeof api.getGroupDetail]>([
    ["detail", groupDetailQuery, api.getGroupDetail],
    ["expenses", groupExpensesQuery, api.getGroupExpenses],
    ["fixed expenses", groupRecurringQuery, api.getGroupRecurring],
  ])("keeps showing its %s and never asks for it again", async (_, build, request) => {
    const screen = await mounted(build);
    forgetDeletedGroup(screen.qc, "g1", () => {});
    screen.rerender();
    await screen.qc.invalidateQueries({ queryKey: groupKeys.group("g1") });
    await tick();
    expect(request).not.toHaveBeenCalled();
    expect(screen.observer.getCurrentResult().data).toEqual({ id: "g1" });
    screen.unmount();
  });

  it("drops the queries once the screen is gone", async () => {
    const screen = await mounted(groupDetailQuery);
    forgetDeletedGroup(screen.qc, "g1", () => {});
    expect(screen.qc.getQueryState(groupKeys.detail("g1"))).toBeDefined();
    screen.unmount();
    await tick();
    expect(screen.qc.getQueryState(groupKeys.detail("g1"))).toBeUndefined();
  });

  it("is not requested by a screen that mounts afterwards", async () => {
    const qc = new QueryClient();
    forgetDeletedGroup(qc, "g1", () => {});
    const unmount = new QueryObserver(
      qc,
      qc.defaultQueryOptions(groupDetailQuery(qc, "g1")),
    ).subscribe(() => {});
    await tick();
    expect(api.getGroupDetail).not.toHaveBeenCalled();
    unmount();
  });
});
