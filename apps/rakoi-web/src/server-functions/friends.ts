import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository, NotificationRepository } from "@rakoi/infra-db/repositories";
import { FRIENDSHIP_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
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

export const sendFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { addresseeId: string }) => {
    if (!input.addresseeId) throw new Error("User ID is required");
    return input;
  })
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

export const acceptFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { friendshipId: string }) => {
    if (!input.friendshipId) throw new Error("Friendship ID is required");
    return input;
  })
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

export const rejectFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { friendshipId: string }) => {
    if (!input.friendshipId) throw new Error("Friendship ID is required");
    return input;
  })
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

export const searchUsers = createServerFn({ method: "GET" })
  .inputValidator((input: { query: string }) => {
    if (!input.query || input.query.trim().length === 0) throw new Error("Query is required");
    return { query: input.query.trim() };
  })
  .handler(
    withErrorHandling("searchUsers", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const friendshipRepo = new FriendshipRepository(db);
      const results = await friendshipRepo.searchUsers(ctx.data.query, session.user.id);

      return results;
    }),
  );
