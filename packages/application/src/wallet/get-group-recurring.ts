import { Effect } from "effect";
import type { GroupRecurringItem } from "@rakoi/domain/types";
import { RecurringConfigRepo, GroupRepo, MemberRepo } from "../services";
import { InternalError } from "../errors";
import { calculateSplits, filterParticipatingMembers } from "../recurring/utils";

export const getGroupRecurring = (
  userId: string,
): Effect.Effect<
  GroupRecurringItem[],
  InternalError,
  MemberRepo | GroupRepo | RecurringConfigRepo
> =>
  Effect.gen(function* () {
    const memberRepo = yield* MemberRepo;
    const groupRepo = yield* GroupRepo;
    const configRepo = yield* RecurringConfigRepo;

    const memberships = yield* Effect.tryPromise({
      try: () => memberRepo.getGroupIdsForUser(userId),
      catch: () => new InternalError({ operation: "getGroupRecurring:memberships" }),
    });

    if (memberships.length === 0) return [];

    const groupIds = memberships.map((m) => m.groupId);
    const groups = yield* Effect.tryPromise({
      try: () => groupRepo.findByIds(groupIds),
      catch: () => new InternalError({ operation: "getGroupRecurring:groups" }),
    });
    const groupsById = new Map(groups.map((g) => [g.id, g]));

    const items: GroupRecurringItem[] = [];

    for (const membership of memberships) {
      const group = groupsById.get(membership.groupId);
      if (!group) continue;

      const [configs, activeMembers] = yield* Effect.all([
        Effect.tryPromise({
          try: () => configRepo.findActiveByGroupId(membership.groupId),
          catch: () => new InternalError({ operation: "getGroupRecurring:configs" }),
        }),
        Effect.tryPromise({
          try: () => memberRepo.getActiveMembers(membership.groupId),
          catch: () => new InternalError({ operation: "getGroupRecurring:activeMembers" }),
        }),
      ]);

      for (const config of configs) {
        if (!config.isActive) continue;
        const participating = filterParticipatingMembers(config, activeMembers);
        if (!participating.includes(membership.memberId)) continue;
        const splits = calculateSplits(
          config.amount,
          config.splitMode,
          config.customSplits,
          participating,
        );
        const userShare =
          splits.find((split) => split.memberId === membership.memberId)?.amount ?? 0;
        items.push({
          configId: config.id,
          groupId: group.id,
          groupName: group.name,
          name: config.name,
          amount: config.amount,
          currency: group.currencyCode,
          frequency: config.frequency,
          userShare,
        });
      }
    }

    return items;
  });
