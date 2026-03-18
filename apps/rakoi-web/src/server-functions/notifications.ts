import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { getAuthSession } from "@/lib/auth/get-auth-session";
import { env } from "@/env/server";

export const getNotifications = createServerFn({ method: "GET" })
  .inputValidator((input: { limit?: number; offset?: number }) => input)
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    const notifications = await notificationRepo.findByUser(session.user.id, {
      limit: ctx.data.limit ?? 50,
      offset: ctx.data.offset ?? 0,
    });

    return { data: notifications, error: null };
  });

export const getRecentUnread = createServerFn({ method: "GET" }).handler(async () => {
  const session = await getAuthSession();
  if (!session) return { data: null, error: { message: "Unauthorized" } };

  const db = createDatabaseClient(env.DATABASE_URL);
  const notificationRepo = new NotificationRepository(db);
  const notifications = await notificationRepo.findUnreadByUser(session.user.id, { limit: 5 });

  return { data: notifications, error: null };
});

export const getUnreadCount = createServerFn({ method: "GET" }).handler(async () => {
  const session = await getAuthSession();
  if (!session) return { data: null, error: { message: "Unauthorized" } };

  const db = createDatabaseClient(env.DATABASE_URL);
  const notificationRepo = new NotificationRepository(db);
  const count = await notificationRepo.getUnreadCount(session.user.id);

  return { data: count, error: null };
});

export const markNotificationAsRead = createServerFn({ method: "POST" })
  .inputValidator((input: { notificationId: string }) => {
    if (!input.notificationId) throw new Error("Notification ID is required");
    return input;
  })
  .handler(async (ctx) => {
    const session = await getAuthSession();
    if (!session) return { data: null, error: { message: "Unauthorized" } };

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    await notificationRepo.markAsRead(ctx.data.notificationId, session.user.id);

    return { data: { success: true }, error: null };
  });

export const markAllNotificationsAsRead = createServerFn({ method: "POST" }).handler(async () => {
  const session = await getAuthSession();
  if (!session) return { data: null, error: { message: "Unauthorized" } };

  const db = createDatabaseClient(env.DATABASE_URL);
  const notificationRepo = new NotificationRepository(db);
  await notificationRepo.markAllAsRead(session.user.id);

  return { data: { success: true }, error: null };
});
