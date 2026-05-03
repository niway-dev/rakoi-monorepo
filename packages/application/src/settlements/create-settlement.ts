import { Effect } from "effect";
import type { Settlement } from "@rakoi/domain/types";
import { MemberRepo, SettlementRepo } from "../services";
import { InternalError, NotMember } from "../errors/payment.errors";
import { SelfSettlement, NotParty } from "../errors/settlements.errors";

export type CreateSettlementInput = {
  groupId: string;
  debtorId: string;
  creditorId: string;
  amount: number;
};

export const createSettlement = (
  data: CreateSettlementInput,
  userId: string,
): Effect.Effect<
  Settlement,
  SelfSettlement | NotMember | NotParty | InternalError,
  MemberRepo | SettlementRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const settlementRepo = yield* SettlementRepo;

    const { groupId, debtorId, creditorId, amount } = data;

    if (debtorId === creditorId) {
      yield* Effect.fail(new SelfSettlement());
      return undefined as never;
    }

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, userId),
      catch: () => new InternalError({ operation: "createSettlement.verifyMembership" }),
    });

    if (!membership) {
      yield* Effect.fail(new NotMember());
      return undefined as never;
    }

    if (membership.id !== debtorId && membership.id !== creditorId) {
      yield* Effect.fail(new NotParty());
      return undefined as never;
    }

    const existing = yield* Effect.tryPromise({
      try: () => settlementRepo.findOpenByPair(groupId, debtorId, creditorId),
      catch: () => new InternalError({ operation: "createSettlement.findOpenByPair" }),
    });

    if (existing) {
      return existing;
    }

    const settlement = yield* Effect.tryPromise({
      try: () =>
        settlementRepo.create({
          groupId,
          debtorId,
          creditorId,
          originalAmount: amount,
          remainingAmount: amount,
        }),
      catch: () => new InternalError({ operation: "createSettlement.create" }),
    });

    return settlement;
  });
