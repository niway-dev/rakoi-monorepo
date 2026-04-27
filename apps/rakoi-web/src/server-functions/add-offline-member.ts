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
    const trimmed = input.displayName?.trim() ?? "";
    if (trimmed.length === 0) throw new Error("Name is required");
    if (trimmed.length > 80) throw new Error("Name must be 80 characters or less");
    return { groupId: input.groupId, displayName: trimmed };
  })
  .handler(
    withErrorHandling("addOfflineMember", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);

      const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member of this group");

      const member = await memberRepo.addOfflineMember(
        ctx.data.groupId,
        ctx.data.displayName,
        session.user.id,
      );
      return member;
    }),
  );
