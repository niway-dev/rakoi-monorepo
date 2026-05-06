import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, GroupInviteRepository } from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({ groupId: z.string().min(1, "Group ID is required") });

export const regenerateInviteCode = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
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

      const oldInvite = await inviteRepo.findActiveByGroupId(ctx.data.groupId);
      if (oldInvite) {
        await inviteRepo.deactivate(oldInvite.id);
      }

      const newInvite = await inviteRepo.create({
        groupId: ctx.data.groupId,
        code: generateInviteCode(),
        createdBy: session.user.id,
      });

      return { code: newInvite.code };
    }),
  );
