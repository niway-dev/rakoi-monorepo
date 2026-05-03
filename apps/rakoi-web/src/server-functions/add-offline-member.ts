import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { addOfflineMember as addOfflineMemberUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const addOfflineMemberInputSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  displayName: z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length > 0, "Name is required")
    .refine((s) => s.length <= 80, "Name must be 80 characters or less"),
});

export const addOfflineMember = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => addOfflineMemberInputSchema.parse(input))
  .handler(
    withErrorHandling("addOfflineMember", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        addOfflineMemberUseCase(ctx.data.groupId, ctx.data.displayName, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
