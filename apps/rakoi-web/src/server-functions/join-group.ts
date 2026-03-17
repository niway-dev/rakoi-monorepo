import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const joinGroup = createServerFn({ method: "POST" })
  .inputValidator((input: { inviteCode: string }) => {
    if (!input.inviteCode || input.inviteCode.trim().length === 0) {
      throw new Error("Invite code is required");
    }
    return { inviteCode: input.inviteCode.trim().toUpperCase() };
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const inviteRepo = new GroupInviteRepository(db);
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const invite = await inviteRepo.findActiveByCode(ctx.data.inviteCode);
    if (!invite) {
      return { data: null, error: { message: "Invalid invite code" } };
    }

    const group = await groupRepo.findById(invite.groupId);
    if (!group) {
      return { data: null, error: { message: "Group not found" } };
    }

    const existing = await memberRepo.findByGroupAndUser(group.id, userId);

    if (existing && !existing.leftAt) {
      return { data: { groupId: group.id, groupName: group.name }, error: null };
    }

    if (existing && existing.leftAt) {
      await memberRepo.rejoin(existing.id);
    } else {
      await memberRepo.addMember(group.id, userId, session.user.name, "member");
    }

    await inviteRepo.incrementUseCount(invite.id);

    // Notify group admins about new member
    const notificationRepo = new NotificationRepository(db);
    const admins = await memberRepo.getActiveMembersWithUserInfo(group.id);
    const adminNotifications = admins
      .filter((m) => m.role === "admin" && m.userId && m.userId !== userId)
      .map((m) => ({
        userId: m.userId!,
        type: NOTIFICATION_TYPES.MEMBER_JOINED,
        title: `${session.user.name} joined ${group.name}`,
        data: JSON.stringify({ group_id: group.id, group_name: group.name }),
      }));

    if (adminNotifications.length > 0) {
      await notificationRepo.createMany(adminNotifications);
    }

    return { data: { groupId: group.id, groupName: group.name }, error: null };
  });
