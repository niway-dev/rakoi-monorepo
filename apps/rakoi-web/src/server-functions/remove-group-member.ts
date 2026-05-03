import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { removeGroupMember as removeGroupMemberUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const removeGroupMemberInputSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  memberId: z.string().min(1, "Member ID is required"),
});

export const removeGroupMember = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => removeGroupMemberInputSchema.parse(input))
  .handler(
    withErrorHandling("removeGroupMember", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        removeGroupMemberUseCase(ctx.data.groupId, ctx.data.memberId, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
