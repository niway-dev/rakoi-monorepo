import { describe, it, expect, vi } from "vitest";
import { createSettlement } from "../create-settlement";
import { mockMemberRepo, mockSettlementRepo } from "../../__tests__/mocks/repos";
import { makeSettlement } from "@rakoi/domain/testing";

describe("createSettlement", () => {
  it("rejects debtor === creditor", async () => {
    const memberRepo = mockMemberRepo();
    const settlementRepo = mockSettlementRepo();

    const result = await createSettlement(
      { memberRepo, settlementRepo },
      { groupId: "g1", debtorId: "m1", creditorId: "m1", amount: 100 },
      "user-1",
    );

    expect(result.error?.code).toBe("SELF_SETTLEMENT");
  });

  it("rejects when user isn't a party", async () => {
    const memberRepo = mockMemberRepo();
    const settlementRepo = mockSettlementRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m9",
      role: "member",
    } as never);

    const result = await createSettlement(
      { memberRepo, settlementRepo },
      { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 100 },
      "user-1",
    );

    expect(result.error?.code).toBe("NOT_PARTY");
  });

  it("creates settlement when user is the debtor", async () => {
    const memberRepo = mockMemberRepo();
    const settlementRepo = mockSettlementRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
      id: "m1",
      role: "member",
    } as never);
    vi.mocked(settlementRepo.findOpenByPair).mockResolvedValue(null);
    vi.mocked(settlementRepo.create).mockResolvedValue(
      makeSettlement({ groupId: "g1", debtorId: "m1", creditorId: "m2" }),
    );

    const result = await createSettlement(
      { memberRepo, settlementRepo },
      { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 2500 },
      "user-1",
    );

    expect(result.error).toBeNull();
    expect(settlementRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ originalAmount: 2500, remainingAmount: 2500 }),
    );
  });

  it("reuses existing open settlement for the same pair instead of creating a new one", async () => {
    const memberRepo = mockMemberRepo();
    const settlementRepo = mockSettlementRepo();
    vi.mocked(memberRepo.verifyActiveMembership).mockResolvedValue({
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
    vi.mocked(settlementRepo.findOpenByPair).mockResolvedValue(existing);

    const result = await createSettlement(
      { memberRepo, settlementRepo },
      { groupId: "g1", debtorId: "m1", creditorId: "m2", amount: 2500 },
      "user-1",
    );

    expect(result.error).toBeNull();
    expect(result.data).toBe(existing);
    expect(settlementRepo.findOpenByPair).toHaveBeenCalledWith("g1", "m1", "m2");
    expect(settlementRepo.create).not.toHaveBeenCalled();
  });
});
