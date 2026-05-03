import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, GroupInviteRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  maxUses: z.number().int().min(1, "Max uses must be at least 1").nullable(),
  expiresInDays: z.number().int().min(1, "Expiration must be at least 1 day").nullable(),
});

export const updateInviteSettings = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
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
