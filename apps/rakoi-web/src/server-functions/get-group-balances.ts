import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";
import { getGroupBalancesInputSchema } from "@rakoi/domain/schemas";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { getGroupBalances as getGroupBalancesUseCase } from "@rakoi/application/groups";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { runUseCase } from "@/lib/server/run-use-case";
import { createAppLayer } from "@/lib/server/layer";
import { env } from "@/env/server";

export type {
  ExpenseRow,
  MemberBreakdown,
  SimplifiedDebt,
  SettlementRow,
  PaymentRow,
} from "@rakoi/application/groups";

export const getGroupBalances = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => getGroupBalancesInputSchema.parse(input))
  .handler(
    withErrorHandling("getGroupBalances", async (ctx) => {
      const session = await requireAuth();
      const db = createDatabaseClient(env.DATABASE_URL);
      const { groupId } = ctx.data;
      return runUseCase(
        getGroupBalancesUseCase(groupId, session.user.id).pipe(Effect.provide(createAppLayer(db))),
      );
    }),
  );
