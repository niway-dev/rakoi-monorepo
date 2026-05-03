import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { z } from "zod";
import { createRecurringConfig as createRecurringConfigUseCase } from "@rakoi/application/recurring";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

const createRecurringConfigSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  name: z.string().min(1, "Name is required"),
  amount: z.number().int().positive("Amount must be positive"),
  frequency: z.string().min(1, "Frequency is required"),
  billingDay: z.number().int().min(1).max(28, "Billing day must be between 1 and 28"),
  splitMode: z.string().min(1, "Split mode is required"),
  customSplits: z.string().optional(),
  payerId: z.string().min(1, "Payer is required"),
  memberIds: z.array(z.string()).optional(),
  startDate: z.string().min(1, "Start date is required"),
});

export const createRecurringConfig = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => createRecurringConfigSchema.parse(input))
  .handler(
    withErrorHandling("createRecurringConfig", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        createRecurringConfigUseCase(ctx.data, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
