import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

type UpdatePrivacyModeInput = {
  groupId: string;
  privacyMode: string;
};

export const updatePrivacyMode = createServerFn({ method: "POST" })
  .inputValidator((input: UpdatePrivacyModeInput) => {
    if (!input.groupId) throw new Error("Group ID is required");
    if (input.privacyMode !== "open" && input.privacyMode !== "private") {
      throw new Error("Privacy mode must be 'open' or 'private'");
    }
    return input;
  })
  .handler(
    withErrorHandling("updatePrivacyMode", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const groupRepo = new GroupRepository(db);
      const memberRepo = new GroupMemberRepository(db);

      const { groupId, privacyMode } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member of this group");
      if (membership.role !== "admin") {
        throw Errors.forbidden("Only admins can change privacy settings");
      }

      await groupRepo.update(groupId, { privacyMode });

      return { success: true, privacyMode };
    }),
  );
