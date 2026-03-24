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

type AddRegisteredMemberInput = {
  groupId: string;
  userId: string;
  displayName: string;
};

export const addRegisteredMember = createServerFn({ method: "POST" })
  .inputValidator((input: AddRegisteredMemberInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.userId) throw new Error("User ID is required");
    if (!input.displayName) throw new Error("Display name is required");
    return input;
  })
  .handler(
    withErrorHandling("addRegisteredMember", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const groupRepo = new GroupRepository(db);
      const notificationRepo = new NotificationRepository(db);

      const { groupId, userId, displayName } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) {
        throw Errors.forbidden("Not a member of this group");
      }

      if (membership.role !== "admin") {
        throw Errors.forbidden("Only admins can add members");
      }

      // Check if user is already a member
      const existing = await memberRepo.findByGroupAndUser(groupId, userId);
      if (existing && !existing.leftAt) {
        throw Errors.conflict("User is already a member");
      }

      if (existing && existing.leftAt) {
        await memberRepo.rejoin(existing.id);
      } else {
        await memberRepo.addMember(groupId, userId, displayName, "member");
      }

      // Notify the added user
      const group = await groupRepo.findById(groupId);
      await notificationRepo.create({
        userId,
        type: NOTIFICATION_TYPES.GROUP_ADDED,
        title: `You were added to "${group?.name ?? "a group"}"`,
        body: `${session.user.name} added you to the group`,
        data: JSON.stringify({
          group_id: groupId,
          group_name: group?.name,
          added_by: session.user.name,
        }),
      });

      return { success: true };
    }),
  );
