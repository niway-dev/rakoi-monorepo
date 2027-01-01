import { Effect } from "effect";
import { dueDateOnOrAfter, utcDay } from "@rakoi/domain/recurring";
import type { RecurringConfig } from "@rakoi/domain/types";
import { BillingPeriodRepo, MemberRepo, RecurringConfigRepo } from "../../services";
import { NotMember, InternalError } from "../../errors/payment.errors";
import { NotAdmin } from "../../errors/groups.errors";
import { ConfigNotFound } from "../../errors/recurring.errors";
import { laterOf } from "../utils";

export type UpdateRecurringConfigInput = {
  configId: string;
  groupId: string;
  updates: Record<string, unknown>;
};

/** The client sends a day as text and the members as a list; the row holds neither. */
function toRow(updates: Record<string, unknown>): Partial<RecurringConfig> {
  const row = { ...updates };
  if (typeof row.startDate === "string") row.startDate = new Date(row.startDate);
  if (Array.isArray(row.memberIds)) row.memberIds = JSON.stringify(row.memberIds);
  return row as Partial<RecurringConfig>;
}

const changesSchedule = (config: RecurringConfig, row: Partial<RecurringConfig>) =>
  (row.frequency !== undefined && row.frequency !== config.frequency) ||
  (row.billingDay !== undefined && row.billingDay !== config.billingDay) ||
  (row.startDate !== undefined && row.startDate.getTime() !== config.startDate.getTime());

export const updateRecurringConfig = (
  data: UpdateRecurringConfigInput,
  actorId: string,
  now: Date = new Date(),
): Effect.Effect<
  { updated: true },
  NotMember | NotAdmin | ConfigNotFound | InternalError,
  MemberRepo | RecurringConfigRepo | BillingPeriodRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const configRepo = yield* RecurringConfigRepo;
    const billingPeriodRepo = yield* BillingPeriodRepo;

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

    const row = toRow(data.updates);
    // A paused config, or one the daily job has not seen, gets its date later.
    if (config.isActive && config.nextDueDate && changesSchedule(config, row)) {
      const latest = yield* Effect.tryPromise({
        try: () => billingPeriodRepo.findLatestByConfigId(data.configId),
        catch: () => new InternalError({ operation: "updateRecurringConfig:findLatestPeriod" }),
      });
      const today = utcDay(now);
      row.nextDueDate = dueDateOnOrAfter(
        { ...config, ...row },
        laterOf(today, latest?.periodEnd ?? today),
      );
    }

    yield* Effect.tryPromise({
      try: () => configRepo.update(data.configId, row),
      catch: () => new InternalError({ operation: "updateRecurringConfig:update" }),
    });

    return { updated: true as const };
  });
