import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const regenerateInviteToken = createServerFn({ method: "POST" })
  .inputValidator((input: { memberId: string; groupId: string }) => {
    if (!input.memberId) throw new Error("Member ID is required");
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);

    // Verify caller is admin of the group
    const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
    if (!membership || membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can regenerate invite tokens" } };
    }

    const newToken = await memberRepo.regenerateInviteToken(ctx.data.memberId);
    return { data: { inviteToken: newToken }, error: null };
  });
