import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupMemberRepository,
  GroupRepository,
  NotificationRepository,
} from "@rakoi/infra-db/repositories";
import { NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type ClaimMemberInput = {
  inviteToken: string;
};

export type ClaimPreview = {
  memberId: string;
  displayName: string;
  groupId: string;
  groupName: string;
};

export const getClaimPreview = createServerFn({ method: "GET" })
  .inputValidator((input: ClaimMemberInput) => {
    if (!input.inviteToken || input.inviteToken.trim().length === 0)
      throw new Error("Invite token is required");
    return { inviteToken: input.inviteToken.trim() };
  })
  .handler(
    withErrorHandling("getClaimPreview", async (ctx) => {
      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const groupRepo = new GroupRepository(db);

      const member = await memberRepo.findByInviteToken(ctx.data.inviteToken);
      if (!member || !member.isOffline || member.leftAt) {
        throw Errors.notFound("Invite link");
      }

      const group = await groupRepo.findById(member.groupId);
      if (!group) {
        throw Errors.notFound("Group");
      }

      const preview: ClaimPreview = {
        memberId: member.id,
        displayName: member.displayName,
        groupId: group.id,
        groupName: group.name,
      };

      return preview;
    }),
  );

export const claimMember = createServerFn({ method: "POST" })
  .inputValidator((input: ClaimMemberInput) => {
    if (!input.inviteToken || input.inviteToken.trim().length === 0)
      throw new Error("Invite token is required");
    return { inviteToken: input.inviteToken.trim() };
  })
  .handler(
    withErrorHandling("claimMember", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const memberRepo = new GroupMemberRepository(db);
      const groupRepo = new GroupRepository(db);

      const member = await memberRepo.findByInviteToken(ctx.data.inviteToken);
      if (!member || !member.isOffline || member.leftAt) {
        throw Errors.notFound("Invite link");
      }

      // Check if user is already a member of this group
      const existing = await memberRepo.findByGroupAndUser(member.groupId, userId);
      if (existing && !existing.leftAt) {
        throw Errors.conflict("You are already a member of this group");
      }

      await memberRepo.claimMember(member.id, userId);

      const group = await groupRepo.findById(member.groupId);

      // Notify group admins about claimed member
      const notificationRepo = new NotificationRepository(db);
      const admins = await memberRepo.getActiveMembersWithUserInfo(member.groupId);
      const adminNotifications = admins
        .filter((m) => m.role === "admin" && m.userId && m.userId !== userId)
        .map((m) => ({
          userId: m.userId!,
          type: NOTIFICATION_TYPES.MEMBER_CLAIMED,
          title: `${session.user.name} linked their account`,
          body: `${member.displayName} in ${group?.name ?? "a group"} is now ${session.user.name}`,
          data: JSON.stringify({ group_id: member.groupId, member_id: member.id }),
        }));

      if (adminNotifications.length > 0) {
        await notificationRepo.createMany(adminNotifications);
      }

      return {
        groupId: member.groupId,
        groupName: group?.name ?? "Unknown",
      };
    }),
  );
