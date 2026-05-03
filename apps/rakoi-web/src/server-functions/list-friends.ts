import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const listFriends = createServerFn({ method: "GET" }).handler(
  withErrorHandling("listFriends", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const friendshipRepo = new FriendshipRepository(db);
    const friends = await friendshipRepo.getAcceptedFriends(session.user.id);

    return friends;
  }),
);
