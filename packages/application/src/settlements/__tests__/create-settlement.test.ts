import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createSettlement } from "../create-settlement";
import { MemberRepo, SettlementRepo, GroupRepo, ExpenseRepo, PaymentRepo } from "../../services";
import {
  mockMemberRepo,
  mockSettlementRepo,
  mockGroupRepo,
  mockExpenseRepo,
  mockPaymentRepo,
} from "../../__tests__/mocks/repos";
import {
  SelfSettlement,
  NotMember,
  NotParty,
  InternalError,
  InvalidCrossSettlement,
  MemberNotFound,
} from "../../errors";
import { makeGroup, makeSettlement } from "@rakoi/domain/testing";

const BASE_INPUT = { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 2500 };

type Repos = MemberRepo | SettlementRepo | GroupRepo | ExpenseRepo | PaymentRepo;

/**
 * Ledger fixture for a PEN group: m1 owes m2 ¥10,000 (one JPY expense paid by
 * m2, split m1/m2) and S/50.00 (one PEN expense). No settlements yet.
 */
function seedDebts(
  group: ReturnType<typeof mockGroupRepo>,
  expense: ReturnType<typeof mockExpenseRepo>,
) {
  vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
  vi.mocked(expense.findByGroupId).mockResolvedValue([
    {
      id: "e-jpy",
      description: "sushi",
      amount: 20000,
      currencyCode: "JPY",
      splitType: "even",
      createdAt: new Date(),
    },
    {
      id: "e-pen",
      description: "taxi",
      amount: 10000,
      currencyCode: "PEN",
      splitType: "even",
      createdAt: new Date(),
    },
  ]);
  vi.mocked(expense.getPayersForExpenses).mockResolvedValue([
    { expenseId: "e-jpy", memberId: "m2", displayName: "B", amount: 20000 },
    { expenseId: "e-pen", memberId: "m2", displayName: "B", amount: 10000 },
  ]);
  vi.mocked(expense.getSplitsForExpenses).mockResolvedValue([
    { expenseId: "e-jpy", memberId: "m1", displayName: "A", amount: 10000, extraAmount: 0 },
    { expenseId: "e-jpy", memberId: "m2", displayName: "B", amount: 10000, extraAmount: 0 },
    { expenseId: "e-pen", memberId: "m1", displayName: "A", amount: 5000, extraAmount: 0 },
    { expenseId: "e-pen", memberId: "m2", displayName: "B", amount: 5000, extraAmount: 0 },
  ]);
}

type StoredMember = { groupId: string; leftAt: Date | null };

/** Group members by id, as `findById` returns them. `m1` and `m2` are in `g1`. */
function seedMembers(
  member: ReturnType<typeof mockMemberRepo>,
  rows: Record<string, StoredMember> = {
    m1: { groupId: "g1", leftAt: null },
    m2: { groupId: "g1", leftAt: null },
  },
) {
  vi.mocked(member.findById).mockImplementation(async (id) =>
    rows[id] ? ({ id, ...rows[id] } as never) : null,
  );
}

function makeLayer(
  overrides: {
    member?: ReturnType<typeof mockMemberRepo>;
    settlement?: ReturnType<typeof mockSettlementRepo>;
  } = {},
) {
  const member = overrides.member ?? mockMemberRepo();
  const settlement = overrides.settlement ?? mockSettlementRepo();
  const group = mockGroupRepo();
  const expense = mockExpenseRepo();
  const payment = mockPaymentRepo();
  seedDebts(group, expense);
  seedMembers(member);
  vi.mocked(settlement.findByGroupId).mockResolvedValue([]);
  vi.mocked(payment.findBySettlementId).mockResolvedValue([]);
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, member),
      Layer.succeed(SettlementRepo, settlement),
      Layer.succeed(GroupRepo, group),
      Layer.succeed(ExpenseRepo, expense),
      Layer.succeed(PaymentRepo, payment),
    ),
    member,
    settlement,
    group,
    expense,
    payment,
  };
}

