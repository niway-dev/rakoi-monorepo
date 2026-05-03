import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository, NotificationRepository } from "@rakoi/infra-db/repositories";
import { FRIENDSHIP_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({ friendshipId: z.string().min(1, "Friendship ID is required") });

export const acceptFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("acceptFriendRequest", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const friendshipRepo = new FriendshipRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const userId = session.user.id;

      const friendship = await friendshipRepo.findById(ctx.data.friendshipId);
      if (!friendship) {
        throw Errors.notFound("Friend request");
      }

      if (friendship.addresseeId !== userId) {
        throw Errors.forbidden("Only the recipient can accept");
      }

      if (friendship.status !== FRIENDSHIP_STATUSES.PENDING) {
        throw Errors.conflict("Request is no longer pending");
      }

      await friendshipRepo.updateStatus(friendship.id, FRIENDSHIP_STATUSES.ACCEPTED);

      await notificationRepo.create({
        userId: friendship.requesterId,
        type: NOTIFICATION_TYPES.FRIEND_ACCEPTED,
        title: `${session.user.name} accepted your friend request`,
      });

      return { success: true };
    }),
  );
