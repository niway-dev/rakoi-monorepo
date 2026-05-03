import { Effect } from "effect";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { GroupRepo, MemberRepo, GroupInviteRepo, NotificationRepo } from "../services";
import { InviteNotFound, GroupNotFound, AlreadyMember } from "../errors/groups.errors";
import { InternalError } from "../errors/payment.errors";

export const joinGroup = (
  inviteCode: string,
  claimMemberId: string | undefined,
  userId: string,
  userName: string,
): Effect.Effect<
  { groupId: string; groupName: string },
  InviteNotFound | GroupNotFound | AlreadyMember | InternalError,
  GroupRepo | MemberRepo | GroupInviteRepo | NotificationRepo
> =>
  Effect.gen(function* () {
    const inviteRepo = yield* GroupInviteRepo;
    const groupRepo = yield* GroupRepo;
    const memberRepo = yield* MemberRepo;
    const notificationRepo = yield* NotificationRepo;

    const invite = yield* Effect.tryPromise({
      try: () => inviteRepo.findActiveByCode(inviteCode),
      catch: () => new InternalError({ operation: "joinGroup/findActiveByCode" }),
    });
    if (!invite) return yield* Effect.fail(new InviteNotFound());

    const group = yield* Effect.tryPromise({
      try: () => groupRepo.findById(invite.groupId),
      catch: () => new InternalError({ operation: "joinGroup/findById" }),
    });
    if (!group) return yield* Effect.fail(new GroupNotFound());

    const existing = yield* Effect.tryPromise({
      try: () => memberRepo.findByGroupAndUser(group.id, userId),
      catch: () => new InternalError({ operation: "joinGroup/findByGroupAndUser" }),
    });

    if (claimMemberId !== undefined) {
      if (existing && !existing.leftAt) {
        return yield* Effect.fail(new AlreadyMember());
      }
      yield* Effect.tryPromise({
        try: () =>
          memberRepo.claimOfflineMember({ groupId: group.id, memberId: claimMemberId, userId }),
        catch: () => new InternalError({ operation: "joinGroup/claimOfflineMember" }),
      });
      yield* Effect.tryPromise({
        try: () => inviteRepo.incrementUseCount(invite.id),
        catch: () => new InternalError({ operation: "joinGroup/incrementUseCount" }),
      });
      return { groupId: group.id, groupName: group.name };
    }

    if (existing && !existing.leftAt) {
      return { groupId: group.id, groupName: group.name };
    }

    if (existing && existing.leftAt) {
      yield* Effect.tryPromise({
        try: () => memberRepo.rejoin(existing.id),
        catch: () => new InternalError({ operation: "joinGroup/rejoin" }),
      });
    } else {
      yield* Effect.tryPromise({
        try: () => memberRepo.addMember(group.id, userId, userName, "member"),
        catch: () => new InternalError({ operation: "joinGroup/addMember" }),
      });
    }

    yield* Effect.tryPromise({
      try: () => inviteRepo.incrementUseCount(invite.id),
      catch: () => new InternalError({ operation: "joinGroup/incrementUseCount" }),
    });

    // Notify group admins about new member
    const admins = yield* Effect.tryPromise({
      try: () => memberRepo.getActiveMembersWithUserInfo(group.id),
      catch: () => new InternalError({ operation: "joinGroup/getActiveMembersWithUserInfo" }),
    });

    const adminNotifications = admins
      .filter((m) => m.role === "admin" && m.userId && m.userId !== userId)
      .map((m) => ({
        userId: m.userId!,
        type: NOTIFICATION_TYPES.MEMBER_JOINED,
        title: `${userName} joined ${group.name}`,
        data: JSON.stringify({ group_id: group.id, group_name: group.name }),
      }));

    if (adminNotifications.length > 0) {
      yield* Effect.tryPromise({
        try: () => notificationRepo.createMany(adminNotifications),
        catch: () => new InternalError({ operation: "joinGroup/createMany" }),
      });
    }

    return { groupId: group.id, groupName: group.name };
  });
