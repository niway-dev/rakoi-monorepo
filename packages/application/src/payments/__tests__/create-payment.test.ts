import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createPayment } from "../create-payment";
import { MemberRepo, SettlementRepo, PaymentRepo, GroupRepo, ExpenseRepo } from "../../services";
import {
  mockMemberRepo,
  mockSettlementRepo,
  mockPaymentRepo,
  mockGroupRepo,
  mockExpenseRepo,
} from "../../__tests__/mocks/repos";
import {
  SettlementNotFound,
  NotMember,
  NotParty,
  SettlementOverpaid,
  AlreadySettled,
  InternalError,
} from "../../errors";
import { makeSettlement, makePayment, makeGroup } from "@rakoi/domain/testing";
import { PAYMENT_STATUSES, SETTLEMENT_STATUSES } from "@rakoi/domain/constants";

const BASE_SETTLEMENT = makeSettlement({
  id: "s1",
  groupId: "g1",
  debtorId: "m1",
  creditorId: "m2",
  originalAmount: 10000,
  remainingAmount: 10000,
  status: "pending",
});

const INPUT = { settlementId: "s1", amount: 5000, method: "transfer" };

function makeLayer(
  overrides: {
    member?: ReturnType<typeof mockMemberRepo>;
    settlement?: ReturnType<typeof mockSettlementRepo>;
    payment?: ReturnType<typeof mockPaymentRepo>;
    group?: ReturnType<typeof mockGroupRepo>;
    expense?: ReturnType<typeof mockExpenseRepo>;
  } = {},
) {
  const member = overrides.member ?? mockMemberRepo();
  const settlement = overrides.settlement ?? mockSettlementRepo();
  const payment = overrides.payment ?? mockPaymentRepo();
  const group = overrides.group ?? mockGroupRepo();
  const expense = overrides.expense ?? mockExpenseRepo();
  vi.mocked(group.findById).mockResolvedValue(makeGroup({ id: "g1", currencyCode: "PEN" }));
  vi.mocked(expense.findByGroupId).mockResolvedValue([]);
  vi.mocked(expense.getPayersForExpenses).mockResolvedValue([]);
  vi.mocked(expense.getSplitsForExpenses).mockResolvedValue([]);
  vi.mocked(settlement.findByGroupId).mockResolvedValue([]);
  vi.mocked(payment.findBySettlementId).mockResolvedValue([]);
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, member),
      Layer.succeed(SettlementRepo, settlement),
      Layer.succeed(PaymentRepo, payment),
      Layer.succeed(GroupRepo, group),
      Layer.succeed(ExpenseRepo, expense),
    ),
    member,
    settlement,
    payment,
    group,
    expense,
  };
}

type Repos = MemberRepo | SettlementRepo | PaymentRepo | GroupRepo | ExpenseRepo;

function run<A, E>(effect: Effect.Effect<A, E, Repos>, layer: Layer.Layer<Repos>) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

