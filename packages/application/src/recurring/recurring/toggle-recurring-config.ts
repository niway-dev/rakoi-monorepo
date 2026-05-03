import { Effect } from "effect";
import { MemberRepo, RecurringConfigRepo } from "../../services";
import { NotMember, InternalError } from "../../errors/payment.errors";
import { NotAdmin } from "../../errors/groups.errors";

export type ToggleRecurringConfigInput = {
  configId: string;
  groupId: string;
  active: boolean;
};

export const toggleRecurringConfig = (
  data: ToggleRecurringConfigInput,
  actorId: string,
): Effect.Effect<
  { active: boolean },
  NotMember | NotAdmin | InternalError,
  MemberRepo | RecurringConfigRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const configRepo = yield* RecurringConfigRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(data.groupId, actorId),
      catch: () => new InternalError({ operation: "toggleRecurringConfig:verifyMembership" }),
    });

    if (!membership) {
      return yield* Effect.fail(new NotMember());
    }

    if (membership.role !== "admin") {
      return yield* Effect.fail(new NotAdmin());
    }

    yield* Effect.tryPromise({
      try: () => configRepo.setActive(data.configId, data.active),
      catch: () => new InternalError({ operation: "toggleRecurringConfig:setActive" }),
    });

    return { active: data.active };
  });
