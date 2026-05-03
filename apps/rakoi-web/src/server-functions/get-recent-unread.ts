import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const getRecentUnread = createServerFn({ method: "GET" }).handler(
  withErrorHandling("getRecentUnread", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    const notifications = await notificationRepo.findUnreadByUser(session.user.id, { limit: 5 });

    return notifications;
  }),
);
