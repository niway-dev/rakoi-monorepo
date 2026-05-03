import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({ friendshipId: z.string().min(1, "Friendship ID is required") });

export const rejectFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("rejectFriendRequest", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const friendshipRepo = new FriendshipRepository(db);
      const userId = session.user.id;

      const friendship = await friendshipRepo.findById(ctx.data.friendshipId);
      if (!friendship) {
        throw Errors.notFound("Friend request");
      }

      if (friendship.addresseeId !== userId) {
        throw Errors.forbidden("Only the recipient can reject");
      }

      await friendshipRepo.delete(friendship.id);

      return { success: true };
    }),
  );
