import { createServerFn } from "@tanstack/react-start";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

export const markAllNotificationsAsRead = createServerFn({ method: "POST" }).handler(
  withErrorHandling("markAllNotificationsAsRead", async () => {
    const session = await requireAuth();

    const db = createDatabaseClient(env.DATABASE_URL);
    const notificationRepo = new NotificationRepository(db);
    await notificationRepo.markAllAsRead(session.user.id);

    return { success: true };
  }),
);
