import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { createGroup as createGroupUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const createGroupInputSchema = z.object({
  name: z
    .string()
    .refine((s) => s.trim().length > 0, "Name is required")
    .refine((s) => s.length <= 100, "Name must be 100 characters or less"),
  description: z.string().optional(),
  currencyCode: z.string().optional(),
});

export const createGroup = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => createGroupInputSchema.parse(input))
  .handler(
    withErrorHandling("createGroup", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        createGroupUseCase(ctx.data, session.user.id, session.user.name).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
