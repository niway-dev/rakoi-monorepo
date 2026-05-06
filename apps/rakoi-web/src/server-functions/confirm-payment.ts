import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { confirmPaymentInputSchema } from "@rakoi/domain/schemas";
import { confirmPayment as confirmPaymentUseCase } from "@rakoi/application/payments";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

export const confirmPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => confirmPaymentInputSchema.parse(input))
  .handler(
    withErrorHandling("confirmPayment", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        confirmPaymentUseCase(ctx.data.paymentId, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