function run<A, E>(effect: Effect.Effect<A, E, Repos>, layer: Layer.Layer<Repos>) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

const asDebtor = (member: ReturnType<typeof mockMemberRepo>) =>
  vi.mocked(member.verifyActiveMembership).mockResolvedValue({ id: "m1", role: "member" } as never);

async function expectReason(promise: Promise<unknown>, reason: string) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(InvalidCrossSettlement);
  expect((err as InvalidCrossSettlement).reason).toBe(reason);
}

describe("createSettlement", () => {
  it("fails with SelfSettlement when debtorId === creditorId", async () => {
    const { layer } = makeLayer();

    await expect(
      run(
        createSettlement({ groupId: "g1", debtorId: "m1", creditorId: "m1", amount: 100 }, "u1"),
        layer,
      ),
    ).rejects.toBeInstanceOf(SelfSettlement);
  });

  it("fails with NotMember when user has no active membership", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with NotParty when user is a member but not debtor or creditor", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m9",
      role: "member",
    } as never);

    await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotParty);
  });

  it("creates settlement when user is the debtor", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(
      makeSettlement({ groupId: "g1", debtorId: "m1", creditorId: "m2" }),
    );

    const result = await run(createSettlement(BASE_INPUT, "u1"), layer);

    expect(result).toBeDefined();
    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({ originalAmount: 2500, remainingAmount: 2500 }),
    );
  });

  it("reuses existing open settlement for the same pair instead of creating a new one", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    const existing = makeSettlement({
      id: "s-existing",
      groupId: "g1",
      debtorId: "m1",
      creditorId: "m2",
      originalAmount: 2500,
      remainingAmount: 2500,
      status: "pending",
    });
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(existing);

    const result = await run(createSettlement(BASE_INPUT, "u1"), layer);

    expect(result).toBe(existing);
    expect(settlement.findOpenByPair).toHaveBeenCalledWith("g1", "m1", "m2", null);
    expect(settlement.create).not.toHaveBeenCalled();
  });

  it("persists cross-currency fields when settling a ¥ debt paid in S/", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

    // Debt: ¥10,000 (fromCurrency). Paid: S/246.50 (toCurrency) @ 0.02465 — coherent.
    await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 10000,
          fromCurrency: "JPY",
          toCurrency: "PEN",
          rate: "0.02465000",
          amountToMinor: 24650,
        },
        "u1",
      ),
      layer,
    );

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        originalAmount: 10000, // debt stays in fromCurrency
        remainingAmount: 10000,
        fromCurrency: "JPY",
        toCurrency: "PEN",
        rate: "0.02465000",
        rateSource: "manual",
        toAmount: 24650,
      }),
    );
  });

  it("stores toAmount for 100 USD paid as 375 PEN", async () => {
    const { layer, member, settlement, group, expense } = makeLayer();
    asDebtor(member);
    vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
    vi.mocked(expense.findByGroupId).mockResolvedValue([
      {
        id: "e-usd",
        description: "hotel",
        amount: 20000,
        currencyCode: "USD",
        splitType: "even",
        createdAt: new Date(),
      },
    ]);
    vi.mocked(expense.getPayersForExpenses).mockResolvedValue([
      { expenseId: "e-usd", memberId: "m2", displayName: "B", amount: 20000 },
    ]);
    vi.mocked(expense.getSplitsForExpenses).mockResolvedValue([
      { expenseId: "e-usd", memberId: "m1", displayName: "A", amount: 10000, extraAmount: 0 },
      { expenseId: "e-usd", memberId: "m2", displayName: "B", amount: 10000, extraAmount: 0 },
    ]);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(
      makeSettlement({
        debtorId: "m1",
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
      }),
    );

    await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 10000,
          fromCurrency: "USD",
          toCurrency: "PEN",
          rate: "3.75000000",
          amountToMinor: 37500,
        },
        "u1",
      ),
      layer,
    );

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        originalAmount: 10000,
        remainingAmount: 10000,
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
      }),
    );
  });

  it("never reuses an open settlement for a cross settlement", async () => {
    const { layer, member, settlement } = makeLayer();
    asDebtor(member);
    const openJpy = makeSettlement({
      id: "s-open-jpy",
      groupId: "g1",
      debtorId: "m1",
      creditorId: "m2",
      fromCurrency: "JPY",
      toCurrency: "JPY",
      status: "pending",
    });
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(openJpy);
    const created = makeSettlement({
      id: "s-cross-jpy",
      debtorId: "m1",
      fromCurrency: "JPY",
      toCurrency: "PEN",
    });
    vi.mocked(settlement.create).mockResolvedValue(created);

    const result = await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 10000,
          fromCurrency: "JPY",
          toCurrency: "PEN",
          rate: "0.02465000",
          amountToMinor: 24650,
        },
        "u1",
      ),
      layer,
    );

    expect(result).toBe(created);
    expect(settlement.create).toHaveBeenCalled();
  });

  it("does not reuse a cross settlement for a same-currency payment", async () => {
    const { layer, member, settlement } = makeLayer();
    asDebtor(member);
    const openCross = makeSettlement({
      id: "s-cross",
      groupId: "g1",
      debtorId: "m1",
      creditorId: "m2",
      fromCurrency: "JPY",
      toCurrency: "PEN",
      status: "pending",
    });
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(openCross);
    const created = makeSettlement({ id: "s-same", debtorId: "m1", fromCurrency: "JPY" });
    vi.mocked(settlement.create).mockResolvedValue(created);

    const result = await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 1000,
          fromCurrency: "JPY",
        },
        "u1",
      ),
      layer,
    );

    expect(result).toBe(created);
    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({ fromCurrency: "JPY", toCurrency: "JPY" }),
    );
  });

  it("returns the open same-currency settlement before checking the cap", async () => {
    const { layer, member, settlement } = makeLayer();
    asDebtor(member);
    const existing = makeSettlement({
      id: "s-existing",
      groupId: "g1",
      debtorId: "m1",
      creditorId: "m2",
      fromCurrency: "PEN",
      toCurrency: "PEN",
      status: "pending",
    });
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(existing);

    const result = await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 999999,
          fromCurrency: "PEN",
        },
        "u1",
      ),
      layer,
    );

    expect(result).toBe(existing);
    expect(settlement.create).not.toHaveBeenCalled();
  });

  it("counts submitted payments of both settlement kinds in the cross cap", async () => {
    const { layer, member, settlement, payment } = makeLayer();
    asDebtor(member);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.findByGroupId).mockResolvedValue([
      makeSettlement({
        id: "s-same",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        fromCurrency: "JPY",
        toCurrency: "JPY",
        status: "pending",
      }),
      makeSettlement({
        id: "s-cross",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        fromCurrency: "JPY",
        toCurrency: "PEN",
        status: "pending",
      }),
    ]);
    vi.mocked(payment.findBySettlementId).mockImplementation(async (id) =>
      id === "s-same"
        ? [{ amount: 2000, status: "payment_submitted" } as never]
        : [{ amount: 3000, status: "payment_submitted" } as never],
    );

    await expectReason(
      run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 5001,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
            amountToMinor: 12327,
          },
          "u1",
        ),
        layer,
      ),
      "amount_exceeds_open_balance",
    );
    expect(settlement.create).not.toHaveBeenCalled();
  });

  it("reopens the cross cap when the submitted payment is disputed", async () => {
    const { layer, member, settlement, payment } = makeLayer();
    asDebtor(member);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.findByGroupId).mockResolvedValue([
      makeSettlement({
        id: "s-disputed",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        fromCurrency: "JPY",
        toCurrency: "JPY",
        status: "pending",
      }),
    ]);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([
      { amount: 10000, status: "disputed" } as never,
    ]);
    vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

    await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 10000,
          fromCurrency: "JPY",
          toCurrency: "PEN",
          rate: "0.02465000",
          amountToMinor: 24650,
        },
        "u1",
      ),
      layer,
    );

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({ originalAmount: 10000, toAmount: 24650 }),
    );
  });

  it("allows a full same-currency settlement while a cross payment is pending", async () => {
    const { layer, member, settlement, payment } = makeLayer();
    asDebtor(member);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.findByGroupId).mockResolvedValue([
      makeSettlement({
        id: "s-cross",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        fromCurrency: "JPY",
        toCurrency: "PEN",
        status: "pending",
      }),
    ]);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([
      { amount: 3000, status: "payment_submitted" } as never,
    ]);
    vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

    await run(
      createSettlement(
        {
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          amount: 10000,
          fromCurrency: "JPY",
        },
        "u1",
      ),
      layer,
    );

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({ originalAmount: 10000, fromCurrency: "JPY", toCurrency: "JPY" }),
    );
  });

  it("rejects a cross settlement without amountToMinor", async () => {
    const { layer, member, settlement } = makeLayer();
    asDebtor(member);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);

    await expectReason(
      run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
          },
          "u1",
        ),
        layer,
      ),
      "missing_to_amount",
    );
    expect(settlement.create).not.toHaveBeenCalled();
  });

  it("rejects an incoherent cross-currency amount (amountTo off by more than ±1)", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(
      run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
            amountToMinor: 30000, // should be ~24650
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidCrossSettlement);
  });

  it("rejects a cross-currency settlement missing the rate", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);

    await expect(
      run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
          },
          "u1",
        ),
        layer,
      ),
    ).rejects.toBeInstanceOf(InvalidCrossSettlement);
  });

  it("writes the group currency on the legacy same-currency path", async () => {
    const { layer, member, settlement } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

    await run(createSettlement(BASE_INPUT, "u1"), layer);

    expect(settlement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        fromCurrency: "PEN",
        toCurrency: "PEN",
        rate: null,
        rateSource: null,
        toAmount: null,
      }),
    );
  });

  describe("currency-aware reuse of open settlements (review #78 blocking 1)", () => {
    it("looks up open settlements by the debt's currency", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await run(
        createSettlement(
          {
            ...BASE_INPUT,
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
            amountToMinor: 24650,
          },
          "u1",
        ),
        layer,
      );

      expect(settlement.findOpenByPair).toHaveBeenCalledWith("g1", "m1", "m2", "JPY");
    });

    it("does not reuse an open settlement in another currency for a new ¥ cross settlement", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      // A currency-blind repo would hand back the open legacy (PEN) settlement.
      const openPen = makeSettlement({
        id: "s-pen",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        fromCurrency: null,
        status: "pending",
      });
      vi.mocked(settlement.findOpenByPair).mockImplementation(async (_g, _d, _c, currency) =>
        currency === null ? openPen : null,
      );
      const created = makeSettlement({ id: "s-jpy", debtorId: "m1", fromCurrency: "JPY" });
      vi.mocked(settlement.create).mockResolvedValue(created);

      const result = await run(
        createSettlement(
          {
            ...BASE_INPUT,
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
            amountToMinor: 24650,
          },
          "u1",
        ),
        layer,
      );

      expect(result).toBe(created);
      expect(settlement.create).toHaveBeenCalledWith(
        expect.objectContaining({ fromCurrency: "JPY" }),
      );
    });

    it("never returns a repo row whose currency differs from the requested one", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      // Defence in depth: even if an adapter ignores the currency argument.
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(
        makeSettlement({
          id: "s-pen",
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          fromCurrency: "PEN",
          status: "pending",
        }),
      );
      const created = makeSettlement({ id: "s-jpy", debtorId: "m1", fromCurrency: "JPY" });
      vi.mocked(settlement.create).mockResolvedValue(created);

      const result = await run(
        createSettlement({ ...BASE_INPUT, amount: 10000, fromCurrency: "JPY" }, "u1"),
        layer,
      );

      expect(result).toBe(created);
    });
  });

  describe("explicit fromCurrency is never dropped (review #78 blocking 2)", () => {
    it("persists fromCurrency when toCurrency is omitted (same-currency in the debt's currency)", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await run(
        createSettlement({ ...BASE_INPUT, amount: 10000, fromCurrency: "JPY" }, "u1"),
        layer,
      );

      expect(settlement.create).toHaveBeenCalledWith(
        expect.objectContaining({
          fromCurrency: "JPY",
          toCurrency: "JPY",
          rate: null,
          rateSource: null,
        }),
      );
    });

    it("persists fromCurrency when fromCurrency === toCurrency", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await run(
        createSettlement(
          { ...BASE_INPUT, amount: 10000, fromCurrency: "JPY", toCurrency: "JPY" },
          "u1",
        ),
        layer,
      );

      expect(settlement.create).toHaveBeenCalledWith(
        expect.objectContaining({ fromCurrency: "JPY", toCurrency: "JPY", rate: null }),
      );
    });

    it("rejects toCurrency without fromCurrency", async () => {
      const { layer, member } = makeLayer();
      asDebtor(member);
      await expectReason(
        run(createSettlement({ ...BASE_INPUT, toCurrency: "PEN" }, "u1"), layer),
        "to_currency_without_from_currency",
      );
    });

    it("rejects an unsupported fromCurrency on the same-currency path", async () => {
      const { layer, member } = makeLayer();
      asDebtor(member);
      await expectReason(
        run(createSettlement({ ...BASE_INPUT, fromCurrency: "XYZ" }, "u1"), layer),
        "unsupported_currency",
      );
    });

    it("rejects a same-currency amountToMinor that differs from amount (amountFrom == amountTo)", async () => {
      const { layer, member } = makeLayer();
      asDebtor(member);
      await expectReason(
        run(
          createSettlement(
            { ...BASE_INPUT, amount: 5000, fromCurrency: "JPY", amountToMinor: 4000 },
            "u1",
          ),
          layer,
        ),
        "amount_rate_mismatch",
      );
    });
  });

  describe("fromCurrency must be an owed currency, amount bounded by the open balance (review #78 blocking 3)", () => {
    it("rejects a currency the group has no debts in", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      await expectReason(
        run(
          createSettlement(
            {
              ...BASE_INPUT,
              amount: 100,
              fromCurrency: "USD",
              toCurrency: "PEN",
              rate: "3.70000000",
              amountToMinor: 370,
            },
            "u1",
          ),
          layer,
        ),
        "currency_not_owed",
      );
      expect(settlement.create).not.toHaveBeenCalled();
    });

    it("rejects an amount larger than the pair's open balance in fromCurrency", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      await expectReason(
        run(createSettlement({ ...BASE_INPUT, amount: 10001, fromCurrency: "JPY" }, "u1"), layer),
        "amount_exceeds_open_balance",
      );
      expect(settlement.create).not.toHaveBeenCalled();
    });

    it("accounts for confirmed payments when bounding the amount", async () => {
      const { layer, member, settlement, payment } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.findByGroupId).mockResolvedValue([
        makeSettlement({
          id: "s-old",
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          fromCurrency: "JPY",
          status: "settled",
        }),
      ]);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([
        { amount: 6000, status: "confirmed" } as never,
      ]);
      // ¥10,000 owed − ¥6,000 paid = ¥4,000 open.
      await expectReason(
        run(createSettlement({ ...BASE_INPUT, amount: 4001, fromCurrency: "JPY" }, "u1"), layer),
        "amount_exceeds_open_balance",
      );
    });

    it("ignores soft-deleted confirmed payments when bounding the amount", async () => {
      const { layer, member, settlement, payment } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.findByGroupId).mockResolvedValue([
        makeSettlement({
          id: "s-old",
          groupId: "g1",
          debtorId: "m1",
          creditorId: "m2",
          fromCurrency: "JPY",
          toCurrency: "JPY",
          status: "settled",
        }),
      ]);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([
        { amount: 6000, status: "confirmed", deletedAt: new Date() } as never,
      ]);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      // The deleted payment does not reduce the ¥10,000 owed.
      await run(
        createSettlement(
          {
            groupId: "g1",
            debtorId: "m1",
            creditorId: "m2",
            amount: 10000,
            fromCurrency: "JPY",
            toCurrency: "PEN",
            rate: "0.02465000",
            amountToMinor: 24650,
          },
          "u1",
        ),
        layer,
      );

      expect(settlement.create).toHaveBeenCalledWith(
        expect.objectContaining({ originalAmount: 10000, toAmount: 24650 }),
      );
    });

    it("rejects when the debtor does not owe in that currency (direction matters)", async () => {
      const { layer, member, settlement } = makeLayer();
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m2",
        role: "member",
      } as never);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      await expectReason(
        run(
          createSettlement(
            { groupId: "g1", debtorId: "m2", creditorId: "m1", amount: 100, fromCurrency: "JPY" },
            "u1",
          ),
          layer,
        ),
        "amount_exceeds_open_balance",
      );
    });

    it("accepts a settlement within the open balance, including the group currency", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await run(
        createSettlement({ ...BASE_INPUT, amount: 5000, fromCurrency: "PEN" }, "u1"),
        layer,
      );

      expect(settlement.create).toHaveBeenCalledWith(
        expect.objectContaining({ fromCurrency: "PEN", originalAmount: 5000 }),
      );
    });
  });

  describe("debtor and creditor belong to the group", () => {
    it("fails with MemberNotFound when the debtor is in another group", async () => {
      const { layer, member, settlement } = makeLayer();
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m2",
        role: "member",
      } as never);
      seedMembers(member, {
        m1: { groupId: "g99", leftAt: null },
        m2: { groupId: "g1", leftAt: null },
      });

      // Without the check, the settlement would be created.
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(
        MemberNotFound,
      );
      expect(settlement.create).not.toHaveBeenCalled();
    });

    it("fails with MemberNotFound when the creditor does not exist", async () => {
      const { layer, member, settlement } = makeLayer();
      asDebtor(member);
      seedMembers(member, { m1: { groupId: "g1", leftAt: null } });

      // Without the check, the settlement would be created.
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(
        MemberNotFound,
      );
      expect(settlement.create).not.toHaveBeenCalled();
    });

    it("accepts a debtor who left the group, since they can still owe", async () => {
      const { layer, member, settlement } = makeLayer();
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m2",
        role: "member",
      } as never);
      seedMembers(member, {
        m1: { groupId: "g1", leftAt: new Date("2026-01-01") },
        m2: { groupId: "g1", leftAt: null },
      });
      vi.mocked(settlement.findOpenByPair).mockResolvedValue(null);
      vi.mocked(settlement.create).mockResolvedValue(makeSettlement({ debtorId: "m1" }));

      await run(createSettlement(BASE_INPUT, "u1"), layer);

      expect(settlement.create).toHaveBeenCalledWith(
        expect.objectContaining({ debtorId: "m1", creditorId: "m2" }),
      );
    });
  });

  it("fails with InternalError when repo throws", async () => {
    const { layer, member } = makeLayer();
    vi.mocked(member.verifyActiveMembership).mockRejectedValue(new Error("db down"));

    await expect(run(createSettlement(BASE_INPUT, "u1"), layer)).rejects.toBeInstanceOf(
      InternalError,
    );
  });
});
