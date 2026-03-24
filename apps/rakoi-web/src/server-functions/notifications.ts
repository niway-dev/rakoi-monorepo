import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const getNotifications = createServerFn({ method: "GET" })
  .inputValidator((input: { limit?: number; offset?: number }) => input)
  .handler(
    withErrorHandling("getNotifications", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const notificationRepo = new NotificationRepository(db);
      const notifications = await notificationRepo.findByUser(session.user.id, {
        limit: ctx.data.limit ?? 50,
        offset: ctx.data.offset ?? 0,
      });

      return notifications;
    }),
  );

export const getRecentUnread = createServerFn({ method: "GET" }).handler(
  withErrorHandling("getRecentUnread", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    const notifications = await notificationRepo.findUnreadByUser(session.user.id, { limit: 5 });

    return notifications;
  }),
);

export const getUnreadCount = createServerFn({ method: "GET" }).handler(
  withErrorHandling("getUnreadCount", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    const count = await notificationRepo.getUnreadCount(session.user.id);

    return count;
  }),
);

export const markNotificationAsRead = createServerFn({ method: "POST" })
  .inputValidator((input: { notificationId: string }) => {
    if (!input.notificationId) throw new Error("Notification ID is required");
    return input;
  })
  .handler(
    withErrorHandling("markNotificationAsRead", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const notificationRepo = new NotificationRepository(db);
      await notificationRepo.markAsRead(ctx.data.notificationId, session.user.id);

      return { success: true };
    }),
  );

export const markAllNotificationsAsRead = createServerFn({ method: "POST" }).handler(
  withErrorHandling("markAllNotificationsAsRead", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    await notificationRepo.markAllAsRead(session.user.id);

    return { success: true };
  }),
);
