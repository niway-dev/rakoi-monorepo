import { z } from "zod";
import { oc } from "@orpc/contract";
import type { JsonifiedValue } from "@orpc/openapi-client";

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: z.object({ message: z.string() }).nullable() });

const notificationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string().nullable(),
  data: z.string().nullable(),
  isRead: z.boolean(),
  createdAt: z.coerce.date(),
});

export type NotificationRow = JsonifiedValue<z.infer<typeof notificationSchema>>;

export const notificationsContract = {
  getNotifications: oc
    .route({ method: "GET", path: "/notifications" })
    .input(
      z.object({
        limit: z.coerce.number().int().positive().optional(),
        offset: z.coerce.number().int().nonnegative().optional(),
      }),
    )
    .output(apiResponseSchema(z.array(notificationSchema))),

  getUnreadCount: oc
    .route({ method: "GET", path: "/notifications/unread-count" })
    .input(z.object({}))
    .output(apiResponseSchema(z.object({ count: z.number() }))),

  getRecentUnread: oc
    .route({ method: "GET", path: "/notifications/recent-unread" })
    .input(z.object({ limit: z.coerce.number().int().positive().optional() }))
    .output(apiResponseSchema(z.array(notificationSchema))),

  markAsRead: oc
    .route({ method: "POST", path: "/notifications/{notificationId}/read" })
    .input(z.object({ notificationId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ success: z.boolean() }))),

  markAllAsRead: oc
    .route({ method: "POST", path: "/notifications/read-all" })
    .input(z.object({}))
    .output(apiResponseSchema(z.object({ success: z.boolean() }))),
};
