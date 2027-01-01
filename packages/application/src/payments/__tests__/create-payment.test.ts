import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createPayment } from "../create-payment";
import { MemberRepo, SettlementRepo, PaymentRepo } from "../../services";
import { mockMemberRepo, mockSettlementRepo, mockPaymentRepo } from "../../__tests__/mocks/repos";
import {
  SettlementNotFound,
  NotMember,
  NotParty,
  SettlementOverpaid,
  AlreadySettled,
  InternalError,
} from "../../errors";
import { makeSettlement, makePayment } from "@rakoi/domain/testing";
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
  } = {},
) {
  const member = overrides.member ?? mockMemberRepo();
  const settlement = overrides.settlement ?? mockSettlementRepo();
  const payment = overrides.payment ?? mockPaymentRepo();
  return {
    layer: Layer.mergeAll(
      Layer.succeed(MemberRepo, member),
      Layer.succeed(SettlementRepo, settlement),
      Layer.succeed(PaymentRepo, payment),
    ),
    member,
    settlement,
    payment,
  };
}

function run<A, E>(
  effect: Effect.Effect<A, E, MemberRepo | SettlementRepo | PaymentRepo>,
  layer: Layer.Layer<MemberRepo | SettlementRepo | PaymentRepo>,
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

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
      const { layer, settlement, member, payment } = makeLayer();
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

  it("fails with InternalError when repo throws", async () => {
    const { layer, settlement } = makeLayer();
    vi.mocked(settlement.findById).mockRejectedValue(new Error("db down"));

    await expect(run(createPayment(INPUT, "u1"), layer)).rejects.toBeInstanceOf(InternalError);
  });
});
