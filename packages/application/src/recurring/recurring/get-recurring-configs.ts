import { Effect } from "effect";
import { MemberRepo, RecurringConfigRepo } from "../../services";
import { NotMember, InternalError } from "../../errors/payment.errors";
import type { RecurringConfig } from "@rakoi/domain/types";

export const getRecurringConfigs = (
  groupId: string,
  actorId: string,
): Effect.Effect<RecurringConfig[], NotMember | InternalError, MemberRepo | RecurringConfigRepo> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const configRepo = yield* RecurringConfigRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(groupId, actorId),
      catch: () => new InternalError({ operation: "getRecurringConfigs:verifyMembership" }),
    });

    if (!membership) {
      return yield* Effect.fail(new NotMember());
    }

    const configs = yield* Effect.tryPromise({
      try: () => configRepo.findByGroupId(groupId),
      catch: () => new InternalError({ operation: "getRecurringConfigs:findByGroupId" }),
    });

    return configs;
  });
