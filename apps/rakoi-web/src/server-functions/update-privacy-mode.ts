import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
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
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const { groupId, privacyMode } = ctx.data;

    const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
    if (!membership) return { data: null, error: { message: "Not a member" } };
    if (membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can change privacy settings" } };
    }

    await groupRepo.update(groupId, { privacyMode });

    return { data: { success: true, privacyMode }, error: null };
  });
