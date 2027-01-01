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
  CurrencyLockedBySettlements,
  CurrencyChangedConcurrently,
  InternalError,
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
    vi.mocked(expense.update).mockResolvedValue({
      status: "updated",
      expense: makeExpense({ id: "e1", groupId: "g1" }),
    });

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
    vi.mocked(expense.update).mockResolvedValue({
      status: "updated",
      expense: makeExpense({ id: "e1", groupId: "g1" }),
    });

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

describe("updateExpense — currency", () => {
  const CREATED_AT = new Date("2027-01-01T10:00:00.000Z");

  async function setup(existingCurrency = "PEN") {
    const ctx = makeLayer();
    vi.mocked(ctx.member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(ctx.expense.findByIdAndGroup).mockResolvedValue(
      makeExpense({
        id: "e1",
        groupId: "g1",
        currencyCode: existingCurrency,
        createdAt: CREATED_AT,
      }),
    );
    vi.mocked(ctx.member.getActiveMembers).mockResolvedValue([
      { memberId: "m1", displayName: "A" } as never,
      { memberId: "m2", displayName: "B" } as never,
    ]);
    vi.mocked(ctx.expense.update).mockResolvedValue({
      status: "updated",
      expense: makeExpense({ id: "e1", groupId: "g1", currencyCode: existingCurrency }),
    });
    return ctx;
  }

  it("keeps the current currency without a guard when currency is omitted", async () => {
    const { layer, expense } = await setup("USD");

    await run(updateExpense(BASE_INPUT, "u1"), layer);

    const update = vi.mocked(expense.update).mock.calls[0]![0]!;
    expect(update.currencyCode).toBe("USD");
    expect(update.expectedCurrencyCode).toBe("USD");
    expect(update.currencyChangeGuard).toBeUndefined();
  });

  it("sends no blocking guard when the sent currency equals the current one", async () => {
    const { layer, expense } = await setup("PEN");

    await run(updateExpense({ ...BASE_INPUT, currencyCode: "PEN" }, "u1"), layer);

    expect(vi.mocked(expense.update)).toHaveBeenCalled();
    const update = vi.mocked(expense.update).mock.calls[0]![0]!;
    expect(update.expectedCurrencyCode).toBe("PEN");
    expect(update.currencyChangeGuard).toBeUndefined();
    expect(vi.mocked(expense.hasBlockingPaymentForCurrencyChange)).not.toHaveBeenCalled();
  });

  it("changes the currency and keeps the typed amount", async () => {
    const { layer, expense } = await setup("PEN");

    await run(updateExpense({ ...BASE_INPUT, amount: 1000, currencyCode: "USD" }, "u1"), layer);

    const update = vi.mocked(expense.update).mock.calls[0]![0]!;
    expect(update.currencyCode).toBe("USD");
    expect(update.amount).toBe(1000);
  });

  it("passes the expected currency and the blocking guard against the old currency and the expense's creation time", async () => {
    const { layer, expense } = await setup("PEN");

    await run(updateExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer);

    const update = vi.mocked(expense.update).mock.calls[0]![0]!;
    expect(update.expectedCurrencyCode).toBe("PEN");
    expect(update.currencyChangeGuard).toEqual({
      groupId: "g1",
      createdAfter: CREATED_AT,
    });
    expect(vi.mocked(expense.hasBlockingPaymentForCurrencyChange)).not.toHaveBeenCalled();
  });

  it("guards against a non-PEN current currency", async () => {
    const { layer, expense } = await setup("USD");

    await run(updateExpense({ ...BASE_INPUT, currencyCode: "EUR" }, "u1"), layer);

    const update = vi.mocked(expense.update).mock.calls[0]![0]!;
    expect(update.expectedCurrencyCode).toBe("USD");
    expect(update.currencyChangeGuard).toEqual({
      groupId: "g1",
      createdAfter: CREATED_AT,
    });
  });

  it("fails with ExpenseNotFound when the row disappeared while updating", async () => {
    const { layer, expense } = await setup("PEN");
    vi.mocked(expense.update).mockResolvedValue({ status: "notFound" });

    await expect(
      run(updateExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer),
    ).rejects.toBeInstanceOf(ExpenseNotFound);
  });

  it("fails with CurrencyLockedBySettlements when the conditional update refuses the change", async () => {
    const { layer, expense } = await setup("PEN");
    vi.mocked(expense.update).mockResolvedValue({ status: "currencyLocked" });

    await expect(
      run(updateExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer),
    ).rejects.toBeInstanceOf(CurrencyLockedBySettlements);
    expect(vi.mocked(expense.update)).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedCurrencyCode: "PEN",
        currencyChangeGuard: expect.objectContaining({ groupId: "g1" }),
      }),
    );
  });

  it("fails with CurrencyChangedConcurrently when the stored currency changed under it", async () => {
    const { layer, expense } = await setup("PEN");
    vi.mocked(expense.update).mockResolvedValue({ status: "currencyConflict" });

    await expect(
      run(updateExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer),
    ).rejects.toBeInstanceOf(CurrencyChangedConcurrently);
  });

  it("fails with InternalError when the update fails", async () => {
    const { layer, expense } = await setup("PEN");
    vi.mocked(expense.update).mockRejectedValue(new Error("db down"));

    await expect(
      run(updateExpense({ ...BASE_INPUT, currencyCode: "USD" }, "u1"), layer),
    ).rejects.toBeInstanceOf(InternalError);
  });
});
