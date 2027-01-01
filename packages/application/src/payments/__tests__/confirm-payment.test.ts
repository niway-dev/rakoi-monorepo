import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { confirmPayment } from "../confirm-payment";
import {
  PaymentRepo,
  SettlementRepo,
  MemberRepo,
  GroupRepo,
  NotificationRepo,
  ExpenseRepo,
} from "../../services";
import {
  mockPaymentRepo,
  mockSettlementRepo,
  mockMemberRepo,
  mockGroupRepo,
  mockNotificationRepo,
  mockExpenseRepo,
} from "../../__tests__/mocks/repos";
import { makePayment, makeSettlement, makeMember, makeGroup } from "@rakoi/domain/testing";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

const paymentId = "pay-1";
const settlementId = "set-1";
const groupId = "grp-1";
const creditorMemberId = "mem-creditor";
const debtorMemberId = "mem-debtor";
const creditorUserId = "usr-creditor";
const debtorUserId = "usr-debtor";

const testPayment = makePayment({
  id: paymentId,
  settlementId,
  amount: 5000,
  status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
  submittedBy: debtorMemberId,
});

const testSettlement = makeSettlement({
  id: settlementId,
  groupId,
  debtorId: debtorMemberId,
  creditorId: creditorMemberId,
  originalAmount: 10000,
  remainingAmount: 10000,
});

const testMembership = makeMember({
  id: creditorMemberId,
  groupId,
  userId: creditorUserId,
  displayName: "Creditor User",
});

const testGroup = makeGroup({ id: groupId, name: "Test Group" });

function makeLayer(
  overrides: {
    paymentRepo?: ReturnType<typeof mockPaymentRepo>;
    settlementRepo?: ReturnType<typeof mockSettlementRepo>;
    memberRepo?: ReturnType<typeof mockMemberRepo>;
    groupRepo?: ReturnType<typeof mockGroupRepo>;
    notificationRepo?: ReturnType<typeof mockNotificationRepo>;
    expenseRepo?: ReturnType<typeof mockExpenseRepo>;
  } = {},
) {
  const paymentRepo = overrides.paymentRepo ?? mockPaymentRepo();
  const settlementRepo = overrides.settlementRepo ?? mockSettlementRepo();
  const memberRepo = overrides.memberRepo ?? mockMemberRepo();
  const groupRepo = overrides.groupRepo ?? mockGroupRepo();
  const notificationRepo = overrides.notificationRepo ?? mockNotificationRepo();
  const expenseRepo = overrides.expenseRepo ?? mockExpenseRepo();

  // Apply defaults only for methods that don't already have a mock implementation.
  // This lets a test pre-configure specific behaviors on a repo before passing it
  // as an override, without losing the other defaults.
  const ensureMock = <T extends (...args: any[]) => any>(fn: T, value: any) => {
    const m = vi.mocked(fn);
    if (m.getMockImplementation() === undefined && m.mock.results.length === 0) {
      m.mockResolvedValue(value);
    }
  };

  ensureMock(paymentRepo.findById, testPayment);
  ensureMock(paymentRepo.updateStatus, undefined);
  ensureMock(settlementRepo.findById, testSettlement);
  ensureMock(settlementRepo.findByGroupId, [testSettlement]);
  ensureMock(settlementRepo.updateRemainingAmount, undefined);
  ensureMock(paymentRepo.findBySettlementId, [testPayment]);
  ensureMock(expenseRepo.findByGroupId, []);
  ensureMock(expenseRepo.getPayersForExpenses, []);
  ensureMock(expenseRepo.getSplitsForExpenses, []);
  ensureMock(memberRepo.verifyActiveMembership, testMembership);
  ensureMock(memberRepo.getActiveMembers, [
    {
      memberId: debtorMemberId,
      userId: debtorUserId,
      displayName: "Debtor User",
      isOffline: false,
    },
  ]);
  ensureMock(groupRepo.findById, testGroup);
  ensureMock(notificationRepo.create, {
    id: "notif-1",
    userId: debtorUserId,
    type: "payment_confirmed",
    title: "",
    body: null,
    data: null,
    isRead: false,
    createdAt: new Date(),
  });

  return Layer.mergeAll(
    Layer.succeed(PaymentRepo, paymentRepo),
    Layer.succeed(SettlementRepo, settlementRepo),
    Layer.succeed(MemberRepo, memberRepo),
    Layer.succeed(GroupRepo, groupRepo),
    Layer.succeed(NotificationRepo, notificationRepo),
    Layer.succeed(ExpenseRepo, expenseRepo),
  );
}

