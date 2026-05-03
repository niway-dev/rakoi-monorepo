import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Effect } from "effect";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { deleteGroup as deleteGroupUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const deleteGroupInputSchema = z.object({
  groupId: z.string().min(1),
});

export const deleteGroup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => deleteGroupInputSchema.parse(input))
  .handler(
    withErrorHandling("deleteGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId } = ctx.data;
      return runUseCase(
        deleteGroupUseCase(groupId, session.user.id).pipe(Effect.provide(createAppLayer(db))),
      );
    }),
  );
