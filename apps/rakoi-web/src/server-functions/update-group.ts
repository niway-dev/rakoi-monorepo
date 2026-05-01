import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";
import { GROUP_ROLES } from "@rakoi/domain/constants";

export const updateGroup = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string; name: string; category: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.name?.trim()) throw new Error("Group name is required");
    if (input.name.length > 100) throw new Error("Group name must be 100 characters or less");
    return input;
  })
  .handler(
    withErrorHandling("updateGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);
      const { groupId, name, category } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("You are not a member of this group");
      if (membership.role !== GROUP_ROLES.ADMIN)
        throw Errors.forbidden("Only admins can edit group settings");

      await groupRepo.update(groupId, { name: name.trim(), category });
      return { success: true };
    }),
  );
