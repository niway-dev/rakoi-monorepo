import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { NotificationRepository } from "@rakoi/infra-db/repositories";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

const inputSchema = z.object({
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional(),
});

export const getNotifications = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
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
