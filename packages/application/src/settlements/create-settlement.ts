import type { IGroupMemberRepository, ISettlementRepository } from "@rakoi/domain/repositories";
import type { Result, Settlement } from "@rakoi/domain/types";

export type CreateSettlementInput = {
  groupId: string;
  debtorId: string;
  creditorId: string;
  amount: number;
};

export type CreateSettlementError =
  | { code: "SELF_SETTLEMENT"; message: string }
  | { code: "NOT_MEMBER"; message: string }
  | { code: "NOT_PARTY"; message: string };

export async function createSettlement(
  repos: {
    memberRepo: IGroupMemberRepository;
    settlementRepo: ISettlementRepository;
  },
  data: CreateSettlementInput,
  userId: string,
): Promise<Result<Settlement, CreateSettlementError>> {
  const { groupId, debtorId, creditorId, amount } = data;

  if (debtorId === creditorId) {
    return {
      data: null,
      error: { code: "SELF_SETTLEMENT", message: "Cannot settle with yourself" },
    };
  }

  const membership = await repos.memberRepo.verifyActiveMembership(groupId, userId);
  if (!membership) {
    return { data: null, error: { code: "NOT_MEMBER", message: "Not a member of this group" } };
  }

  if (membership.id !== debtorId && membership.id !== creditorId) {
    return {
      data: null,
      error: { code: "NOT_PARTY", message: "You can only create settlements you are a party to" },
    };
  }

  const settlement = await repos.settlementRepo.create({
    groupId,
    debtorId,
    creditorId,
    originalAmount: amount,
    remainingAmount: amount,
  });

  return { data: settlement, error: null };
}
