import { eq, sql, desc, and, inArray, gte } from "drizzle-orm";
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

  async findUnreadByUser(userId: string, opts?: { limit?: number }) {
    let query = this.db
      .select()
      .from(notificationTable)
      .where(and(eq(notificationTable.userId, userId), eq(notificationTable.isRead, false)))
      .orderBy(desc(notificationTable.createdAt));

    if (opts?.limit) {
      query = query.limit(opts.limit) as typeof query;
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

  async markAsRead(notificationId: string, userId: string) {
    await this.db
      .update(notificationTable)
      .set({ isRead: true })
      .where(and(eq(notificationTable.id, notificationId), eq(notificationTable.userId, userId)));
  }

  async markAllAsRead(userId: string) {
    await this.db
      .update(notificationTable)
      .set({ isRead: true })
      .where(eq(notificationTable.userId, userId));
  }

  async findRecentUnreadByType(userIds: string[], type: string, withinMinutes: number) {
    if (userIds.length === 0) return [];
    const cutoff = new Date(Date.now() - withinMinutes * 60 * 1000);
    return this.db
      .select()
      .from(notificationTable)
      .where(
        and(
          inArray(notificationTable.userId, userIds),
          eq(notificationTable.type, type),
          eq(notificationTable.isRead, false),
          gte(notificationTable.createdAt, cutoff),
        ),
      );
  }

  async findRecentByType(userIds: string[], type: string, withinMinutes: number) {
    if (userIds.length === 0) return [];
    const cutoff = new Date(Date.now() - withinMinutes * 60 * 1000);
    return this.db
      .select()
      .from(notificationTable)
      .where(
        and(
          inArray(notificationTable.userId, userIds),
          eq(notificationTable.type, type),
          gte(notificationTable.createdAt, cutoff),
        ),
      );
  }

  async update(notificationId: string, data: { title?: string; body?: string; data?: string }) {
    await this.db
      .update(notificationTable)
      .set(data)
      .where(eq(notificationTable.id, notificationId));
  }
}
