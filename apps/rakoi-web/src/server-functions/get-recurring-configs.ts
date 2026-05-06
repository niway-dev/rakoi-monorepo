import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { getRecurringConfigs as getRecurringConfigsUseCase } from "@rakoi/application/recurring";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const getRecurringConfigsSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
});

export const getRecurringConfigs = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => getRecurringConfigsSchema.parse(input))
  .handler(
    withErrorHandling("getRecurringConfigs", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        getRecurringConfigsUseCase(ctx.data.groupId, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