function run<T, E>(
  effect: Effect.Effect<
    T,
    E,
    PaymentRepo | SettlementRepo | MemberRepo | GroupRepo | NotificationRepo | ExpenseRepo
  >,
  layer = makeLayer(),
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

describe("confirmPayment", () => {
  it("returns { confirmed: true } on happy path", async () => {
    const result = await run(confirmPayment(paymentId, creditorUserId));
    expect(result).toEqual({ confirmed: true });
  });

  it("calls paymentRepo.updateStatus with CONFIRMED", async () => {
    const paymentRepo = mockPaymentRepo();
    const layer = makeLayer({ paymentRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(paymentRepo.updateStatus)).toHaveBeenCalledWith(
      paymentId,
      PAYMENT_STATUSES.CONFIRMED,
      expect.objectContaining({ confirmedAt: expect.any(Date) }),
    );
  });

  it("recalculates settlement remaining amount", async () => {
    const settlementRepo = mockSettlementRepo();
    const layer = makeLayer({ settlementRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(settlementRepo.updateRemainingAmount)).toHaveBeenCalledWith(
      settlementId,
      5000, // 10000 - 5000
      "partially_paid",
      undefined,
    );
  });

  it("marks settlement as SETTLED when payment clears remaining", async () => {
    const settlementWithExactRemaining = makeSettlement({
      ...testSettlement,
      remainingAmount: 5000,
    });
    const settlementRepo = mockSettlementRepo();
    vi.mocked(settlementRepo.findById).mockResolvedValue(settlementWithExactRemaining);
    vi.mocked(settlementRepo.updateRemainingAmount).mockResolvedValue(undefined);
    const layer = makeLayer({ settlementRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(settlementRepo.updateRemainingAmount)).toHaveBeenCalledWith(
      settlementId,
      0,
      "settled",
      expect.any(Date),
    );
  });

  it("fails with PaymentNotFound when payment does not exist", async () => {
    const paymentRepo = mockPaymentRepo();
    vi.mocked(paymentRepo.findById).mockResolvedValue(null);
    const layer = makeLayer({ paymentRepo });
    await expect(run(confirmPayment(paymentId, creditorUserId), layer)).rejects.toMatchObject({
      _tag: "PaymentNotFound",
      paymentId,
    });
  });

  it("fails with PaymentNotSubmitted when status is CONFIRMED", async () => {
    const paymentRepo = mockPaymentRepo();
    vi.mocked(paymentRepo.findById).mockResolvedValue(
      makePayment({ ...testPayment, status: PAYMENT_STATUSES.CONFIRMED }),
    );
    const layer = makeLayer({ paymentRepo });
    await expect(run(confirmPayment(paymentId, creditorUserId), layer)).rejects.toMatchObject({
      _tag: "PaymentNotSubmitted",
    });
  });

  it("fails with NotMember when actor is not in the group", async () => {
    const memberRepo = mockMemberRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(null);
    const layer = makeLayer({ memberRepo });
    await expect(run(confirmPayment(paymentId, creditorUserId), layer)).rejects.toMatchObject({
      _tag: "NotMember",
    });
  });

  it("fails with NotCreditor when actor is the debtor not creditor", async () => {
    const memberRepo = mockMemberRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(
      makeMember({ id: debtorMemberId, groupId, userId: creditorUserId }),
    );
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: debtorMemberId, userId: debtorUserId, displayName: "Debtor", isOffline: false },
    ]);
    const layer = makeLayer({ memberRepo });
    await expect(run(confirmPayment(paymentId, creditorUserId), layer)).rejects.toMatchObject({
      _tag: "NotCreditor",
    });
  });

  it("fails with SettlementOverpaid when payment exceeds remaining", async () => {
    const settlementRepo = mockSettlementRepo();
    vi.mocked(settlementRepo.findById).mockResolvedValue(
      makeSettlement({ ...testSettlement, remainingAmount: 1000 }), // payment is 5000
    );
    vi.mocked(settlementRepo.updateRemainingAmount).mockResolvedValue(undefined);
    const layer = makeLayer({ settlementRepo });
    await expect(run(confirmPayment(paymentId, creditorUserId), layer)).rejects.toMatchObject({
      _tag: "SettlementOverpaid",
    });
  });

  it("sends notification to debtor when debtor has a userId", async () => {
    const notificationRepo = mockNotificationRepo();
    vi.mocked(notificationRepo.create).mockResolvedValue({
      id: "n1",
      userId: debtorUserId,
      type: "payment_confirmed",
      title: "",
      body: null,
      data: null,
      isRead: false,
      createdAt: new Date(),
    });
    const layer = makeLayer({ notificationRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({ userId: debtorUserId, type: "payment_confirmed" }),
    );
  });

  it("words the payment notification in the settlement's currency", async () => {
    const settlementRepo = mockSettlementRepo();
    vi.mocked(settlementRepo.findById).mockResolvedValue(
      makeSettlement({ ...testSettlement, fromCurrency: "JPY" }),
    );
    const notificationRepo = mockNotificationRepo();
    const layer = makeLayer({ settlementRepo, notificationRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Creditor User confirmed your ¥5000 payment",
      }),
    );
  });

  it("uses the group currency when the settlement has none", async () => {
    const groupRepo = mockGroupRepo();
    vi.mocked(groupRepo.findById).mockResolvedValue(
      makeGroup({ id: groupId, name: "Test Group", currencyCode: "USD" }),
    );
    const notificationRepo = mockNotificationRepo();
    const layer = makeLayer({ groupRepo, notificationRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Creditor User confirmed your US$50.00 payment",
      }),
    );
  });

  it("skips notification when debtor is offline", async () => {
    const memberRepo = mockMemberRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(testMembership);
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: debtorMemberId, userId: debtorUserId, displayName: "Debtor", isOffline: true },
    ]);
    const notificationRepo = mockNotificationRepo();
    const layer = makeLayer({ memberRepo, notificationRepo });
    await run(confirmPayment(paymentId, creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).not.toHaveBeenCalled();
  });

  describe("currency of the amount in the title", () => {
    async function titleFor(fromCurrency: string | null, groupCurrency: string) {
      const settlementRepo = mockSettlementRepo();
      vi.mocked(settlementRepo.findById).mockResolvedValue(
        makeSettlement({ ...testSettlement, fromCurrency }),
      );
      vi.mocked(settlementRepo.updateRemainingAmount).mockResolvedValue(undefined);
      const groupRepo = mockGroupRepo();
      vi.mocked(groupRepo.findById).mockResolvedValue(
        makeGroup({ ...testGroup, currencyCode: groupCurrency }),
      );
      const notificationRepo = mockNotificationRepo();
      const layer = makeLayer({ settlementRepo, groupRepo, notificationRepo });
      await run(confirmPayment(paymentId, creditorUserId), layer);
      return vi.mocked(notificationRepo.create).mock.calls[0]![0].title;
    }

    it("uses the currency the debt is in, not the group's", async () => {
      expect(await titleFor("USD", "PEN")).toBe("Creditor User confirmed your US$50.00 payment");
    });

    it("uses the group's currency when the settlement has none", async () => {
      expect(await titleFor(null, "USD")).toBe("Creditor User confirmed your US$50.00 payment");
    });

    it("uses the currency's own number of decimals", async () => {
      expect(await titleFor("JPY", "PEN")).toBe("Creditor User confirmed your ¥5000 payment");
    });

    it("still writes soles as S/", async () => {
      expect(await titleFor(null, "PEN")).toBe("Creditor User confirmed your S/50.00 payment");
    });
  });
  describe("cross-currency double coverage guard", () => {
    it("does not let another unconfirmed payment block a confirmation", async () => {
      const paymentRepo = mockPaymentRepo();
      const settlementRepo = mockSettlementRepo();
      const groupRepo = mockGroupRepo();
      const expenseRepo = mockExpenseRepo();
      const pendingSame = makePayment({
        id: paymentId,
        settlementId: "set-same",
        amount: 4000,
        status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
        submittedBy: debtorMemberId,
      });
      const sameSettlement = makeSettlement({
        id: "set-same",
        groupId,
        debtorId: debtorMemberId,
        creditorId: creditorMemberId,
        originalAmount: 10000,
        remainingAmount: 10000,
        fromCurrency: "USD",
        toCurrency: "USD",
      });
      const crossSettlement = makeSettlement({
        id: "set-cross",
        groupId,
        debtorId: debtorMemberId,
        creditorId: creditorMemberId,
        originalAmount: 10000,
        remainingAmount: 6000,
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
      });
      vi.mocked(paymentRepo.findById).mockResolvedValue(pendingSame);
      vi.mocked(paymentRepo.updateStatus).mockResolvedValue(undefined);
      vi.mocked(settlementRepo.findById).mockResolvedValue(sameSettlement);
      vi.mocked(settlementRepo.updateRemainingAmount).mockResolvedValue(undefined);
      vi.mocked(settlementRepo.findByGroupId).mockResolvedValue([sameSettlement, crossSettlement]);
      vi.mocked(paymentRepo.findBySettlementId).mockImplementation(async (id) =>
        id === "set-same"
          ? [pendingSame]
          : id === "set-cross"
            ? [
                makePayment({
                  id: "pay-cross",
                  settlementId: "set-cross",
                  amount: 6000,
                  status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
                }),
              ]
            : [],
      );
      vi.mocked(groupRepo.findById).mockResolvedValue(
        makeGroup({ id: groupId, name: "Test Group", currencyCode: "PEN" }),
      );
      vi.mocked(expenseRepo.findByGroupId).mockResolvedValue([
        {
          id: "e-usd",
          description: "hotel",
          amount: 18000,
          currencyCode: "USD",
          splitType: "even",
          createdAt: new Date(),
        },
      ]);
      vi.mocked(expenseRepo.getPayersForExpenses).mockResolvedValue([
        { expenseId: "e-usd", memberId: creditorMemberId, displayName: "C", amount: 18000 },
      ]);
      vi.mocked(expenseRepo.getSplitsForExpenses).mockResolvedValue([
        {
          expenseId: "e-usd",
          memberId: debtorMemberId,
          displayName: "D",
          amount: 9000,
          extraAmount: 0,
        },
        {
          expenseId: "e-usd",
          memberId: creditorMemberId,
          displayName: "C",
          amount: 9000,
          extraAmount: 0,
        },
      ]);
      const layer = makeLayer({ paymentRepo, settlementRepo, groupRepo, expenseRepo });

      await run(confirmPayment(paymentId, creditorUserId), layer);
      expect(vi.mocked(paymentRepo.updateStatus)).toHaveBeenCalledWith(
        paymentId,
        PAYMENT_STATUSES.CONFIRMED,
        expect.anything(),
      );
    });

    it("rejects confirming a payment when a cross settlement already paid the same debt", async () => {
      const paymentRepo = mockPaymentRepo();
      const settlementRepo = mockSettlementRepo();
      const groupRepo = mockGroupRepo();
      const expenseRepo = mockExpenseRepo();
      const pendingSame = makePayment({
        id: paymentId,
        settlementId: "set-same",
        amount: 10000,
        status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
        submittedBy: debtorMemberId,
      });
      const sameSettlement = makeSettlement({
        id: "set-same",
        groupId,
        debtorId: debtorMemberId,
        creditorId: creditorMemberId,
        originalAmount: 10000,
        remainingAmount: 10000,
        fromCurrency: "USD",
        toCurrency: "USD",
      });
      const crossSettlement = makeSettlement({
        id: "set-cross",
        groupId,
        debtorId: debtorMemberId,
        creditorId: creditorMemberId,
        originalAmount: 10000,
        remainingAmount: 0,
        status: "settled",
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
      });
      vi.mocked(paymentRepo.findById).mockResolvedValue(pendingSame);
      vi.mocked(paymentRepo.updateStatus).mockResolvedValue(undefined);
      vi.mocked(settlementRepo.findById).mockResolvedValue(sameSettlement);
      vi.mocked(settlementRepo.updateRemainingAmount).mockResolvedValue(undefined);
      vi.mocked(settlementRepo.findByGroupId).mockResolvedValue([sameSettlement, crossSettlement]);
      vi.mocked(paymentRepo.findBySettlementId).mockImplementation(async (id) =>
        id === "set-same"
          ? [pendingSame]
          : id === "set-cross"
            ? [
                makePayment({
                  id: "pay-cross",
                  settlementId: "set-cross",
                  amount: 10000,
                  status: PAYMENT_STATUSES.CONFIRMED,
                }),
              ]
            : [],
      );
      vi.mocked(groupRepo.findById).mockResolvedValue(
        makeGroup({ id: groupId, name: "Test Group", currencyCode: "PEN" }),
      );
      vi.mocked(expenseRepo.findByGroupId).mockResolvedValue([
        {
          id: "e-usd",
          description: "hotel",
          amount: 20000,
          currencyCode: "USD",
          splitType: "even",
          createdAt: new Date(),
        },
      ]);
      vi.mocked(expenseRepo.getPayersForExpenses).mockResolvedValue([
        { expenseId: "e-usd", memberId: creditorMemberId, displayName: "C", amount: 20000 },
      ]);
      vi.mocked(expenseRepo.getSplitsForExpenses).mockResolvedValue([
        {
          expenseId: "e-usd",
          memberId: debtorMemberId,
          displayName: "D",
          amount: 10000,
          extraAmount: 0,
        },
        {
          expenseId: "e-usd",
          memberId: creditorMemberId,
          displayName: "C",
          amount: 10000,
          extraAmount: 0,
        },
      ]);
      const layer = makeLayer({ paymentRepo, settlementRepo, groupRepo, expenseRepo });

      await expect(run(confirmPayment(paymentId, creditorUserId), layer)).rejects.toMatchObject({
        _tag: "SettlementOverpaid",
      });
      expect(vi.mocked(paymentRepo.updateStatus)).not.toHaveBeenCalled();
    });

    it("allows confirming the only cross payment for the open debt", async () => {
      const paymentRepo = mockPaymentRepo();
      const settlementRepo = mockSettlementRepo();
      const groupRepo = mockGroupRepo();
      const expenseRepo = mockExpenseRepo();
      const pendingCross = makePayment({
        id: paymentId,
        settlementId: settlementId,
        amount: 10000,
        status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
        submittedBy: debtorMemberId,
      });
      const crossSettlement = makeSettlement({
        id: settlementId,
        groupId,
        debtorId: debtorMemberId,
        creditorId: creditorMemberId,
        originalAmount: 10000,
        remainingAmount: 10000,
        fromCurrency: "USD",
        toCurrency: "PEN",
        rate: "3.75000000",
        rateSource: "manual",
        toAmount: 37500,
      });
      vi.mocked(paymentRepo.findById).mockResolvedValue(pendingCross);
      vi.mocked(paymentRepo.updateStatus).mockResolvedValue(undefined);
      vi.mocked(settlementRepo.findById).mockResolvedValue(crossSettlement);
      vi.mocked(settlementRepo.updateRemainingAmount).mockResolvedValue(undefined);
      vi.mocked(settlementRepo.findByGroupId).mockResolvedValue([crossSettlement]);
      vi.mocked(paymentRepo.findBySettlementId).mockResolvedValue([pendingCross]);
      vi.mocked(groupRepo.findById).mockResolvedValue(
        makeGroup({ id: groupId, name: "Test Group", currencyCode: "PEN" }),
      );
      vi.mocked(expenseRepo.findByGroupId).mockResolvedValue([
        {
          id: "e-usd",
          description: "hotel",
          amount: 20000,
          currencyCode: "USD",
          splitType: "even",
          createdAt: new Date(),
        },
      ]);
      vi.mocked(expenseRepo.getPayersForExpenses).mockResolvedValue([
        { expenseId: "e-usd", memberId: creditorMemberId, displayName: "C", amount: 20000 },
      ]);
      vi.mocked(expenseRepo.getSplitsForExpenses).mockResolvedValue([
        {
          expenseId: "e-usd",
          memberId: debtorMemberId,
          displayName: "D",
          amount: 10000,
          extraAmount: 0,
        },
        {
          expenseId: "e-usd",
          memberId: creditorMemberId,
          displayName: "C",
          amount: 10000,
          extraAmount: 0,
        },
      ]);
      const layer = makeLayer({ paymentRepo, settlementRepo, groupRepo, expenseRepo });
      await expect(run(confirmPayment(paymentId, creditorUserId), layer)).resolves.toEqual({
        confirmed: true,
      });
    });
  });
});
