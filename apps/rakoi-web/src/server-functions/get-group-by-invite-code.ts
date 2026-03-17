import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  GroupInviteRepository,
} from "@rakoi/infra-db/repositories";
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
    const inviteRepo = new GroupInviteRepository(db);
    const groupRepo = new GroupRepository(db);
    const memberRepo = new GroupMemberRepository(db);

    const invite = await inviteRepo.findActiveByCode(ctx.data.inviteCode);
    if (!invite) {
      return { data: null, error: { message: "Invalid invite code" } };
    }

    const group = await groupRepo.findById(invite.groupId);
    if (!group) {
      return { data: null, error: { message: "Group not found" } };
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
