import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createExpense } from "../create-expense";
import { GroupRepo, MemberRepo, ExpenseRepo } from "../../services";
import { mockGroupRepo, mockMemberRepo, mockExpenseRepo } from "../../__tests__/mocks/repos";
import {
  NotMember,
  GroupNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
} from "../../errors";
import { makeGroup, makeExpense } from "@rakoi/domain/testing";

function makeLayer(
  overrides: {
    group?: ReturnType<typeof mockGroupRepo>;
    member?: ReturnType<typeof mockMemberRepo>;
    expense?: ReturnType<typeof mockExpenseRepo>;
  } = {},
) {
  const group = overrides.group ?? mockGroupRepo();
  const member = overrides.member ?? mockMemberRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(GroupRepo, group),
      Layer.succeed(MemberRepo, member),
      Layer.succeed(ExpenseRepo, expense),
    ),
    group,
    member,
    expense,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, GroupRepo | MemberRepo | ExpenseRepo>,
  layer: Layer.Layer<GroupRepo | MemberRepo | ExpenseRepo>,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

const BASE_INPUT = {
  groupId: "g1",
  description: "Pizza",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
};

describe("createExpense — auth / membership", () => {
  it("fails with NotMember when user is not a member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(createExpense(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });
});

describe("createExpense — group lookup", () => {
  it("fails with GroupNotFound when group does not exist", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(null);

    await expect(run(createExpense(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(GroupNotFound);
  });
});

describe("createExpense — payer validation", () => {
  it("fails with InvalidPayers when payer is not an active member", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
    ]);

    const input = {
      ...BASE_INPUT,
      payers: [{ memberId: "m-unknown", amount: 1000 }],
    };

    await expect(run(createExpense(input, "u1"), layer)).rejects.toBeInstanceOf(InvalidPayers);
  });
});

describe("createExpense — even split", () => {
  it("auto-computes equal splits when splits omitted", async () => {
    const { layer, member, group, expense } = makeLayer();
    const grp = makeGroup({ id: "g1", currencyCode: "PEN" });
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(grp);
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);
    vi.mocked(expense.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

    await run(createExpense(BASE_INPUT, "u1"), layer);

    const createCall = vi.mocked(expense.create).mock.calls[0]![0]!;
    expect(createCall.splits).toEqual([
      { memberId: "m1", amount: 334 },
      { memberId: "m2", amount: 333 },
      { memberId: "m3", amount: 333 },
    ]);
    expect(createCall.splitType).toBe("even");
  });
});

describe("createExpense — amounts split", () => {
  it("accepts splits that sum to the total", async () => {
    const { layer, member, group, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);
    vi.mocked(expense.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

    const result = await run(
      createExpense(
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
        "u1",
      ),
      layer,
    );

    expect(result).toBeDefined();
    expect(vi.mocked(expense.create).mock.calls[0]![0]!.splitType).toBe("amounts");
  });

  it("fails with InvalidSplits when splits don't sum to the total", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);

    await expect(
      run(
        createExpense(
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
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidSplits);
  });

  it("fails with InvalidSplits when splits include non-active members", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);

    await expect(
      run(
        createExpense(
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
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidSplits);
  });
});

describe("createExpense — extras split", () => {
  it("accepts when extras < total and splits sum to total", async () => {
    const { layer, member, group, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);
    vi.mocked(expense.create).mockResolvedValue(makeExpense({ groupId: "g1" }));

    const result = await run(
      createExpense(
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
        "u1",
      ),
      layer,
    );

    expect(result).toBeDefined();
  });

  it("fails with InvalidExtras when extras exceed total", async () => {
    const { layer, member, group } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
      { memberId: "m3", displayName: "C" } as never,
    ]);

    await expect(
      run(
        createExpense(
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
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidExtras);
  });
});
