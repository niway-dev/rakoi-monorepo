import { Effect } from "effect";
import { dueDateOnOrAfter, utcDay } from "@rakoi/domain/recurring";
import { BillingPeriodRepo, MemberRepo, RecurringConfigRepo } from "../../services";
import { NotMember, InternalError } from "../../errors/payment.errors";
import { NotAdmin } from "../../errors/groups.errors";
import { ConfigNotFound } from "../../errors/recurring.errors";
import { laterOf } from "../utils";

export type ToggleRecurringConfigInput = {
  configId: string;
  groupId: string;
  active: boolean;
};

export const toggleRecurringConfig = (
  data: ToggleRecurringConfigInput,
  actorId: string,
  now: Date = new Date(),
): Effect.Effect<
  { active: boolean },
  NotMember | NotAdmin | ConfigNotFound | InternalError,
  MemberRepo | RecurringConfigRepo | BillingPeriodRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const configRepo = yield* RecurringConfigRepo;
    const billingPeriodRepo = yield* BillingPeriodRepo;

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

    const config = yield* Effect.tryPromise({
      try: () => configRepo.findById(data.configId),
      catch: () => new InternalError({ operation: "toggleRecurringConfig:findById" }),
    });

    if (!config || config.groupId !== data.groupId) {
      return yield* Effect.fail(new ConfigNotFound({ configId: data.configId }));
    }

    // Already so: writing could put back a due date the daily job just moved.
    if (data.active && config.isActive) return { active: true };

    // Pausing forgets the next due date, and resuming counts from today: the
    // paused time is never charged.
    let nextDueDate: Date | null = null;
    if (data.active) {
      const latest = yield* Effect.tryPromise({
        try: () => billingPeriodRepo.findLatestByConfigId(data.configId),
        catch: () => new InternalError({ operation: "toggleRecurringConfig:findLatestPeriod" }),
      });
      const today = utcDay(now);
      nextDueDate = dueDateOnOrAfter(config, laterOf(today, latest?.periodEnd ?? today));
    }

    yield* Effect.tryPromise({
      try: () => configRepo.setActive(data.configId, data.active, nextDueDate),
      catch: () => new InternalError({ operation: "toggleRecurringConfig:setActive" }),
    });

    return { active: data.active };
  });
