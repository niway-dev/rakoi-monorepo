import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@raiko/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@raiko/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export type GroupPreview = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  currencyCode: string;
  isAlreadyMember: boolean;
};

export const getGroupByInviteCode = createServerFn({ method: "GET" })
  .inputValidator((input: { inviteCode: string }) => {
    if (!input.inviteCode || input.inviteCode.trim().length === 0) {
      throw new Error("Invite code is required");
    }
    return { inviteCode: input.inviteCode.trim().toUpperCase() };
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) {
      return { data: null, error: { message: "Unauthorized" } };
    }

    const db = createDatabaseClient(env.DATABASE_URL);
    const userId = session.user.id;
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const group = await groupRepo.findByInviteCode(ctx.data.inviteCode);
    if (!group) {
      return { data: null, error: { message: "Invalid invite code" } };
    }

    const memberCount = await memberRepo.getActiveMemberCount(group.id);
    const membership = await memberRepo.verifyActiveMembership(group.id, userId);

    const preview: GroupPreview = {
      id: group.id,
      name: group.name,
      description: group.description,
      memberCount,
      currencyCode: group.currencyCode,
      isAlreadyMember: !!membership,
    };

    return { data: preview, error: null };
  });
