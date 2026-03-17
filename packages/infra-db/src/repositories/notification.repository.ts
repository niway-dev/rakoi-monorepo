import { eq, sql, desc } from "drizzle-orm";
import type { INotificationRepository } from "@rakoi/domain/repositories";
import { notificationTable } from "../schema";
import type { DatabaseClient } from "../client";

export class NotificationRepository implements INotificationRepository {
  constructor(private db: DatabaseClient) {}

  async create(data: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    data?: string;
  }) {
    const [notification] = await this.db
      .insert(notificationTable)
      .values({
        userId: data.userId,
        type: data.type,
        title: data.title,
        body: data.body ?? null,
        data: data.data ?? null,
      })
      .returning();
    if (!notification) throw new Error("Failed to create notification");
    return notification;
  }

  async createMany(
    notifications: {
      userId: string;
      type: string;
      title: string;
      body?: string;
      data?: string;
    }[],
  ) {
    if (notifications.length === 0) return;
    await this.db.insert(notificationTable).values(
      notifications.map((n) => ({
        userId: n.userId,
        type: n.type,
        title: n.title,
        body: n.body ?? null,
        data: n.data ?? null,
      })),
    );
  }

  async findByUser(userId: string, opts?: { limit?: number; offset?: number }) {
    let query = this.db
      .select()
      .from(notificationTable)
      .where(eq(notificationTable.userId, userId))
      .orderBy(desc(notificationTable.createdAt));

    if (opts?.limit) {
      query = query.limit(opts.limit) as typeof query;
    }
    if (opts?.offset) {
      query = query.offset(opts.offset) as typeof query;
    }

    return query;
  }

  async getUnreadCount(userId: string) {
    const [result] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(notificationTable)
      .where(sql`${notificationTable.userId} = ${userId} AND ${notificationTable.isRead} = false`);
    return result?.count ?? 0;
  }

  async markAsRead(notificationId: string) {
    await this.db
      .update(notificationTable)
      .set({ isRead: true })
      .where(eq(notificationTable.id, notificationId));
  }

  async markAllAsRead(userId: string) {
    await this.db
      .update(notificationTable)
      .set({ isRead: true })
      .where(eq(notificationTable.userId, userId));
  }
}
