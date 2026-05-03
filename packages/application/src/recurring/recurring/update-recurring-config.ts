import { Effect } from "effect";
import { MemberRepo, RecurringConfigRepo } from "../../services";
import { NotMember, InternalError } from "../../errors/payment.errors";
import { NotAdmin } from "../../errors/groups.errors";
import { ConfigNotFound } from "../../errors/recurring.errors";

export type UpdateRecurringConfigInput = {
  configId: string;
  groupId: string;
  updates: Record<string, unknown>;
};

export const updateRecurringConfig = (
  data: UpdateRecurringConfigInput,
  actorId: string,
): Effect.Effect<
  { updated: true },
  NotMember | NotAdmin | ConfigNotFound | InternalError,
  MemberRepo | RecurringConfigRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const configRepo = yield* RecurringConfigRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(data.groupId, actorId),
      catch: () => new InternalError({ operation: "updateRecurringConfig:verifyMembership" }),
    });

    if (!membership) {
      return yield* Effect.fail(new NotMember());
    }

    if (membership.role !== "admin") {
      return yield* Effect.fail(new NotAdmin());
    }

    const config = yield* Effect.tryPromise({
      try: () => configRepo.findById(data.configId),
      catch: () => new InternalError({ operation: "updateRecurringConfig:findById" }),
    });

    if (!config || config.groupId !== data.groupId) {
      return yield* Effect.fail(new ConfigNotFound({ configId: data.configId }));
    }

    yield* Effect.tryPromise({
      try: () => configRepo.update(data.configId, data.updates as never),
      catch: () => new InternalError({ operation: "updateRecurringConfig:update" }),
    });

    return { updated: true as const };
  });
