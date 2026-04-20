import { describe, it, expect, vi } from "vitest";
import { createExpense } from "../create-expense";
import { mockGroupRepo, mockMemberRepo, mockExpenseRepo } from "../../__tests__/mocks/repos";
import { makeGroup, makeExpense } from "@rakoi/domain/testing";

function setup() {
  const groupRepo = mockGroupRepo();
  const memberRepo = mockMemberRepo();
  const expenseRepo = mockExpenseRepo();
  const group = makeGroup({ id: "g1", currencyCode: "PEN" });

  vi.mocked(groupRepo.findById).mockResolvedValue(group);
  vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
    id: "m1",
    role: "member",
  } as never);
  vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
    { memberId: "m1", displayName: "A" } as never,
    { memberId: "m2", displayName: "B" } as never,
    { memberId: "m3", displayName: "C" } as never,
  ]);
  vi.mocked(expenseRepo.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

  return { groupRepo, memberRepo, expenseRepo };
}

describe("createExpense — even split", () => {
  it("auto-computes equal splits when splits omitted", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      {
        groupId: "g1",
        description: "Pizza",
        amount: 1000,
        payers: [{ memberId: "m1", amount: 1000 }],
      },
      "user-1",
    );

    expect(result.error).toBeNull();
    const createCall = vi.mocked(expenseRepo.create).mock.calls[0]![0]!;
    expect(createCall.splits).toEqual([
      { memberId: "m1", amount: 334 },
      { memberId: "m2", amount: 333 },
      { memberId: "m3", amount: 333 },
    ]);
    expect(createCall.splitType).toBe("even");
  });

  it("rejects when user is not a member", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      { groupId: "g1", description: "x", amount: 100, payers: [{ memberId: "m1", amount: 100 }] },
      "user-1",
    );

    expect(result.error?.code).toBe("NOT_MEMBER");
  });
});

describe("createExpense — amounts split", () => {
  it("accepts splits that sum to the total", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      {
        groupId: "g1",
        description: "Cena",
        amount: 1000,
        splitType: "amounts",
        payers: [{ memberId: "m1", amount: 1000 }],
        splits: [
          { memberId: "m1", amount: 600 },
          { memberId: "m2", amount: 250 },
          { memberId: "m3", amount: 150 },
        ],
      },
      "user-1",
    );

    expect(result.error).toBeNull();
    expect(vi.mocked(expenseRepo.create).mock.calls[0]![0]!.splitType).toBe("amounts");
  });

  it("rejects splits that don't sum to the total", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      {
        groupId: "g1",
        description: "Cena",
        amount: 1000,
        splitType: "amounts",
        payers: [{ memberId: "m1", amount: 1000 }],
        splits: [
          { memberId: "m1", amount: 500 },
          { memberId: "m2", amount: 300 },
          { memberId: "m3", amount: 100 },
        ],
      },
      "user-1",
    );

    expect(result.error?.code).toBe("INVALID_SPLITS");
  });

  it("rejects splits that include non-active members", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      {
        groupId: "g1",
        description: "Cena",
        amount: 1000,
        splitType: "amounts",
        payers: [{ memberId: "m1", amount: 1000 }],
        splits: [
          { memberId: "m1", amount: 500 },
          { memberId: "m99", amount: 500 },
        ],
      },
      "user-1",
    );

    expect(result.error?.code).toBe("INVALID_SPLITS");
  });
});

describe("createExpense — extras split", () => {
  it("accepts when extras < total and splits sum to total", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      {
        groupId: "g1",
        description: "Hotel",
        amount: 900,
        splitType: "extras",
        payers: [{ memberId: "m1", amount: 900 }],
        splits: [
          { memberId: "m1", amount: 367, extraAmount: 100 },
          { memberId: "m2", amount: 267, extraAmount: 0 },
          { memberId: "m3", amount: 266, extraAmount: 0 },
        ],
      },
      "user-1",
    );

    expect(result.error).toBeNull();
  });

  it("rejects when extras exceed total", async () => {
    const { groupRepo, memberRepo, expenseRepo } = setup();

    const result = await createExpense(
      { groupRepo, memberRepo, expenseRepo },
      {
        groupId: "g1",
        description: "Hotel",
        amount: 500,
        splitType: "extras",
        payers: [{ memberId: "m1", amount: 500 }],
        splits: [
          { memberId: "m1", amount: 500, extraAmount: 600 },
          { memberId: "m2", amount: 0 },
          { memberId: "m3", amount: 0 },
        ],
      },
      "user-1",
    );

    expect(result.error?.code).toBe("INVALID_EXTRAS");
  });
});
