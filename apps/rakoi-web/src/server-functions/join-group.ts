import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({
  inviteCode: z
    .string()
    .min(1, "Invite code is required")
    .transform((v) => v.trim().toUpperCase()),
  claimMemberId: z.string().optional(),
});

export const joinGroup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("joinGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const inviteRepo = new GroupInviteRepository(db);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);

      const invite = await inviteRepo.findActiveByCode(ctx.data.inviteCode);
      if (!invite) throw Errors.notFound("Invite code");

      const group = await groupRepo.findById(invite.groupId);
      if (!group) throw Errors.notFound("Group");

      const existing = await memberRepo.findByGroupAndUser(group.id, userId);

      if (ctx.data.claimMemberId) {
        if (existing && !existing.leftAt) {
          throw Errors.validation("You are already a member of this group");
        }
        try {
          await memberRepo.claimOfflineMember({
            groupId: group.id,
            memberId: ctx.data.claimMemberId,
            userId,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Could not claim member";
          throw Errors.conflict(message);
        }
        await inviteRepo.incrementUseCount(invite.id);
        return { groupId: group.id, groupName: group.name };
      }

      if (existing && !existing.leftAt) {
        return { groupId: group.id, groupName: group.name };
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

      return { groupId: group.id, groupName: group.name };
    }),
  );
