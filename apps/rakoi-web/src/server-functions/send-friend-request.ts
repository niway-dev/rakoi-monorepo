import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository, NotificationRepository } from "@rakoi/infra-db/repositories";
import { FRIENDSHIP_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({ addresseeId: z.string().min(1, "User ID is required") });

export const sendFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("sendFriendRequest", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const friendshipRepo = new FriendshipRepository(db);
      const notificationRepo = new NotificationRepository(db);
      const userId = session.user.id;
      const { addresseeId } = ctx.data;

      if (userId === addresseeId) {
        throw Errors.validation("Cannot send friend request to yourself");
      }

      const existing = await friendshipRepo.findBetweenUsers(userId, addresseeId);
      if (existing) {
        if (existing.status === FRIENDSHIP_STATUSES.BLOCKED) {
          throw Errors.forbidden("Cannot send friend request");
        }
        throw Errors.conflict("Friend request already exists");
      }

      const friendship = await friendshipRepo.create(userId, addresseeId);

      await notificationRepo.create({
        userId: addresseeId,
        type: NOTIFICATION_TYPES.FRIEND_REQUEST,
        title: `${session.user.name} wants to be your friend`,
        data: JSON.stringify({
          friendship_id: friendship.id,
          requester_name: session.user.name,
        }),
      });

      return friendship;
    }),
  );
