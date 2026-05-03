import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { deleteExpense } from "../delete-expense";
import { MemberRepo, ExpenseRepo } from "../../services";
import { mockMemberRepo, mockExpenseRepo } from "../../__tests__/mocks/repos";
import { NotMember, ExpenseNotFound, NotExpenseOwner } from "../../errors";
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

describe("deleteExpense", () => {
  it("fails with NotMember when user is not a member", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(deleteExpense("e1", "g1", "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with ExpenseNotFound when expense doesn't exist", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(null);

    await expect(run(deleteExpense("e1", "g1", "u1"), layer)).rejects.toBeInstanceOf(
      ExpenseNotFound,
    );
  });

  it("fails with NotExpenseOwner for a non-creator non-admin", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(
      makeExpense({ id: "e1", groupId: "g1", createdById: "someone-else" }),
    );

    await expect(run(deleteExpense("e1", "g1", "u1"), layer)).rejects.toBeInstanceOf(
      NotExpenseOwner,
    );
  });

  it("allows the creator to delete", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(
      makeExpense({ id: "e1", groupId: "g1", createdById: "u1" }),
    );
    vi.mocked(expense.delete).mockResolvedValue(undefined as never);

    const result = await run(deleteExpense("e1", "g1", "u1"), layer);

    expect(result).toEqual({ deleted: true });
    expect(expense.delete).toHaveBeenCalledWith("e1");
  });

  it("allows an admin (non-creator) to delete", async () => {
    const { layer, member, expense } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "admin",
    } as never);
    vi.mocked(expense.findByIdAndGroup).mockResolvedValue(
      makeExpense({ id: "e1", groupId: "g1", createdById: "someone-else" }),
    );
    vi.mocked(expense.delete).mockResolvedValue(undefined as never);

    const result = await run(deleteExpense("e1", "g1", "u1"), layer);

    expect(result).toEqual({ deleted: true });
  });
});
