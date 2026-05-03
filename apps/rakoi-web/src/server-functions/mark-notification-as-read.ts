import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({
  notificationId: z.string().min(1, "Notification ID is required"),
});

export const markNotificationAsRead = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("markNotificationAsRead", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const notificationRepo = new NotificationRepository(db);
      await notificationRepo.markAsRead(ctx.data.notificationId, session.user.id);

      return { success: true };
    }),
  );
