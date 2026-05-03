import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { getGroupDetail } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

// Re-export types from application so existing consumers don't break
export type { GroupDetail, GroupMember } from "@rakoi/application/groups";

const inputSchema = z.object({ groupId: z.string().min(1, "Group ID is required") });

export const getGroup = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("getGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId } = ctx.data;
      return runUseCase(
        getGroupDetail(groupId, session.user.id).pipe(Effect.provide(createAppLayer(db))),
      );
    }),
  );
