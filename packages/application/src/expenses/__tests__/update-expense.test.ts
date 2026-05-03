import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { updateExpense } from "../update-expense";
import { MemberRepo, ExpenseRepo } from "../../services";
import { mockMemberRepo, mockExpenseRepo } from "../../__tests__/mocks/repos";
import {
  NotMember,
  ExpenseNotFound,
  InvalidPayers,
  InvalidSplits,
  InvalidExtras,
} from "../../errors";
import { makeExpense } from "@rakoi/domain/testing";

function makeLayer(
  overrides: {
    member?: ReturnType<typeof mockMemberRepo>;
    expense?: ReturnType<typeof mockExpenseRepo>;
  } = {},
) {
  const member = overrides.member ?? mockMemberRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  return {
    layer: Layer.mergeAll(Layer.succeed(MemberRepo, member), Layer.succeed(ExpenseRepo, expense)),
    member,
    expense,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, MemberRepo | ExpenseRepo>,
  layer: Layer.Layer<MemberRepo | ExpenseRepo>,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

const BASE_INPUT = {
  expenseId: "e1",
  groupId: "g1",
  description: "Lunch",
  amount: 1000,
  payers: [{ memberId: "m1", amount: 1000 }],
};

describe("updateExpense — membership", () => {
  it("fails with NotMember when user is not a member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(updateExpense(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });
});

describe("updateExpense — expense lookup", () => {
  it("fails with ExpenseNotFound when expense doesn't exist", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(null);

    await expect(run(updateExpense(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(
      ExpenseNotFound,
    );
  });
});

describe("updateExpense — payer validation", () => {
  it("fails with InvalidPayers when payer is not an active member", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
    ]);

    await expect(
      run(
        updateExpense({ ...BASE_INPUT, payers: [{ memberId: "m-unknown", amount: 1000 }] }, "u1"),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidPayers);
  });
});

describe("updateExpense — split validation", () => {
  it("fails with InvalidSplits when splits don't sum to the total", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
    ]);

    await expect(
      run(
        updateExpense(
          {
            ...BASE_INPUT,
            splitType: "amounts",
            splits: [
              { memberId: "m1", amount: 400 },
              { memberId: "m2", amount: 400 },
            ],
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidSplits);
  });

  it("fails with InvalidExtras when extras exceed total", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
    ]);

    await expect(
      run(
        updateExpense(
          {
            ...BASE_INPUT,
            splitType: "extras",
            splits: [
              { memberId: "m1", amount: 1000, extraAmount: 2000 },
              { memberId: "m2", amount: 0 },
            ],
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidExtras);
  });
});

describe("updateExpense — happy paths", () => {
  it("auto-computes even splits when no splits provided", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
    ]);
    vi.mocked(expense.update).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));

    const result = await run(updateExpense(BASE_INPUT, "u1"), layer);

    expect(result).toBeDefined();
    const updateCall = vi.mocked(expense.update).mock.calls[0]![0]!;
    expect(updateCall.splits).toHaveLength(2);
    expect(updateCall.splits.reduce((s, sp) => s + sp.amount, 0)).toBe(1000);
  });

  it("accepts valid splits for amounts mode", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));
    vi.mocked(member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
    ]);
    vi.mocked(expense.update).mockResolvedValue(makeExpense({ id: "e1", groupId: "g1" }));

    const result = await run(
      updateExpense(
        {
          ...BASE_INPUT,
          splitType: "amounts",
          splits: [
            { memberId: "m1", amount: 600 },
            { memberId: "m2", amount: 400 },
          ],
        },
        "u1",
      ),
      layer,
    );

    expect(result).toBeDefined();
  });
});
