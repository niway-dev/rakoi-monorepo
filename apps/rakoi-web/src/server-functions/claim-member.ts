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
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";
import {
  computeMergePreviewCounts,
  executeMerge,
  type MergeCounts,
} from "@/lib/server/member-merge";

type ClaimMemberInput = {
  inviteToken: string;
  confirmMerge?: boolean;
};

export type ClaimPreview = {
  memberId: string;
  displayName: string;
  groupId: string;
  groupName: string;
  /**
   * Present when the viewing user already has a claimed membership in the group.
   * Claiming will merge the offline member (loser) into their existing membership (winner).
   */
  merge: {
    existingMemberId: string;
    existingDisplayName: string;
    counts: MergeCounts;
  } | null;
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

      // If the viewer is already a claimed member of this group, surface the merge preview
      // so the UI can ask for explicit confirmation before consolidating history.
      let merge: ClaimPreview["merge"] = null;
      const session = await getAuthSession();
      if (session) {
        const existing = await memberRepo.findByGroupAndUser(member.groupId, session.user.id);
        if (existing && !existing.leftAt && existing.id !== member.id) {
          const counts = await computeMergePreviewCounts(db, member.id, existing.id);
          merge = {
            existingMemberId: existing.id,
            existingDisplayName: existing.displayName,
            counts,
          };
        }
      }

      const preview: ClaimPreview = {
        memberId: member.id,
        displayName: member.displayName,
        groupId: group.id,
        groupName: group.name,
        merge,
      };

      return preview;
    }),
  );

export const claimMember = createServerFn({ method: "POST" })
  .inputValidator((input: ClaimMemberInput) => {
    if (!input.inviteToken || input.inviteToken.trim().length === 0)
      throw new Error("Invite token is required");
    return { inviteToken: input.inviteToken.trim(), confirmMerge: !!input.confirmMerge };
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

      const existing = await memberRepo.findByGroupAndUser(member.groupId, userId);

      if (existing && !existing.leftAt) {
        // User is already a member — merge the offline placeholder into their existing row.
        if (!ctx.data.confirmMerge) {
          throw Errors.conflict(
            "You are already a member of this group. Confirm to merge your history.",
          );
        }
        // loser = offline placeholder, winner = existing claimed membership
        await executeMerge(env.DATABASE_URL, member.groupId, member.id, existing.id);

        const group = await groupRepo.findById(member.groupId);
        return {
          groupId: member.groupId,
          groupName: group?.name ?? "Unknown",
          merged: true,
        };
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
        merged: false,
      };
    }),
  );
