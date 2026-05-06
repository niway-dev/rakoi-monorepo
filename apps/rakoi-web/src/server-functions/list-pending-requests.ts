import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const listPendingRequests = createServerFn({ method: "GET" }).handler(
  withErrorHandling("listPendingRequests", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const friendshipRepo = new FriendshipRepository(db);
    const [received, sent] = await Promise.all([
      friendshipRepo.getPendingReceived(session.user.id),
      friendshipRepo.getPendingSent(session.user.id),
    ]);

    return { received, sent };
  }),
);
