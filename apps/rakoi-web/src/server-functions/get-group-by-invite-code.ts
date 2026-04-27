import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
} from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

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

export const getGroupByInviteCode = createServerFn({ method: "GET" })
  .inputValidator((input: { inviteCode: string }) => {
    if (!input.inviteCode || input.inviteCode.trim().length === 0) {
      throw new Error("Invite code is required");
    }
    return { inviteCode: input.inviteCode.trim().toUpperCase() };
  })
  .handler(
    withErrorHandling("getGroupByInviteCode", async (ctx) => {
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

      const memberCount = await memberRepo.getActiveMemberCount(group.id);
      const existing = await memberRepo.findByGroupAndUser(group.id, userId);

      let userMembershipStatus: "active" | "left" | "none" = "none";
      if (existing && !existing.leftAt) userMembershipStatus = "active";
      else if (existing && existing.leftAt) userMembershipStatus = "left";

      const offlineMembers =
        userMembershipStatus === "none"
          ? await memberRepo.listUnclaimedOfflineMembers(group.id)
          : [];

      const preview: GroupInvitePreview = {
        group: {
          id: group.id,
          name: group.name,
          description: group.description,
          memberCount,
          currencyCode: group.currencyCode,
        },
        userMembershipStatus,
        offlineMembers,
      };
      return preview;
    }),
  );
