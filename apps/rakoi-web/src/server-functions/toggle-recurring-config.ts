import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { toggleRecurringConfig as toggleRecurringConfigUseCase } from "@rakoi/application/recurring";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const toggleRecurringConfigSchema = z.object({
  configId: z.string().min(1, "Config ID is required"),
  groupId: z.string().min(1, "Group ID is required"),
  active: z.boolean(),
});

export const toggleRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => toggleRecurringConfigSchema.parse(input))
  .handler(
    withErrorHandling("toggleRecurringConfig", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        toggleRecurringConfigUseCase(ctx.data, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
