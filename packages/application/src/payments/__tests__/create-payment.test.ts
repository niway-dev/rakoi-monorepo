import { describe, it, expect, vi } from "vitest";
import { createPayment } from "../create-payment";
import { mockMemberRepo, mockSettlementRepo, mockPaymentRepo } from "../../__tests__/mocks/repos";
import { makeSettlement, makePayment } from "@rakoi/domain/testing";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

describe("createPayment", () => {
  function setupHappyPath(
    opts: { settlementOverrides?: Parameters<typeof makeSettlement>[0] } = {},
  ) {
    const memberRepo = mockMemberRepo();
    const settlementRepo = mockSettlementRepo();
    const paymentRepo = mockPaymentRepo();

    const settlement = makeSettlement({
      id: "s1",
      groupId: "g1",
      debtorId: "m1",
      creditorId: "m2",
      originalAmount: 10000,
      remainingAmount: 10000,
      status: "pending",
      ...opts.settlementOverrides,
    });

    vi.mocked(settlementRepo.findById).mockResolvedValue(settlement);
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(paymentRepo.findBySettlementId).mockResolvedValue([]);
    vi.mocked(paymentRepo.create).mockImplementation(async (data) =>
      makePayment({ ...data, id: "p-new" }),
    );

    return { memberRepo, settlementRepo, paymentRepo, settlement };
  }

  it("rejects payment whose amount + sum of pending payments exceeds remainingAmount", async () => {
    const { memberRepo, settlementRepo, paymentRepo } = setupHappyPath({
      settlementOverrides: { remainingAmount: 6666 },
    });
    vi.mocked(paymentRepo.findBySettlementId).mockResolvedValue([
      makePayment({
        amount: 6666,
        status: PAYMENT_STATUSES.PAYMENT_SUBMITTED,
      }),
    ]);

    const result = await createPayment(
      { memberRepo, settlementRepo, paymentRepo },
      { settlementId: "s1", amount: 6666, method: "transfer" },
      "user-1",
    );

    expect(result.error?.code).toBe("AMOUNT_EXCEEDS_REMAINING");
    expect(paymentRepo.create).not.toHaveBeenCalled();
  });

  it("ignores disputed payments when computing in-flight pending", async () => {
    const { memberRepo, settlementRepo, paymentRepo } = setupHappyPath({
      settlementOverrides: { remainingAmount: 6666 },
    });
    vi.mocked(paymentRepo.findBySettlementId).mockResolvedValue([
      makePayment({ amount: 6666, status: PAYMENT_STATUSES.DISPUTED }),
    ]);

    const result = await createPayment(
      { memberRepo, settlementRepo, paymentRepo },
      { settlementId: "s1", amount: 6666, method: "transfer" },
      "user-1",
    );

    expect(result.error).toBeNull();
    expect(paymentRepo.create).toHaveBeenCalled();
  });

  it("accepts payment that fits in effective remaining (remaining - pending)", async () => {
    const { memberRepo, settlementRepo, paymentRepo } = setupHappyPath({
      settlementOverrides: { remainingAmount: 10000 },
    });
    vi.mocked(paymentRepo.findBySettlementId).mockResolvedValue([
      makePayment({ amount: 4000, status: PAYMENT_STATUSES.PAYMENT_SUBMITTED }),
    ]);

    const result = await createPayment(
      { memberRepo, settlementRepo, paymentRepo },
      { settlementId: "s1", amount: 6000, method: "transfer" },
      "user-1",
    );

    expect(result.error).toBeNull();
    expect(paymentRepo.create).toHaveBeenCalled();
  });
});
