import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type AddOfflineMemberInput = {
  groupId: string;
  displayName: string;
};

export const addOfflineMember = createServerFn({ method: "POST" })
  .inputValidator((input: AddOfflineMemberInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (!input.displayName || input.displayName.trim().length === 0)
      throw new Error("Name is required");
    if (input.displayName.length > 100) throw new Error("Name must be 100 characters or less");
    return { groupId: input.groupId, displayName: input.displayName.trim() };
  })
  .handler(
    withErrorHandling("addOfflineMember", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const userId = session.user.id;
      const memberRepo = new GroupMemberRepository(db);

      const { groupId, displayName } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, userId);
      if (!membership) {
        throw Errors.forbidden("Not a member of this group");
      }

      if (membership.role !== "admin") {
        throw Errors.forbidden("Only admins can add members");
      }

      const member = await memberRepo.addOfflineMember(groupId, displayName, userId);

      return member;
    }),
  );
