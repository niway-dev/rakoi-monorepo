import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  addOfflineMember: vi.fn(),
  createExpense: vi.fn(),
  createGroup: vi.fn(),
  createPayment: vi.fn(),
  createSettlement: vi.fn(),
  deleteExpense: vi.fn(),
  getGroupDetail: vi.fn(),
  getGroupExpenses: vi.fn(),
  listGroups: vi.fn(),
  removeGroupMember: vi.fn(),
  updateExpense: vi.fn(),
}));

vi.mock("./api", () => api);

import { settleDebt } from "./hooks";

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
