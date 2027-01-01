import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { disputePayment } from "../dispute-payment";
import {
  PaymentRepo,
  SettlementRepo,
  MemberRepo,
  GroupRepo,
  NotificationRepo,
} from "../../services";
import {
  mockPaymentRepo,
  mockSettlementRepo,
  mockMemberRepo,
  mockGroupRepo,
  mockNotificationRepo,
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
  } = {},
) {
  const paymentRepo = overrides.paymentRepo ?? mockPaymentRepo();
  const settlementRepo = overrides.settlementRepo ?? mockSettlementRepo();
  const memberRepo = overrides.memberRepo ?? mockMemberRepo();
  const groupRepo = overrides.groupRepo ?? mockGroupRepo();
  const notificationRepo = overrides.notificationRepo ?? mockNotificationRepo();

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
    id: "n1",
    userId: debtorUserId,
    type: "payment_disputed",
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
  );
}

function run<T, E>(
  effect: Effect.Effect<
    T,
    E,
    PaymentRepo | SettlementRepo | MemberRepo | GroupRepo | NotificationRepo
  >,
  layer = makeLayer(),
) {
  return Effect.runPromise(effect.pipe(Effect.provide(layer)));
}

describe("disputePayment", () => {
  it("returns { disputed: true } on happy path", async () => {
    const result = await run(disputePayment(paymentId, undefined, creditorUserId));
    expect(result).toEqual({ disputed: true });
  });

  it("calls paymentRepo.updateStatus with DISPUTED", async () => {
    const paymentRepo = mockPaymentRepo();
    vi.mocked(paymentRepo.findById).mockResolvedValue(testPayment);
    vi.mocked(paymentRepo.updateStatus).mockResolvedValue(undefined);
    const layer = makeLayer({ paymentRepo });
    await run(disputePayment(paymentId, "wrong amount", creditorUserId), layer);
    expect(vi.mocked(paymentRepo.updateStatus)).toHaveBeenCalledWith(
      paymentId,
      PAYMENT_STATUSES.DISPUTED,
      expect.objectContaining({ disputedAt: expect.any(Date), disputeReason: "wrong amount" }),
    );
  });

  it("does NOT touch settlement remaining amount", async () => {
    const settlementRepo = mockSettlementRepo();
    vi.mocked(settlementRepo.findById).mockResolvedValue(testSettlement);
    const layer = makeLayer({ settlementRepo });
    await run(disputePayment(paymentId, undefined, creditorUserId), layer);
    expect(vi.mocked(settlementRepo.updateRemainingAmount)).not.toHaveBeenCalled();
  });

  it("fails with PaymentNotFound when payment does not exist", async () => {
    const paymentRepo = mockPaymentRepo();
    vi.mocked(paymentRepo.findById).mockResolvedValue(null);
    const layer = makeLayer({ paymentRepo });
    await expect(
      run(disputePayment(paymentId, undefined, creditorUserId), layer),
    ).rejects.toMatchObject({
      _tag: "PaymentNotFound",
    });
  });

  it("fails with PaymentNotSubmitted when status is CONFIRMED", async () => {
    const paymentRepo = mockPaymentRepo();
    vi.mocked(paymentRepo.findById).mockResolvedValue(
      makePayment({ ...testPayment, status: PAYMENT_STATUSES.CONFIRMED }),
    );
    const layer = makeLayer({ paymentRepo });
    await expect(
      run(disputePayment(paymentId, undefined, creditorUserId), layer),
    ).rejects.toMatchObject({
      _tag: "PaymentNotSubmitted",
    });
  });

  it("fails with NotCreditor when actor is not the creditor", async () => {
    const memberRepo = mockMemberRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue(
      makeMember({ id: debtorMemberId, groupId, userId: creditorUserId }),
    );
    vi.mocked(memberRepo.getActiveMembers).mockResolvedValue([
      { memberId: debtorMemberId, userId: debtorUserId, displayName: "Debtor", isOffline: false },
    ]);
    const layer = makeLayer({ memberRepo });
    await expect(
      run(disputePayment(paymentId, undefined, creditorUserId), layer),
    ).rejects.toMatchObject({
      _tag: "NotCreditor",
    });
  });

  it("words the dispute notification in the settlement's currency", async () => {
    const settlementRepo = mockSettlementRepo();
    vi.mocked(settlementRepo.findById).mockResolvedValue(
      makeSettlement({ ...testSettlement, fromCurrency: "JPY" }),
    );
    const notificationRepo = mockNotificationRepo();
    const layer = makeLayer({ settlementRepo, notificationRepo });
    await run(disputePayment(paymentId, undefined, creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Creditor User disputed your ¥5000 payment",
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
    await run(disputePayment(paymentId, undefined, creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Creditor User disputed your US$50.00 payment",
      }),
    );
  });

  it("sends dispute reason as notification body when reason is provided", async () => {
    const notificationRepo = mockNotificationRepo();
    vi.mocked(notificationRepo.create).mockResolvedValue({
      id: "n1",
      userId: debtorUserId,
      type: "payment_disputed",
      title: "",
      body: null,
      data: null,
      isRead: false,
      createdAt: new Date(),
    });
    const layer = makeLayer({ notificationRepo });
    await run(disputePayment(paymentId, "Incorrect amount", creditorUserId), layer);
    expect(vi.mocked(notificationRepo.create)).toHaveBeenCalledWith(
      expect.objectContaining({ body: "Reason: Incorrect amount" }),
    );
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
      await run(disputePayment(paymentId, undefined, creditorUserId), layer);
      return vi.mocked(notificationRepo.create).mock.calls[0]![0].title;
    }

    it("uses the currency the debt is in, not the group's", async () => {
      expect(await titleFor("USD", "PEN")).toBe("Creditor User disputed your US$50.00 payment");
    });

    it("uses the group's currency when the settlement has none", async () => {
      expect(await titleFor(null, "USD")).toBe("Creditor User disputed your US$50.00 payment");
    });

    it("uses the currency's own number of decimals", async () => {
      expect(await titleFor("JPY", "PEN")).toBe("Creditor User disputed your ¥5000 payment");
    });

    it("still writes soles as S/", async () => {
      expect(await titleFor(null, "PEN")).toBe("Creditor User disputed your S/50.00 payment");
    });
  });
});
