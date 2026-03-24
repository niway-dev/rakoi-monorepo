import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { GroupMemberRepository, RecurringConfigRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const getRecurringConfigs = createServerFn({ method: "GET" })
  .inputValidator((input: { groupId: string }) => {
    if (!input.groupId) throw new Error("Group ID is required");
    return input;
  })
  .handler(
    withErrorHandling("getRecurringConfigs", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const configRepo = new RecurringConfigRepository(db);

      const { groupId } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member");

      const configs = await configRepo.findByGroupId(groupId);

      return configs;
    }),
  );
