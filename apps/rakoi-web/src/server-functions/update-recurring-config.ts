import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { updateRecurringConfig as updateRecurringConfigUseCase } from "@rakoi/application/recurring";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const updateRecurringConfigSchema = z.object({
  configId: z.string().min(1, "Config ID is required"),
  groupId: z.string().min(1, "Group ID is required"),
  updates: z.record(z.string(), z.unknown()),
});

export const updateRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => updateRecurringConfigSchema.parse(input))
  .handler(
    withErrorHandling("updateRecurringConfig", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        updateRecurringConfigUseCase(ctx.data, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