function seedUsdDebt(
  group: ReturnType<typeof mockGroupRepo>,
  expense: ReturnType<typeof mockExpenseRepo>,
  opts: { currency?: string; groupCurrency?: string } = {},
) {
  const currency = opts.currency ?? "USD";
  vi.mocked(group.findById).mockResolvedValue(
    makeGroup({ id: "g1", currencyCode: opts.groupCurrency ?? "PEN" }),
  );
  vi.mocked(expense.findByGroupId).mockResolvedValue([
    {
      id: "e-usd",
      description: "hotel",
      amount: 20000,
      currencyCode: currency,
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
}

const USD_TO_PEN = makeSettlement({
  id: "s-cross",
  groupId: "g1",
  debtorId: "m1",
  creditorId: "m2",
  originalAmount: 10000,
  remainingAmount: 10000,
  fromCurrency: "USD",
  toCurrency: "PEN",
  rate: "3.75000000",
  rateSource: "manual",
  toAmount: 37500,
});

describe("createPayment", () => {
  it("fails with SettlementNotFound when settlement doesn't exist", async () => {
    const { layer, settlement } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(null);

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(SettlementNotFound);
  });

  it("fails with SettlementNotFound when settlement is deleted", async () => {
    const { layer, settlement } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(
      makeSettlement({ ...BASE_SETTLEMENT, deletedAt: new Date() }),
    );

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(SettlementNotFound);
  });

  it("fails with AlreadySettled when settlement status is settled", async () => {
    const { layer, settlement } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(
      makeSettlement({ ...BASE_SETTLEMENT, status: SETTLEMENT_STATUSES.SETTLED }),
    );

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(AlreadySettled);
  });

  it("fails with NotMember when user has no active membership", async () => {
    const { layer, settlement, member } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(BASE_SETTLEMENT);
    vi.mocked(member.verifyActiveMembership).mockResolvedValue(null);

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotMember);
  });

  it("fails with NotParty when user is a member but not debtor or creditor", async () => {
    const { layer, settlement, member, payment } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(BASE_SETTLEMENT);
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m99",
      role: "member",
    } as never);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([]);

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(NotParty);
  });

  it("rejects payment whose amount + pending exceeds remainingAmount", async () => {
    const { layer, settlement, member, payment } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(
      makeSettlement({ ...BASE_SETTLEMENT, remainingAmount: 6666 }),
    );
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([
      makePayment({ amount: 6666, status: PAYMENT_STATUSES.PAYMENT_SUBMITTED }),
    ]);

    await expect(
      run(createPayment({ settlementId: "s1", amount: 6666, method: "transfer" }, "u1"), layer),
    ).rejects.toBeInstanceOf(SettlementOverpaid);

    expect(payment.create).not.toHaveBeenCalled();
  });

  it("ignores disputed payments when computing in-flight pending", async () => {
    const { layer, settlement, member, payment } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(
      makeSettlement({ ...BASE_SETTLEMENT, remainingAmount: 6666 }),
    );
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([
      makePayment({ amount: 6666, status: PAYMENT_STATUSES.DISPUTED }),
    ]);
    vi.mocked(payment.create).mockImplementation(async (data) =>
      makePayment({ ...data, id: "p-new" }),
    );
    vi.mocked(settlement.updateRemainingAmount).mockResolvedValue(undefined as never);

    const result = await run(
      createPayment({ settlementId: "s1", amount: 6666, method: "transfer" }, "u1"),
      layer,
    );

    expect(result).toBeDefined();
    expect(payment.create).toHaveBeenCalled();
  });

  it("accepts payment that fits in effective remaining (remaining - pending)", async () => {
    const { layer, settlement, member, payment } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(
      makeSettlement({ ...BASE_SETTLEMENT, remainingAmount: 10000 }),
    );
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([
      makePayment({ amount: 4000, status: PAYMENT_STATUSES.PAYMENT_SUBMITTED }),
    ]);
    vi.mocked(payment.create).mockImplementation(async (data) =>
      makePayment({ ...data, id: "p-new" }),
    );
    vi.mocked(settlement.updateRemainingAmount).mockResolvedValue(undefined as never);

    const result = await run(
      createPayment({ settlementId: "s1", amount: 6000, method: "transfer" }, "u1"),
      layer,
    );

    expect(result).toBeDefined();
    expect(payment.create).toHaveBeenCalled();
  });

  it("auto-confirms payment when submitter is creditor and updates settlement", async () => {
    const { layer, settlement, member, payment } = makeLayer();
    vi.mocked(settlement.findById).mockResolvedValue(BASE_SETTLEMENT);
    // creditor submits
    vi.mocked(member.verifyActiveMembership).mockResolvedValue({
      id: "m2",
      role: "member",
    } as never);
    vi.mocked(payment.findBySettlementId).mockResolvedValue([]);
    vi.mocked(payment.create).mockImplementation(async (data) =>
      makePayment({ ...data, id: "p-new" }),
    );
    vi.mocked(settlement.updateRemainingAmount).mockResolvedValue(undefined as never);

    await run(createPayment(INPUT, "u1"), layer);

    expect(payment.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: PAYMENT_STATUSES.CONFIRMED }),
    );
    expect(settlement.updateRemainingAmount).toHaveBeenCalled();
  });

  describe("cross settlements match exactly one full payment", () => {
    const CROSS_SETTLEMENT = makeSettlement({
      ...BASE_SETTLEMENT,
      fromCurrency: "USD",
      toCurrency: "PEN",
      rate: "3.75000000",
      rateSource: "manual",
      toAmount: 37500,
    });

    it("rejects a partial payment on a cross settlement", async () => {
      const { layer, settlement, member, payment } = makeLayer();
      vi.mocked(settlement.findById).mockResolvedValue(CROSS_SETTLEMENT);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([]);

      await expect(
        run(createPayment({ settlementId: "s1", amount: 4000, method: "transfer" }, "u1"), layer),
      ).rejects.toBeInstanceOf(SettlementOverpaid);
      expect(payment.create).not.toHaveBeenCalled();
    });

    it("rejects an amount that matches remaining but not the whole original amount", async () => {
      const { layer, settlement, member, payment } = makeLayer();
      vi.mocked(settlement.findById).mockResolvedValue(
        makeSettlement({ ...CROSS_SETTLEMENT, remainingAmount: 8000 }),
      );
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([]);

      await expect(
        run(createPayment({ settlementId: "s1", amount: 8000, method: "transfer" }, "u1"), layer),
      ).rejects.toBeInstanceOf(SettlementOverpaid);
      expect(payment.create).not.toHaveBeenCalled();
    });

    it("rejects a second payment while the first is submitted", async () => {
      const { layer, settlement, member, payment } = makeLayer();
      vi.mocked(settlement.findById).mockResolvedValue(CROSS_SETTLEMENT);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([
        makePayment({
          amount: 10000,
          status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
          submittedBy: "m1",
        }),
      ]);

      await expect(
        run(createPayment({ settlementId: "s1", amount: 10000, method: "transfer" }, "u1"), layer),
      ).rejects.toBeInstanceOf(SettlementOverpaid);
      expect(payment.create).not.toHaveBeenCalled();
    });

    it("accepts a full payment after the earlier cross payment was disputed", async () => {
      const { layer, settlement, member, payment, group, expense } = makeLayer();
      seedUsdDebt(group, expense);
      vi.mocked(settlement.findById).mockResolvedValue(CROSS_SETTLEMENT);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([
        makePayment({
          amount: 10000,
          status: PAYMENT_STATUSES.DISPUTED,
          submittedBy: "m1",
        }),
      ]);
      vi.mocked(payment.create).mockImplementation(async (data) =>
        makePayment({ ...data, id: "p-new" }),
      );

      const result = await run(
        createPayment({ settlementId: "s1", amount: 10000, method: "transfer" }, "u1"),
        layer,
      );

      expect(result).toBeDefined();
      expect(payment.create).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 10000, status: PAYMENT_STATUSES.PAYMENT_SUBMITTED }),
      );
    });

    it("accepts a full payment after the earlier cross payment was deleted", async () => {
      const { layer, settlement, member, payment, group, expense } = makeLayer();
      seedUsdDebt(group, expense);
      vi.mocked(settlement.findById).mockResolvedValue(CROSS_SETTLEMENT);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([
        makePayment({
          amount: 10000,
          status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
          submittedBy: "m1",
          deletedAt: new Date(),
        }),
      ]);
      vi.mocked(payment.create).mockImplementation(async (data) =>
        makePayment({ ...data, id: "p-new" }),
      );

      const result = await run(
        createPayment({ settlementId: "s1", amount: 10000, method: "transfer" }, "u1"),
        layer,
      );

      expect(result).toBeDefined();
      expect(payment.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 10000 }));
    });
  });

  describe("no double coverage of the same debt when a cross settlement is involved", () => {
    it("rejects a cross payment already covered by a paid legacy same-currency settlement", async () => {
      const { layer, member, settlement, payment, group, expense } = makeLayer();
      seedUsdDebt(group, expense, { currency: "USD", groupCurrency: "USD" });
      vi.mocked(settlement.findById).mockResolvedValue(USD_TO_PEN);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      const legacySame = makeSettlement({
        id: "s-same-legacy",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        originalAmount: 10000,
        remainingAmount: 0,
        status: "settled",
        fromCurrency: null,
        toCurrency: null,
      });
      vi.mocked(settlement.findByGroupId).mockResolvedValue([USD_TO_PEN, legacySame]);
      vi.mocked(payment.findBySettlementId).mockImplementation(async (id) =>
        id === "s-same-legacy"
          ? [
              makePayment({
                id: "p-paid",
                settlementId: "s-same-legacy",
                amount: 10000,
                status: PAYMENT_STATUSES.CONFIRMED,
              }),
            ]
          : [],
      );

      vi.mocked(payment.create).mockImplementation(async (data) =>
        makePayment({ ...data, id: "p-new" }),
      );

      await expect(
        run(
          createPayment({ settlementId: "s-cross", amount: 10000, method: "transfer" }, "u1"),
          layer,
        ),
      ).rejects.toBeInstanceOf(SettlementOverpaid);
      expect(payment.create).not.toHaveBeenCalled();
    });

    it("rejects a second cross payment when another cross payment is still pending", async () => {
      const { layer, member, settlement, payment, group, expense } = makeLayer();
      seedUsdDebt(group, expense);
      const secondCross = makeSettlement({ ...USD_TO_PEN, id: "s-cross-2" });
      vi.mocked(settlement.findById).mockResolvedValue(secondCross);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(settlement.findByGroupId).mockResolvedValue([USD_TO_PEN, secondCross]);
      vi.mocked(payment.findBySettlementId).mockImplementation(async (id) =>
        id === "s-cross"
          ? [
              makePayment({
                id: "p-pending",
                settlementId: "s-cross",
                amount: 10000,
                status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
              }),
            ]
          : [],
      );

      vi.mocked(payment.create).mockImplementation(async (data) =>
        makePayment({ ...data, id: "p-new" }),
      );

      await expect(
        run(
          createPayment({ settlementId: "s-cross-2", amount: 10000, method: "transfer" }, "u1"),
          layer,
        ),
      ).rejects.toBeInstanceOf(SettlementOverpaid);
      expect(payment.create).not.toHaveBeenCalled();
    });

    it("rejects a same-currency payment while a cross payment is pending for the pair", async () => {
      const { layer, member, settlement, payment, group, expense } = makeLayer();
      seedUsdDebt(group, expense);
      const same = makeSettlement({
        id: "s-same",
        groupId: "g1",
        debtorId: "m1",
        creditorId: "m2",
        originalAmount: 10000,
        remainingAmount: 10000,
        fromCurrency: "USD",
        toCurrency: "USD",
      });
      vi.mocked(settlement.findById).mockResolvedValue(same);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(settlement.findByGroupId).mockResolvedValue([USD_TO_PEN, same]);
      vi.mocked(payment.findBySettlementId).mockImplementation(async (id) =>
        id === "s-cross"
          ? [
              makePayment({
                id: "p-pending",
                settlementId: "s-cross",
                amount: 10000,
                status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
              }),
            ]
          : [],
      );

      vi.mocked(payment.create).mockImplementation(async (data) =>
        makePayment({ ...data, id: "p-new" }),
      );

      await expect(
        run(
          createPayment({ settlementId: "s-same", amount: 10000, method: "transfer" }, "u1"),
          layer,
        ),
      ).rejects.toBeInstanceOf(SettlementOverpaid);
      expect(payment.create).not.toHaveBeenCalled();
    });

    it("accepts a cross payment for the whole open debt when nothing else covers it", async () => {
      const { layer, member, settlement, payment, group, expense } = makeLayer();
      seedUsdDebt(group, expense);
      vi.mocked(settlement.findById).mockResolvedValue(USD_TO_PEN);
      vi.mocked(member.verifyActiveMembership).mockResolvedValue({
        id: "m1",
        role: "member",
      } as never);
      vi.mocked(settlement.findByGroupId).mockResolvedValue([USD_TO_PEN]);
      vi.mocked(payment.findBySettlementId).mockResolvedValue([]);
      vi.mocked(payment.create).mockImplementation(async (data) =>
        makePayment({ ...data, id: "p-new" }),
      );

      const result = await run(
        createPayment({ settlementId: "s-cross", amount: 10000, method: "transfer" }, "u1"),
        layer,
      );

      expect(result).toBeDefined();
      expect(payment.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 10000 }));
    });
  });

  it("fails with InternalError when repo throws", async () => {
    const { layer, settlement } = makeLayer();
    vi.mocked(settlement.findById).mockRejectedValue(new Error("db down"));

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(InternalError);
  });
});
