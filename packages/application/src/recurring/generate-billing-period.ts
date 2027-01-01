import { Effect } from "effect";
import { dueDateOnOrAfter, utcDay } from "@rakoi/domain/recurring";
import type { BillingPeriod, Expense } from "@rakoi/domain/types";
import {
  BillingPeriodRepo,
  GroupRepo,
  MemberRepo,
  RecurringConfigRepo,
  RecurringCycleRepo,
} from "../services";
import { NotMember, InternalError } from "../errors/payment.errors";
import {
  ConfigNotFound,
  ConfigInactive,
  CycleAlreadyCreated,
  CycleNotPossible,
} from "../errors/recurring.errors";
import { buildCycle } from "./build-cycle";
import { laterOf } from "./utils";

const attempt = <T>(operation: string, promise: () => Promise<T>) =>
  Effect.tryPromise({ try: promise, catch: () => new InternalError({ operation }) });

/** "Generate now": creates the next cycle early. The daily job then skips it. */
export const generateBillingPeriod = (
  configId: string,
  groupId: string,
  actorId: string,
  now: Date = new Date(),
): Effect.Effect<
  { billingPeriod: BillingPeriod; expense: Expense },
  | NotMember
  | ConfigNotFound
  | ConfigInactive
  | CycleAlreadyCreated
  | CycleNotPossible
  | InternalError,
  MemberRepo | GroupRepo | BillingPeriodRepo | RecurringConfigRepo | RecurringCycleRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const billingPeriodRepo = yield* BillingPeriodRepo;
    const configRepo = yield* RecurringConfigRepo;
    const cycleRepo = yield* RecurringCycleRepo;

    const membership = yield* attempt("verifyMembership", () =>
      memberRepo.verifyActiveMembership(groupId, actorId),
    );
    if (!membership) return yield* Effect.fail(new NotMember());

    const config = yield* attempt("findConfig", () => configRepo.findById(configId));
    if (!config || config.groupId !== groupId) {
      return yield* Effect.fail(new ConfigNotFound({ configId }));
    }
    if (!config.isActive) return yield* Effect.fail(new ConfigInactive());

    const group = yield* attempt("findGroup", () => groupRepo.findById(groupId));
    if (!group) return yield* Effect.fail(new InternalError({ operation: "findGroup" }));

    // One cycle ahead at most, so pressing twice cannot charge two months. The
    // "today" case covers a due date the daily job has not reached yet.
    const today = utcDay(now);
    const latest = yield* attempt("findLatestPeriod", () =>
      billingPeriodRepo.findLatestByConfigId(configId),
    );
    if (latest && (latest.periodStart > today || utcDay(latest.createdAt) >= today)) {
      return yield* Effect.fail(
        new CycleAlreadyCreated({
          reason: latest.periodStart > today ? "ahead" : "today",
          periodStart: latest.periodStart,
        }),
      );
    }

    const date =
      config.nextDueDate ?? dueDateOnOrAfter(config, laterOf(today, latest?.periodEnd ?? today));
    if (!date) return yield* Effect.fail(new CycleNotPossible({ reason: "invalid_schedule" }));

    const activeMembers = yield* attempt("getActiveMembers", () =>
      memberRepo.getActiveMembers(groupId),
    );

    const built = buildCycle({ config, group, activeMembers, date, now, actorId });
    if ("problem" in built) {
      return yield* Effect.fail(new CycleNotPossible({ reason: built.problem }));
    }

    const result = yield* attempt("createCycle", () => cycleRepo.createCycle(built.cycle));
    if (result.status !== "created") {
      return yield* Effect.fail(new CycleAlreadyCreated({ reason: "today", periodStart: date }));
    }

    return { billingPeriod: result.billingPeriod, expense: result.expense };
  });
