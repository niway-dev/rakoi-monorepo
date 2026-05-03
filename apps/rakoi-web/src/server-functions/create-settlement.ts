import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { createSettlementInputSchema } from "@rakoi/domain/schemas";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";
import { createSettlement as createSettlementUseCase } from "@rakoi/application/settlements";

export const createSettlement = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => createSettlementInputSchema.parse(input))
  .handler(
    withErrorHandling("createSettlement", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId, debtorId, creditorId, amount } = ctx.data;

      return runUseCase(
        createSettlementUseCase({ groupId, debtorId, creditorId, amount }, session.user.id).pipe(
          Effect.provide(createAppLayer(db)),
        ),
      );
    }),
  );
