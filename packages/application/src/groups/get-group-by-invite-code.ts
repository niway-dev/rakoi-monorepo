import { Effect } from "effect";
import { GroupRepo, MemberRepo, GroupInviteRepo } from "../services";
import { InviteNotFound, GroupNotFound } from "../errors/groups.errors";
import { InternalError } from "../errors/payment.errors";

export type GroupInvitePreview = {
  group: {
    id: string;
    name: string;
    description: string | null;
    memberCount: number;
    currencyCode: string;
  };
  userMembershipStatus: "active" | "left" | "none";
  offlineMembers: Array<{ id: string; displayName: string }>;
};

export const getGroupByInviteCode = (
  inviteCode: string,
  userId: string,
): Effect.Effect<
  GroupInvitePreview,
  InviteNotFound | GroupNotFound | InternalError,
  GroupRepo | MemberRepo | GroupInviteRepo
> =>
  Effect.gen(function* () {
    const inviteRepo = yield* GroupInviteRepo;
    const groupRepo = yield* GroupRepo;
    const memberRepo = yield* MemberRepo;

    const invite = yield* Effect.tryPromise({
      try: () => inviteRepo.findActiveByCode(inviteCode),
      catch: () => new InternalError({ operation: "getGroupByInviteCode/findActiveByCode" }),
    });
    if (!invite) return yield* Effect.fail(new InviteNotFound());

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(invite.groupId),
      catch: () => new InternalError({ operation: "getGroupByInviteCode/findById" }),
    });
    if (!group) return yield* Effect.fail(new GroupNotFound());

    const memberCount = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMemberCount(group.id),
      catch: () => new InternalError({ operation: "getGroupByInviteCode/getActiveMemberCount" }),
    });

    const existing = yield* Effect.tryPromise({
      try: () => memberRepo.findByGroupAndUser(group.id, userId),
      catch: () => new InternalError({ operation: "getGroupByInviteCode/findByGroupAndUser" }),
    });

    let userMembershipStatus: "active" | "left" | "none" = "none";
    if (existing && !existing.leftAt) userMembershipStatus = "active";
    else if (existing && existing.leftAt) userMembershipStatus = "left";

    const offlineMembers =
      userMembershipStatus === "none"
        ? yield* Effect.tryPromise({
            try: () => memberRepo.listUnclaimedOfflineMembers(group.id),
            catch: () =>
              new InternalError({
                operation: "getGroupByInviteCode/listUnclaimedOfflineMembers",
              }),
          })
        : [];

    return {
      group: {
        id: group.id,
        name: group.name,
        description: group.description,
        memberCount,
        currencyCode: group.currencyCode,
      },
      userMembershipStatus,
      offlineMembers: offlineMembers.map((m) => ({ id: m.id, displayName: m.displayName })),
    };
  });
