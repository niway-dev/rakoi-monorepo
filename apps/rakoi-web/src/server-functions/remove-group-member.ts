import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const removeGroupMember = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string; memberId: string }) => {
    if (!input.groupId) throw new Error("groupId is required");
    if (!input.memberId) throw new Error("memberId is required");
    return input;
  })
  .handler(
    withErrorHandling("removeGroupMember", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const { groupId, memberId } = ctx.data;

      const me = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!me) throw Errors.forbidden("Not a member of this group");

      const target = await memberRepo.findById(memberId);
      if (!target || target.groupId !== groupId) throw Errors.notFound("Member");
      if (target.leftAt) throw Errors.validation("Member has already been removed");
      if (target.userId === session.user.id) throw Errors.validation("Cannot remove yourself");

      const isAdmin = me.role === "admin";
      if (!isAdmin) {
        if (!target.isOffline || target.userId !== null) {
          throw Errors.forbidden("Only admins can remove registered members");
        }
        const hasHistory = await memberRepo.hasExpenseHistory(memberId);
        if (hasHistory) {
          throw Errors.forbidden("Only admins can remove members with expense history");
        }
      }

      await memberRepo.removeMember(memberId);
      return { memberId };
    }),
  );
