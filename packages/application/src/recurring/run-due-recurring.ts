import { Effect } from "effect";
import { dueDateAfter, utcDay } from "@rakoi/domain/recurring";
import type {
  IGroupMemberRepository,
  IGroupRepository,
  IRecurringConfigRepository,
  IRecurringCycleRepository,
} from "@rakoi/domain/repositories";
import type { RecurringConfig } from "@rakoi/domain/types";
import { GroupRepo, MemberRepo, RecurringConfigRepo, RecurringCycleRepo } from "../services";
import { InternalError } from "../errors/payment.errors";
import type { CycleProblem } from "../errors/recurring.errors";
import { buildCycle } from "./build-cycle";

export type RecurringRunSummary = {
  created: number;
  paused: { configId: string; reason: CycleProblem }[];
  /** Left as they were, for the next run. */
  failed: { configId: string; error: unknown }[];
};

type Repos = {
  members: IGroupMemberRepository;
  groups: IGroupRepository;
  configs: IRecurringConfigRepository;
  cycles: IRecurringCycleRepository;
};

async function chargeDue(
  config: RecurringConfig,
  groupArchived: boolean,
  now: Date,
  repos: Repos,
  summary: RecurringRunSummary,
) {
  const today = utcDay(now);
  const pause = async (due: Date | null, reason: CycleProblem) => {
    await repos.configs.pause(config.id, due);
    summary.paused.push({ configId: config.id, reason });
  };

  // A config the job has never seen, or an archived group: schedule from
  // tomorrow on and charge nothing, so no past cycle is ever created.
  if (config.nextDueDate === null || groupArchived) {
    const next = dueDateAfter(config, today);
    if (!next) return pause(config.nextDueDate, "invalid_schedule");
    return repos.configs.advance(config.id, config.nextDueDate, next);
  }

  const group = await repos.groups.findById(config.groupId);
  if (!group) return;
  const activeMembers = await repos.members.getActiveMembers(config.groupId);

  // More than one only when the job missed days.
  let due = config.nextDueDate;
  while (due <= today) {
    const built = buildCycle({
      config: { ...config, nextDueDate: due },
      group,
      activeMembers,
      date: due,
      now,
      actorId: null,
    });
    if ("problem" in built) return pause(due, built.problem);

    const { status } = await repos.cycles.createCycle(built.cycle);
    if (status === "stale") return;
    if (status === "created") summary.created += 1;
    else await repos.configs.advance(config.id, due, built.cycle.nextDueDate);
    due = built.cycle.nextDueDate;
  }
}

/** The daily job: writes every cycle that is due. One failing config stops no other. */
export const runDueRecurring = (
  now: Date,
): Effect.Effect<
  RecurringRunSummary,
  InternalError,
  MemberRepo | GroupRepo | RecurringConfigRepo | RecurringCycleRepo
> =>
  Effect.gen(function* () {
    const repos: Repos = {
      members: yield* MemberRepo,
      groups: yield* GroupRepo,
      configs: yield* RecurringConfigRepo,
      cycles: yield* RecurringCycleRepo,
    };

    const dueConfigs = yield* Effect.tryPromise({
      try: () => repos.configs.findDue(utcDay(now)),
      catch: () => new InternalError({ operation: "runDueRecurring:findDue" }),
    });

    const summary: RecurringRunSummary = { created: 0, paused: [], failed: [] };

    yield* Effect.promise(async () => {
      for (const { config, groupArchived } of dueConfigs) {
        try {
          await chargeDue(config, groupArchived, now, repos, summary);
        } catch (error) {
          summary.failed.push({ configId: config.id, error });
        }
      }
    });

    return summary;
  });
