import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, GroupInviteRepository } from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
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
  .handler(
    withErrorHandling("updateInviteSettings", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const inviteRepo = new GroupInviteRepository(db);

      const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
      if (!membership || membership.role !== "admin") {
        throw Errors.forbidden("Only admins can manage invite settings");
      }

      const invite = await inviteRepo.findActiveByGroupId(ctx.data.groupId);
      if (!invite) {
        throw Errors.notFound("Active invite");
      }

      const expiresAt = ctx.data.expiresInDays
        ? new Date(Date.now() + ctx.data.expiresInDays * 24 * 60 * 60 * 1000)
        : null;

      await inviteRepo.updateSettings(invite.id, {
        maxUses: ctx.data.maxUses,
        expiresAt,
      });

      return { success: true };
    }),
  );

export const regenerateInviteCode = createServerFn({ method: "POST" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("regenerateInviteCode", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const inviteRepo = new GroupInviteRepository(db);

      const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
      if (!membership || membership.role !== "admin") {
        throw Errors.forbidden("Only admins can regenerate invite codes");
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

      return { code: newInvite.code };
    }),
  );
