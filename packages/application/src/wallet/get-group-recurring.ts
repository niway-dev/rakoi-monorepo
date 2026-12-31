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
    const [groups, activeMembersByGroup, configsByGroup] = yield* Effect.all(
      [
        Effect.tryPromise({
          try: () => groupRepo.findByIds(groupIds),
          catch: () => new InternalError({ operation: "getGroupRecurring:groups" }),
        }),
        Effect.tryPromise({
          try: () => memberRepo.getActiveMembersByGroupIds(groupIds),
          catch: () => new InternalError({ operation: "getGroupRecurring:activeMembers" }),
        }),
        Effect.all(
          groupIds.map((groupId) =>
            Effect.tryPromise({
              try: () => configRepo.findActiveByGroupId(groupId),
              catch: () => new InternalError({ operation: "getGroupRecurring:configs" }),
            }),
          ),
          { concurrency: "unbounded" },
        ),
      ],
      { concurrency: "unbounded" },
    );
    const groupsById = new Map(groups.map((g) => [g.id, g]));
    const configsByGroupId = new Map(
      groupIds.map((groupId, index) => [groupId, configsByGroup[index] ?? []]),
    );

    const items: GroupRecurringItem[] = [];

    for (const membership of memberships) {
      const group = groupsById.get(membership.groupId);
      if (!group) continue;

      const configs = configsByGroupId.get(membership.groupId) ?? [];
      const activeMembers = activeMembersByGroup[membership.groupId] ?? [];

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
