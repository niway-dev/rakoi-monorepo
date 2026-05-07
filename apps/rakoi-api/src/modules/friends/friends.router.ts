import { implement, ORPCError } from "@orpc/server";
import { friendsContract } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { FriendshipRepository, NotificationRepository } from "@rakoi/infra-db/repositories";
import { FRIENDSHIP_STATUSES, NOTIFICATION_TYPES } from "@rakoi/domain/constants";
import { authMiddleware } from "../../middleware/auth";
import { logError } from "../../utils/log";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const friendshipRepo = new FriendshipRepository(db);
const notificationRepo = new NotificationRepository(db);

const impl = implement(friendsContract).$context<{ headers: Headers }>();

export const friendsRouter = impl.router({
  listFriends: impl.listFriends.use(authMiddleware).handler(async ({ context }) => {
    try {
      const friends = await friendshipRepo.getAcceptedFriends(context.user.id);
      return { data: friends, error: null };
    } catch (e) {
      logError("api:listFriends", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load friends" });
    }
  }),

  searchUsers: impl.searchUsers.use(authMiddleware).handler(async ({ input, context }) => {
    try {
      const users = await friendshipRepo.searchUsers(input.query, context.user.id);
      return { data: users, error: null };
    } catch (e) {
      logError("api:searchUsers", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to search users" });
    }
  }),

  sendFriendRequest: impl.sendFriendRequest
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const { addresseeId } = input;

      if (userId === addresseeId) {
        throw new ORPCError("BAD_REQUEST", { message: "Cannot send friend request to yourself" });
      }

      const existing = await friendshipRepo.findBetweenUsers(userId, addresseeId);
      if (existing) {
        if (existing.status === FRIENDSHIP_STATUSES.BLOCKED) {
          throw new ORPCError("FORBIDDEN", { message: "Cannot send friend request" });
        }
        throw new ORPCError("CONFLICT", { message: "Friend request already exists" });
      }

      const friendship = await friendshipRepo.create(userId, addresseeId);
      await notificationRepo.create({
        userId: addresseeId,
        type: NOTIFICATION_TYPES.FRIEND_REQUEST,
        title: `${context.user.name} wants to be your friend`,
        data: JSON.stringify({ friendship_id: friendship.id, requester_name: context.user.name }),
      });

      return { data: { id: friendship.id }, error: null };
    }),

  acceptFriendRequest: impl.acceptFriendRequest
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const friendship = await friendshipRepo.findById(input.friendshipId);
      if (!friendship) throw new ORPCError("NOT_FOUND", { message: "Not found" });
      if (friendship.addresseeId !== context.user.id) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      if (friendship.status !== FRIENDSHIP_STATUSES.PENDING) {
        throw new ORPCError("CONFLICT", { message: "Request is no longer pending" });
      }
      await friendshipRepo.updateStatus(friendship.id, FRIENDSHIP_STATUSES.ACCEPTED);
      await notificationRepo.create({
        userId: friendship.requesterId,
        type: NOTIFICATION_TYPES.FRIEND_ACCEPTED,
        title: `${context.user.name} accepted your friend request`,
      });
      return { data: { accepted: true }, error: null };
    }),

  rejectFriendRequest: impl.rejectFriendRequest
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const friendship = await friendshipRepo.findById(input.friendshipId);
      if (!friendship) throw new ORPCError("NOT_FOUND", { message: "Not found" });
      if (friendship.addresseeId !== context.user.id) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
      }
      await friendshipRepo.delete(friendship.id);
      return { data: { rejected: true }, error: null };
    }),

  listPendingRequests: impl.listPendingRequests.use(authMiddleware).handler(async ({ context }) => {
    try {
      const [received, sent] = await Promise.all([
        friendshipRepo.getPendingReceived(context.user.id),
        friendshipRepo.getPendingSent(context.user.id),
      ]);
      return { data: { received, sent }, error: null };
    } catch (e) {
      logError("api:listPendingRequests", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to load pending requests",
      });
    }
  }),
});
