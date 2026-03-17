import type { Notification } from "../types/entities";

export interface INotificationRepository {
  create(data: {
    userId: string;
    type: string;
    title: string;
    body?: string;
    data?: string;
  }): Promise<Notification>;
  createMany(
    notifications: {
      userId: string;
      type: string;
      title: string;
      body?: string;
      data?: string;
    }[],
  ): Promise<void>;
  findByUser(userId: string, opts?: { limit?: number; offset?: number }): Promise<Notification[]>;
  getUnreadCount(userId: string): Promise<number>;
  markAsRead(notificationId: string): Promise<void>;
  markAllAsRead(userId: string): Promise<void>;
}
