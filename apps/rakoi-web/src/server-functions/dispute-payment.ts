import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { disputePaymentInputSchema } from "@rakoi/domain/schemas";
import { disputePayment as disputePaymentUseCase } from "@rakoi/application/payments";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

export const disputePayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => disputePaymentInputSchema.parse(input))
  .handler(
    withErrorHandling("disputePayment", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      return runUseCase(
        disputePaymentUseCase(ctx.data.paymentId, ctx.data.reason, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
