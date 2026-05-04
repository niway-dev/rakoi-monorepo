import { implement, ORPCError } from "@orpc/server";
import { notificationsContract } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { authMiddleware } from "../../middleware/auth";
import { logError } from "../../utils/log";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const notificationRepo = new NotificationRepository(db);

const impl = implement(notificationsContract).$context<{ headers: Headers }>();

export const notificationsRouter = impl.router({
  getNotifications: impl.getNotifications
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      try {
        const notifications = await notificationRepo.findByUser(context.user.id, {
          limit: input.limit ?? 50,
          offset: input.offset ?? 0,
        });
        return { data: notifications, error: null };
      } catch (e) {
        logError("api:getNotifications", String(e), { userId: context.user.id });
        throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load notifications" });
      }
    }),

  getUnreadCount: impl.getUnreadCount.use(authMiddleware).handler(async ({ context }) => {
    try {
      const count = await notificationRepo.getUnreadCount(context.user.id);
      return { data: { count }, error: null };
    } catch (e) {
      logError("api:getUnreadCount", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to get unread count" });
    }
  }),

  getRecentUnread: impl.getRecentUnread.use(authMiddleware).handler(async ({ input, context }) => {
    try {
      const notifications = await notificationRepo.findUnreadByUser(context.user.id, {
        limit: input.limit ?? 10,
      });
      return { data: notifications, error: null };
    } catch (e) {
      logError("api:getRecentUnread", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Failed to load recent notifications",
      });
    }
  }),

  markAsRead: impl.markAsRead.use(authMiddleware).handler(async ({ input, context }) => {
    try {
      await notificationRepo.markAsRead(input.notificationId, context.user.id);
      return { data: { success: true }, error: null };
    } catch (e) {
      logError("api:markAsRead", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to mark as read" });
    }
  }),

  markAllAsRead: impl.markAllAsRead.use(authMiddleware).handler(async ({ context }) => {
    try {
      await notificationRepo.markAllAsRead(context.user.id);
      return { data: { success: true }, error: null };
    } catch (e) {
      logError("api:markAllAsRead", String(e), { userId: context.user.id });
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to mark all as read" });
    }
  }),
});
