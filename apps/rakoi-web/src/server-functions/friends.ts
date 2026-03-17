import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository, NotificationRepository } from "@rakoi/infra-db/repositories";
import { FRIENDSHIP_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const listFriends = createServerFn({ method: "GET" }).handler(async () => {
  const session = await getAuthSession();
  if (!session) return { data: null, error: { message: "Unauthorized" } };

  const db = createDatabaseClient(env.DATABASE_URL);
  const friendshipRepo = new FriendshipRepository(db);
  const friends = await friendshipRepo.getAcceptedFriends(session.user.id);

  return { data: friends, error: null };
});

export const listPendingRequests = createServerFn({ method: "GET" }).handler(async () => {
  const session = await getAuthSession();
  if (!session) return { data: null, error: { message: "Unauthorized" } };

  const db = createDatabaseClient(env.DATABASE_URL);
  const friendshipRepo = new FriendshipRepository(db);
  const [received, sent] = await Promise.all([
    friendshipRepo.getPendingReceived(session.user.id),
    friendshipRepo.getPendingSent(session.user.id),
  ]);

  return { data: { received, sent }, error: null };
});

export const sendFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { addresseeId: string }) => {
    if (!input.addresseeId) throw new Error("User ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const friendshipRepo = new FriendshipRepository(db);
    const notificationRepo = new NotificationRepository(db);
    const userId = session.user.id;
    const { addresseeId } = ctx.data;

    if (userId === addresseeId) {
      return { data: null, error: { message: "Cannot send friend request to yourself" } };
    }

    const existing = await friendshipRepo.findBetweenUsers(userId, addresseeId);
    if (existing) {
      if (existing.status === FRIENDSHIP_STATUSES.BLOCKED) {
        return { data: null, error: { message: "Cannot send friend request" } };
      }
      return { data: null, error: { message: "Friend request already exists" } };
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

    return { data: friendship, error: null };
  });

export const acceptFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { friendshipId: string }) => {
    if (!input.friendshipId) throw new Error("Friendship ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const friendshipRepo = new FriendshipRepository(db);
    const notificationRepo = new NotificationRepository(db);
    const userId = session.user.id;

    const friendship = await friendshipRepo.findById(ctx.data.friendshipId);
    if (!friendship) {
      return { data: null, error: { message: "Friend request not found" } };
    }

    if (friendship.addresseeId !== userId) {
      return { data: null, error: { message: "Only the recipient can accept" } };
    }

    if (friendship.status !== FRIENDSHIP_STATUSES.PENDING) {
      return { data: null, error: { message: "Request is no longer pending" } };
    }

    await friendshipRepo.updateStatus(friendship.id, FRIENDSHIP_STATUSES.ACCEPTED);

    await notificationRepo.create({
      userId: friendship.requesterId,
      type: NOTIFICATION_TYPES.FRIEND_ACCEPTED,
      title: `${session.user.name} accepted your friend request`,
    });

    return { data: { success: true }, error: null };
  });

export const rejectFriendRequest = createServerFn({ method: "POST" })
  .inputValidator((input: { friendshipId: string }) => {
    if (!input.friendshipId) throw new Error("Friendship ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const friendshipRepo = new FriendshipRepository(db);
    const userId = session.user.id;

    const friendship = await friendshipRepo.findById(ctx.data.friendshipId);
    if (!friendship) {
      return { data: null, error: { message: "Friend request not found" } };
    }

    if (friendship.addresseeId !== userId) {
      return { data: null, error: { message: "Only the recipient can reject" } };
    }

    await friendshipRepo.delete(friendship.id);

    return { data: { success: true }, error: null };
  });

export const searchUsers = createServerFn({ method: "GET" })
  .inputValidator((input: { query: string }) => {
    if (!input.query || input.query.trim().length === 0) throw new Error("Query is required");
    return { query: input.query.trim() };
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const friendshipRepo = new FriendshipRepository(db);
    const results = await friendshipRepo.searchUsers(ctx.data.query, session.user.id);

    return { data: results, error: null };
  });
