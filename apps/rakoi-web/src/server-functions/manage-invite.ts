import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, GroupInviteRepository } from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const updateInviteSettings = createServerFn({ method: "POST" })
  .inputValidator(
    (input: { groupId: string; maxUses: number | null; expiresInDays: number | null }) => {
      if (!input.groupId) throw new Error("Group ID is required");
      if (input.maxUses !== null && input.maxUses < 1)
        throw new Error("Max uses must be at least 1");
      if (input.expiresInDays !== null && input.expiresInDays < 1)
        throw new Error("Expiration must be at least 1 day");
      return input;
    },
  )
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const inviteRepo = new GroupInviteRepository(db);

    const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
    if (!membership || membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can manage invite settings" } };
    }

    const invite = await inviteRepo.findActiveByGroupId(ctx.data.groupId);
    if (!invite) {
      return { data: null, error: { message: "No active invite found" } };
    }

    const expiresAt = ctx.data.expiresInDays
      ? new Date(Date.now() + ctx.data.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    await inviteRepo.updateSettings(invite.id, {
      maxUses: ctx.data.maxUses,
      expiresAt,
    });

    return { data: { success: true }, error: null };
  });

export const regenerateInviteCode = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const memberRepo = new GroupMemberRepository(db);
    const inviteRepo = new GroupInviteRepository(db);

    const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
    if (!membership || membership.role !== "admin") {
      return { data: null, error: { message: "Only admins can regenerate invite codes" } };
    }

    // Deactivate old invite
    const oldInvite = await inviteRepo.findActiveByGroupId(ctx.data.groupId);
    if (oldInvite) {
      await inviteRepo.deactivate(oldInvite.id);
    }

    // Create new invite
    const newInvite = await inviteRepo.create({
      groupId: ctx.data.groupId,
      code: generateInviteCode(),
      createdBy: session.user.id,
    });

    return { data: { code: newInvite.code }, error: null };
  });
