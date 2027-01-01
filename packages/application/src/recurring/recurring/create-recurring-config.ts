import { Effect } from "effect";
import { firstChargeDate, utcDay } from "@rakoi/domain/recurring";
import { MemberRepo, GroupRepo, RecurringConfigRepo } from "../../services";
import { NotMember, InternalError } from "../../errors/payment.errors";
import { NotAdmin } from "../../errors/groups.errors";
import { PayerNotMember } from "../../errors/settlements.errors";
import type { RecurringConfig } from "@rakoi/domain/types";

export type CreateRecurringConfigInput = {
  groupId: string;
  name: string;
  amount: number;
  frequency: string;
  billingDay: number;
  splitMode: string;
  customSplits?: string | null;
  payerId: string;
  memberIds?: string[];
  startDate: string;
};

export const createRecurringConfig = (
  data: CreateRecurringConfigInput,
  actorId: string,
  now: Date = new Date(),
): Effect.Effect<
  RecurringConfig,
  NotMember | NotAdmin | PayerNotMember | InternalError,
  MemberRepo | GroupRepo | RecurringConfigRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const configRepo = yield* RecurringConfigRepo;

    const membership = yield* Effect.tryPromise({
      try: () => memberRepo.verifyActiveMembership(data.groupId, actorId),
      catch: () => new InternalError({ operation: "createRecurringConfig:verifyMembership" }),
    });

    if (!membership) {
      return yield* Effect.fail(new NotMember());
    }

    if (membership.role !== "admin") {
      return yield* Effect.fail(new NotAdmin());
    }

    const activeMembers = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembers(data.groupId),
      catch: () => new InternalError({ operation: "createRecurringConfig:getActiveMembers" }),
    });

    const payerExists = activeMembers.some((m) => m.memberId === data.payerId);
    if (!payerExists) {
      return yield* Effect.fail(new PayerNotMember());
    }

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(data.groupId),
      catch: () => new InternalError({ operation: "createRecurringConfig:findGroup" }),
    });

    if (group && group.type !== "recurring") {
      yield* Effect.tryPromise({
        try: () => groupRepo.update(data.groupId, { type: "recurring" }),
        catch: () => new InternalError({ operation: "createRecurringConfig:updateGroupType" }),
      });
    }

    const startDate = new Date(data.startDate);
    const config = yield* Effect.tryPromise({
      try: () =>
        configRepo.create({
          groupId: data.groupId,
          name: data.name,
          amount: data.amount,
          frequency: data.frequency,
          billingDay: data.billingDay,
          splitMode: data.splitMode,
          customSplits: data.customSplits ?? null,
          payerId: data.payerId,
          memberIds: data.memberIds ? JSON.stringify(data.memberIds) : null,
          startDate,
          nextDueDate: firstChargeDate(
            { frequency: data.frequency, billingDay: data.billingDay, startDate },
            utcDay(now),
          ),
        }),
      catch: () => new InternalError({ operation: "createRecurringConfig:create" }),
    });

    return config;
  });
