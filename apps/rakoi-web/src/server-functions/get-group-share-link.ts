import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, ShareSummaryRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({ groupId: z.string().min(1, "Group ID is required") });

export const getGroupShareLink = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("getGroupShareLink", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const shareSummaryRepo = new ShareSummaryRepository(db);

      const membership = await memberRepo.verifyActiveMembership(ctx.data.groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member of this group");

      const existing = await shareSummaryRepo.findActiveByGroupId(ctx.data.groupId);
      if (!existing) return null;

      return { slug: existing.slug };
    }),
  );
