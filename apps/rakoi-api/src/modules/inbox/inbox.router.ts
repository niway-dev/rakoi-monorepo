import { implement, ORPCError } from "@orpc/server";
import { Effect, Layer } from "effect";
import { inboxContract } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  FriendshipRepoLive,
  GroupRepoLive,
  LedgerEntryRepoLive,
  MemberRepoLive,
  PaymentRepoLive,
  RecurringBillRepoLive,
} from "@rakoi/infra-db/layers";
import { getPendingCount } from "@rakoi/application/inbox";
import { authMiddleware } from "../../middleware/auth";
import { logError } from "../../utils/log";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const appLayer = Layer.mergeAll(
  MemberRepoLive(db),
  GroupRepoLive(db),
  PaymentRepoLive(db),
  LedgerEntryRepoLive(db),
  RecurringBillRepoLive(db),
  FriendshipRepoLive(db),
);

const impl = implement(inboxContract).$context<{ headers: Headers }>();

export const inboxRouter = impl.router({
  getPendingCount: impl.getPendingCount.use(authMiddleware).handler(async ({ input, context }) => {
    const userId = context.user.id;
    try {
      const count = await Effect.runPromise(
        getPendingCount(userId, input.today).pipe(Effect.provide(appLayer)),
      );
      return { data: { count }, error: null };
    } catch (e) {
      logError("api:getPendingCount", String(e), { userId });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to count pending items" });
    }
  }),
});
