import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@raiko/infra-db/client";
import { GroupRepository, GroupMemberRepository } from "@raiko/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const joinGroup = createServerFn({ method: "POST" })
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

    const existing = await memberRepo.findByGroupAndUser(group.id, userId);

    if (existing && !existing.leftAt) {
      return { data: { groupId: group.id, groupName: group.name }, error: null };
    }

    if (existing && existing.leftAt) {
      await memberRepo.rejoin(existing.id);
    } else {
      await memberRepo.addMember(group.id, userId, "member");
    }

    return { data: { groupId: group.id, groupName: group.name }, error: null };
  });
