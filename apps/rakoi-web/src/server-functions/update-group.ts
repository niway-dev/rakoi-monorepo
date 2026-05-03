import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Effect } from "effect";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { updateGroup as updateGroupUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const updateGroupInputSchema = z.object({
  groupId: z.string().min(1),
  name: z.string().min(1).max(100),
  category: z.string(),
});

export const updateGroup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => updateGroupInputSchema.parse(input))
  .handler(
    withErrorHandling("updateGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId, name, category } = ctx.data;
      return runUseCase(
        updateGroupUseCase(groupId, { name, category }, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
